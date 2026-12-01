import { DomainError } from "../../../shared/domainError";
import {
  countStatus,
  expiryCorrection,
  planAdjustment,
  type ItemStatus,
} from "../../domain/validation";
import type { ValidationTransaction } from "../ports";
import {
  addItem,
  applyAdjustments,
  finishValidation,
  removeItemFromArea,
  startValidation,
  verifyItem,
  type ValidationDeps,
} from "../useCases";

interface FakeLot {
  areaId: number | null;
  quantity: number;
  expiryDate: Date | null;
}
interface FakeItem {
  validationId: number;
  inventoryId: number | null;
  expected: number;
  status: ItemStatus;
  actual: number | null;
  actualExpiry: string | null;
  notes: string | null;
}

// Fake en memoria: una validación por área (id 1, área 1) con sus ítems y lotes.
function setup(opts: { status?: string; type?: string; lots?: Record<number, FakeLot> } = {}) {
  const validation = {
    status: opts.status ?? "in_progress",
    type: opts.type ?? "area",
    areaId: 1 as number | null,
    adjustedAt: null as Date | null,
  };
  const lots = new Map(Object.entries(opts.lots ?? {}).map(([id, l]) => [Number(id), { ...l }]));
  const items = new Map<number, FakeItem>();
  const movements: { inventoryId: number; fromAreaId: number | null; toAreaId: number }[] = [];
  const audit = jest.fn().mockResolvedValue(undefined);
  let nextId = 500;

  const tx: ValidationTransaction = {
    async insertValidation() {
      return 1;
    },
    async snapshotItems() {},
    async finishValidation(_id, status) {
      if (validation.status !== "in_progress") return false;
      validation.status = status;
      return true;
    },
    async lockValidation(id) {
      return id === 1 ? { validationId: 1, ...validation } : null;
    },
    async lockItem(itemId, validationId) {
      const item = items.get(itemId);
      if (!item || item.validationId !== validationId) return null;
      return { itemId, inventoryId: item.inventoryId, expectedQuantity: item.expected, status: item.status };
    },
    async hasItemForLot(validationId, inventoryId) {
      return [...items.values()].some((i) => i.validationId === validationId && i.inventoryId === inventoryId);
    },
    async insertPendingItem(validationId, inventoryId, expected, notes) {
      const id = nextId++;
      items.set(id, { validationId, inventoryId, expected, status: "pending", actual: null, actualExpiry: null, notes });
      return id;
    },
    async insertAddedItem(validationId, inventoryId, quantity, notes) {
      const id = nextId++;
      items.set(id, { validationId, inventoryId, expected: 0, status: "added", actual: quantity, actualExpiry: null, notes });
      return id;
    },
    async recordCount(itemId, count) {
      Object.assign(items.get(itemId)!, {
        actual: count.actualQuantity,
        actualExpiry: count.actualExpiryDate,
        status: count.status,
      });
    },
    async markItemMoved(itemId, notes) {
      Object.assign(items.get(itemId)!, { status: "moved", actual: null, notes });
    },
    async markItemGone(itemId) {
      Object.assign(items.get(itemId)!, { status: "not_found", actual: 0 });
    },
    async lockLot(id) {
      const lot = lots.get(id);
      return lot ? { inventoryId: id, areaId: lot.areaId, quantityAvailable: lot.quantity, expiryDate: lot.expiryDate } : null;
    },
    async productExists(productId) {
      return productId === 7;
    },
    async createLot(lot, areaId) {
      const id = nextId++;
      lots.set(id, { areaId, quantity: lot.quantity, expiryDate: null });
      return id;
    },
    async findAreaName(areaId) {
      return areaId === 2 ? "Vitrina" : null;
    },
    async setLotArea(id, areaId) {
      lots.get(id)!.areaId = areaId;
    },
    async insertRelocation(movement) {
      movements.push(movement);
    },
    async itemsToAdjust(validationId) {
      return [...items]
        .filter(([, i]) => i.validationId === validationId && i.inventoryId !== null)
        .filter(([, i]) => i.status === "inconsistent" || i.status === "not_found" || i.actualExpiry)
        .map(([itemId, i]) => ({
          itemId,
          inventoryId: i.inventoryId!,
          status: i.status,
          actualQuantity: i.actual,
          actualExpiryDate: i.actualExpiry ? new Date(i.actualExpiry) : null,
        }));
    },
    async applyLotAdjustment(id, change) {
      const lot = lots.get(id)!;
      if (change.quantity !== undefined) lot.quantity = change.quantity;
      if (change.expiryDate !== undefined) lot.expiryDate = new Date(change.expiryDate);
    },
    async markAdjusted() {
      validation.adjustedAt = new Date();
    },
  };

  const deps: ValidationDeps = { uow: { run: (work) => work(tx) }, audit };
  const addPending = (inventoryId: number | null, expected: number) =>
    tx.insertPendingItem(1, inventoryId as number, expected, null);
  return { deps, validation, lots, items, movements, audit, addPending };
}

