import { DomainError } from "../../../shared/domainError";
import type { Lot, SaleLine } from "../../domain/sale";
import type { SalesTransaction } from "../ports";
import { cancelSale, registerSale, updateSale, type SalesDeps } from "../useCases";

const NOW = new Date("2026-12-01T12:00:00Z");

function lot(overrides: Partial<Lot> & { inventoryId: number }): Lot {
  return {
    productId: 1,
    productName: "Paracetamol",
    quantityAvailable: 10,
    expiryDate: new Date("2027-12-31"),
    purchasePrice: "2.00",
    ...overrides,
  };
}

function line(inventoryId: number, quantity: number, unitPrice = 5): SaleLine {
  return { inventoryId, quantity, unitPrice, subtotal: quantity * unitPrice };
}

// Fake en memoria: suficiente para probar las reglas de los casos de uso sin BD.
function setup(lots: Lot[], opts: { earlierLot?: boolean } = {}) {
  const stock = new Map(lots.map((l) => [l.inventoryId, l.quantityAvailable]));
  const sales = new Map<number, { closureId: number | null; total: number; paymentMethod: string }>();
  const items = new Map<number, { inventoryId: number; quantity: number; unitCost: string | null }[]>();
  const recalculated: number[] = [];
  const audit = jest.fn().mockResolvedValue(undefined);

  const tx: SalesTransaction = {
    async lockLot(id) {
      const found = lots.find((l) => l.inventoryId === id);
      return found ? { ...found, quantityAvailable: stock.get(id)! } : null;
    },
    async findEarlierLot() {
      return opts.earlierLot ? { batchNumber: "L-ANTES" } : null;
    },
    async findSale(id) {
      const sale = sales.get(id);
      return sale ? { closureId: sale.closureId } : null;
    },
    async insertSale(_userId, paymentMethod) {
      const id = sales.size + 1;
      sales.set(id, { closureId: null, total: 0, paymentMethod });
      items.set(id, []);
      return id;
    },
    async updatePaymentMethod(id, paymentMethod) {
      sales.get(id)!.paymentMethod = paymentMethod;
    },
    async setTotal(id, total) {
      sales.get(id)!.total = total;
    },
    async deleteSale(id) {
      sales.delete(id);
    },
    async itemsByLot(id) {
      return items.get(id) ?? [];
    },
    async insertItem(id, l, unitCost) {
      items.get(id)!.push({ inventoryId: l.inventoryId, quantity: l.quantity, unitCost });
    },
    async deleteItems(id) {
      items.set(id, []);
    },
    async adjustStock(id, delta) {
      stock.set(id, stock.get(id)! + delta);
    },
    async recalculateClosureTotals(closureId) {
      recalculated.push(closureId);
    },
  };

  const deps: SalesDeps = { uow: { run: (work) => work(tx) }, audit, now: () => NOW };
  return { deps, stock, sales, items, recalculated, audit };
}

const cajero = { userId: 3, role: "cajero" };
const admin = { userId: 1, role: "admin" };

async function domainError(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    return error as DomainError;
  }
  throw new Error("se esperaba un DomainError");
}