const actor = { userId: 2, role: "farmaceutico" };

async function domainError(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    return error as DomainError;
  }
  throw new Error("se esperaba un DomainError");
}

describe("reglas puras", () => {
  it("clasifica el conteo", () => {
    expect(countStatus(5, 5)).toBe("confirmed");
    expect(countStatus(0, 0)).toBe("confirmed");
    expect(countStatus(5, 0)).toBe("not_found");
    expect(countStatus(5, 3)).toBe("inconsistent");
  });

  it("solo cuenta como corrección una fecha distinta a la del lote", () => {
    const system = new Date("2027-06-30T00:00:00Z");
    expect(expiryCorrection("2027-06-30", system)).toBeNull();
    expect(expiryCorrection("2027-07-15", system)).toBe("2027-07-15");
    expect(expiryCorrection(null, system)).toBe(null);
    expect(expiryCorrection("2027-07-15", null)).toBe("2027-07-15");
  });

  it("planifica el ajuste del lote", () => {
    const current = { inventoryId: 9, areaId: 1, quantityAvailable: 5, expiryDate: new Date("2027-06-30") };
    const base = { itemId: 1, inventoryId: 9, actualExpiryDate: null };
    expect(planAdjustment({ ...base, status: "inconsistent", actualQuantity: 3 }, current)).toEqual({
      inventory_id: 9,
      quantity: { from: 5, to: 3 },
    });
    expect(planAdjustment({ ...base, status: "not_found", actualQuantity: 0 }, current)).toEqual({
      inventory_id: 9,
      quantity: { from: 5, to: 0 },
    });
    expect(
      planAdjustment(
        { ...base, status: "confirmed", actualQuantity: 5, actualExpiryDate: new Date("2027-08-01") },
        current
      )
    ).toEqual({ inventory_id: 9, expiry_date: { from: "2027-06-30", to: "2027-08-01" } });
    expect(planAdjustment({ ...base, status: "inconsistent", actualQuantity: 5 }, current)).toBeNull();
  });
});

describe("startValidation / finishValidation", () => {
  it("valida tipo y área", async () => {
    const { deps } = setup();
    expect((await domainError(startValidation(deps, actor, { type: "x", areaId: null, notes: null }))).message).toBe(
      "Tipo de validación inválido"
    );
    expect((await domainError(startValidation(deps, actor, { type: "area", areaId: null, notes: null }))).message).toBe(
      "El área es obligatoria para una validación por área"
    );
    expect(await startValidation(deps, actor, { type: "expired", areaId: null, notes: null })).toBe(1);
  });

  it("no finaliza dos veces", async () => {
    const { deps, audit } = setup();
    await finishValidation(deps, actor, 1, "completed");
    expect(audit).toHaveBeenCalledWith(2, "update", "inventory_validation", 1, { action: "complete" });
    expect((await domainError(finishValidation(deps, actor, 1, "cancelled"))).kind).toBe("conflict");
  });
});

describe("verifyItem", () => {
  it("registra el conteo y solo guarda fechas corregidas", async () => {
    const { deps, items, addPending, audit } = setup({
      lots: { 9: { areaId: 1, quantity: 5, expiryDate: new Date("2027-06-30T00:00:00Z") } },
    });
    const itemId = await addPending(9, 5);
    await verifyItem(deps, actor, 1, itemId, {
      actualQuantity: 3,
      actualExpiryDate: "2027-06-30",
      notes: null,
      discrepancyReason: "rotura",
    });
    expect(items.get(itemId)).toMatchObject({ status: "inconsistent", actual: 3, actualExpiry: null });
    expect(audit).toHaveBeenCalledWith(2, "update", "inventory_validation_item", itemId, {
      actual_quantity: 3,
      actual_expiry_date: null,
      status: "inconsistent",
    });
  });

  it("rechaza cantidades inválidas, ítems ajenos y re-verificar ítems agregados", async () => {
    const { deps, items, addPending } = setup();
    const cmd = { actualExpiryDate: null, notes: null, discrepancyReason: null };
    expect((await domainError(verifyItem(deps, actor, 1, 1, { ...cmd, actualQuantity: -1 }))).kind).toBe("invalid");
    expect((await domainError(verifyItem(deps, actor, 1, 999, { ...cmd, actualQuantity: 1 }))).kind).toBe("not_found");
    const itemId = await addPending(null, 0);
    items.get(itemId)!.status = "added";
    expect((await domainError(verifyItem(deps, actor, 1, itemId, { ...cmd, actualQuantity: 1 }))).kind).toBe(
      "conflict"
    );
  });
});

describe("addItem", () => {
  it("vincula un lote de otra área: lo reubica y registra el movimiento si tiene stock", async () => {
    const { deps, lots, items, movements } = setup({
      lots: { 9: { areaId: 2, quantity: 4, expiryDate: null }, 10: { areaId: 3, quantity: 0, expiryDate: null } },
    });
    const itemId = await addItem(deps, actor, 1, { mode: "link", inventoryId: 9, notes: null });
    expect(lots.get(9)!.areaId).toBe(1);
    expect(items.get(itemId)).toMatchObject({ status: "pending", expected: 4 });
    expect(movements).toEqual([expect.objectContaining({ inventoryId: 9, fromAreaId: 2, toAreaId: 1 })]);

    await addItem(deps, actor, 1, { mode: "link", inventoryId: 10, notes: null });
    expect(lots.get(10)!.areaId).toBe(1);
    expect(movements).toHaveLength(1);

    expect((await domainError(addItem(deps, actor, 1, { mode: "link", inventoryId: 9, notes: null }))).message).toBe(
      "Ese lote ya forma parte de esta validación"
    );
  });

  it("crea un lote nuevo como ítem 'added'", async () => {
    const { deps, lots, items } = setup();
    const create = { mode: "create" as const, batchNumber: null, expiryDate: null, purchasePrice: 0, salePrice: 0, notes: null };
    const itemId = await addItem(deps, actor, 1, { ...create, productId: 7, quantity: 6 });
    const item = items.get(itemId)!;
    expect(item).toMatchObject({ status: "added", expected: 0, actual: 6 });
    expect(lots.get(item.inventoryId!)).toMatchObject({ areaId: 1, quantity: 6 });

    expect((await domainError(addItem(deps, actor, 1, { ...create, productId: 7, quantity: 1.5 }))).kind).toBe("invalid");
    expect((await domainError(addItem(deps, actor, 1, { ...create, productId: 99, quantity: 1 }))).kind).toBe("not_found");
  });

  it("solo en validaciones por área en progreso, con un modo válido", async () => {
    expect((await domainError(addItem(setup().deps, actor, 1, { mode: "x" }))).kind).toBe("invalid");
    const link = { mode: "link" as const, inventoryId: 9, notes: null };
    expect((await domainError(addItem(setup({ status: "completed" }).deps, actor, 1, link))).kind).toBe("conflict");
    expect((await domainError(addItem(setup({ type: "expired" }).deps, actor, 1, link))).kind).toBe("conflict");
    expect((await domainError(addItem(setup().deps, actor, 2, link))).kind).toBe("not_found");
  });
});