describe("registerSale", () => {
  it("descuenta stock, congela el costo y registra el total", async () => {
    const { deps, stock, sales, items, audit } = setup([lot({ inventoryId: 7 })]);
    const id = await registerSale(deps, cajero, {
      paymentMethod: "efectivo",
      lines: [line(7, 3)],
      fefoConfirmed: false,
    });
    expect(stock.get(7)).toBe(7);
    expect(sales.get(id)!.total).toBe(15);
    expect(items.get(id)).toEqual([{ inventoryId: 7, quantity: 3, unitCost: "2.00" }]);
    expect(audit).toHaveBeenCalledWith(3, "create", "sell", id, { total: 15, items: 1 });
  });

  it("rechaza lotes vencidos, sin stock o inexistentes", async () => {
    const { deps } = setup([
      lot({ inventoryId: 1, expiryDate: new Date("2026-01-01") }),
      lot({ inventoryId: 2, quantityAvailable: 1 }),
    ]);
    const sell = (l: SaleLine) =>
      registerSale(deps, cajero, { paymentMethod: "efectivo", lines: [l], fefoConfirmed: true });

    expect((await domainError(sell(line(1, 1)))).message).toMatch(/vencido/);
    expect((await domainError(sell(line(2, 5)))).message).toMatch(/solo quedan 1/);
    expect((await domainError(sell(line(99, 1)))).kind).toBe("not_found");
  });

  it("aplica FEFO salvo confirmación explícita", async () => {
    const { deps, audit } = setup([lot({ inventoryId: 7 })], { earlierLot: true });
    const cmd = { paymentMethod: "efectivo" as const, lines: [line(7, 1)] };

    const error = await domainError(registerSale(deps, cajero, { ...cmd, fefoConfirmed: false }));
    expect(error.code).toBe("fefo_conflict");
    expect(error.message).toContain("L-ANTES");

    const id = await registerSale(deps, cajero, { ...cmd, fefoConfirmed: true });
    expect(audit).toHaveBeenLastCalledWith(3, "create", "sell", id, {
      total: 5,
      items: 1,
      fefo_override: true,
    });
  });
});

describe("updateSale", () => {
  it("ajusta el stock por diferencia y conserva el costo congelado", async () => {
    const { deps, stock, items } = setup([
      lot({ inventoryId: 7 }),
      lot({ inventoryId: 8, purchasePrice: "3.00" }),
    ]);
    const id = await registerSale(deps, cajero, {
      paymentMethod: "efectivo",
      lines: [line(7, 4)],
      fefoConfirmed: true,
    });

    await updateSale(deps, cajero, id, {
      paymentMethod: "qr_transferencia",
      lines: [line(7, 1), line(8, 2)],
    });

    expect(stock.get(7)).toBe(9); // 10 - 4 + 3 repuestas
    expect(stock.get(8)).toBe(8);
    expect(items.get(id)).toEqual([
      { inventoryId: 7, quantity: 1, unitCost: "2.00" },
      { inventoryId: 8, quantity: 2, unitCost: "3.00" },
    ]);
  });

  it("bloquea ventas en un cierre salvo para admin, que recalcula el cierre", async () => {
    const { deps, sales, recalculated } = setup([lot({ inventoryId: 7 })]);
    const id = await registerSale(deps, cajero, {
      paymentMethod: "efectivo",
      lines: [line(7, 1)],
      fefoConfirmed: true,
    });
    sales.get(id)!.closureId = 42;
    const cmd = { paymentMethod: "efectivo" as const, lines: [line(7, 2)] };

    expect((await domainError(updateSale(deps, cajero, id, cmd))).kind).toBe("forbidden");
    await updateSale(deps, admin, id, cmd);
    expect(recalculated).toEqual([42]);
  });

  it("da not_found para una venta inexistente (o de otra farmacia)", async () => {
    const { deps, audit } = setup([]);
    const error = await domainError(
      updateSale(deps, admin, 123, { paymentMethod: "efectivo", lines: [] })
    );
    expect(error.kind).toBe("not_found");
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("cancelSale", () => {
  it("repone el stock y elimina la venta", async () => {
    const { deps, stock, sales } = setup([lot({ inventoryId: 7 })]);
    const id = await registerSale(deps, cajero, {
      paymentMethod: "efectivo",
      lines: [line(7, 4)],
      fefoConfirmed: true,
    });
    await cancelSale(deps, cajero, id);
    expect(stock.get(7)).toBe(10);
    expect(sales.has(id)).toBe(false);
  });

  it("da not_found para una venta inexistente sin auditar", async () => {
    const { deps, audit } = setup([]);
    expect((await domainError(cancelSale(deps, admin, 5))).kind).toBe("not_found");
    expect(audit).not.toHaveBeenCalled();
  });
});