describe("removeItemFromArea", () => {
  const cmd = (overrides = {}) => ({ outcome: "moved", destinationAreaId: 2, notes: null, discrepancyReason: null, ...overrides });

  it("'moved' reubica el lote y anota el área", async () => {
    const { deps, lots, items, movements, addPending } = setup({ lots: { 9: { areaId: 1, quantity: 3, expiryDate: null } } });
    const itemId = await addPending(9, 3);
    await removeItemFromArea(deps, actor, 1, itemId, cmd());
    expect(lots.get(9)!.areaId).toBe(2);
    expect(items.get(itemId)).toMatchObject({ status: "moved", notes: 'Reubicado al área "Vitrina"' });
    expect(movements).toHaveLength(1);
  });

  it("'gone' deja el ítem en not_found con conteo 0", async () => {
    const { deps, items, addPending } = setup({ lots: { 9: { areaId: 1, quantity: 3, expiryDate: null } } });
    const itemId = await addPending(9, 3);
    await removeItemFromArea(deps, actor, 1, itemId, cmd({ outcome: "gone" }));
    expect(items.get(itemId)).toMatchObject({ status: "not_found", actual: 0 });
  });

  it("valida resultado, área destino y lote", async () => {
    const { deps, addPending } = setup({ lots: { 9: { areaId: 2, quantity: 3, expiryDate: null } } });
    const itemId = await addPending(9, 3);
    const orphan = await addPending(null, 1);
    const cases: [number, object, string][] = [
      [itemId, { outcome: "x" }, "Resultado inválido: debe ser 'moved' o 'gone'"],
      [itemId, { destinationAreaId: 0 }, "El área de destino es obligatoria"],
      [orphan, {}, "El lote de inventario del ítem ya no existe; márcalo como 'ya no existe'"],
      [itemId, { destinationAreaId: 5 }, "Área de destino no encontrada"],
      [itemId, {}, "El lote ya se encuentra en esa área"],
    ];
    for (const [id, overrides, message] of cases) {
      expect((await domainError(removeItemFromArea(deps, actor, 1, id, cmd(overrides)))).message).toBe(message);
    }
  });
});

describe("applyAdjustments", () => {
  it("aplica las discrepancias una sola vez e informa los lotes borrados", async () => {
    const { deps, validation, lots, items, addPending } = setup({
      status: "in_progress",
      lots: { 9: { areaId: 1, quantity: 5, expiryDate: null }, 10: { areaId: 1, quantity: 2, expiryDate: null } },
    });
    const a = await addPending(9, 5);
    const b = await addPending(10, 2);
    Object.assign(items.get(a)!, { status: "inconsistent", actual: 4 });
    Object.assign(items.get(b)!, { status: "not_found", actual: 0 });
    lots.delete(10);

    expect((await domainError(applyAdjustments(deps, actor, 1))).message).toBe(
      "Solo se pueden aplicar ajustes de una validación completada"
    );
    validation.status = "completed";

    const report = await applyAdjustments(deps, actor, 1);
    expect(report).toEqual({
      applied: [{ inventory_id: 9, quantity: { from: 5, to: 4 } }],
      skipped: [{ validation_item_id: b, inventory_id: 10, reason: "inventory_row_deleted" }],
    });
    expect(lots.get(9)!.quantity).toBe(4);
    expect((await domainError(applyAdjustments(deps, actor, 1))).message).toBe(
      "Los ajustes de esta validación ya fueron aplicados"
    );
  });
});
