import { DomainError } from "../../../shared/domainError";
import type { LotData } from "../../domain/lot";
import type { InventoryTransaction } from "../ports";
import { deleteLot, registerLot, transferLot, updateLot, type InventoryDeps } from "../useCases";

interface FakeLot {
  productId: number;
  batchNumber: string | null;
  areaId: number | null;
  quantity: number;
}

// Fake en memoria del inventario: lotes, áreas activas y movimientos.
function setup(lots: Record<number, FakeLot>, activeAreas: number[] = [1, 2, 3]) {
  const store = new Map(Object.entries(lots).map(([id, lot]) => [Number(id), { ...lot }]));
  const movements: { sourceInventoryId: number; destinationInventoryId: number; quantity: number }[] = [];
  const audit = jest.fn().mockResolvedValue(undefined);
  let nextId = 100;

  const tx: InventoryTransaction = {
    async insertLot(data) {
      const id = nextId++;
      store.set(id, {
        productId: data.productId,
        batchNumber: data.batchNumber,
        areaId: data.areaId,
        quantity: data.quantityAvailable,
      });
      return id;
    },
    async updateLot(id, data) {
      if (!store.has(id)) return false;
      store.set(id, { ...store.get(id)!, areaId: data.areaId, quantity: data.quantityAvailable });
      return true;
    },
    async deleteLot(id) {
      return store.delete(id);
    },
    async lockLot(id) {
      const lot = store.get(id);
      return lot ? { inventoryId: id, areaId: lot.areaId, quantityAvailable: lot.quantity } : null;
    },
    async isActiveArea(areaId) {
      return activeAreas.includes(areaId);
    },
    async findSameBatchInArea(sourceId, areaId) {
      const source = store.get(sourceId)!;
      for (const [id, lot] of store) {
        if (
          id !== sourceId &&
          lot.areaId === areaId &&
          lot.productId === source.productId &&
          lot.batchNumber === source.batchNumber
        ) {
          return id;
        }
      }
      return null;
    },
    async splitLot(sourceId, areaId, quantity) {
      const id = nextId++;
      store.set(id, { ...store.get(sourceId)!, areaId, quantity });
      return id;
    },
    async adjustQuantity(id, delta) {
      store.get(id)!.quantity += delta;
    },
    async insertMovement(movement) {
      movements.push(movement);
      return movements.length;
    },
  };

  const deps: InventoryDeps = { uow: { run: (work) => work(tx) }, audit };
  return { deps, store, movements, audit };
}

const actor = { userId: 2, role: "farmaceutico" };

function lotData(overrides: Partial<LotData> = {}): LotData {
  return {
    productId: 1,
    batchNumber: "L1",
    expiryDate: "2027-12-31",
    expiryAlertDays: null,
    quantityAvailable: 10,
    areaId: 1,
    purchasePrice: 2,
    salePrice: 5,
    ...overrides,
  };
}

async function domainError(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    return error as DomainError;
  }
  throw new Error("se esperaba un DomainError");
}

describe("registerLot / updateLot / deleteLot", () => {
  it("exige un área al crear y al editar", async () => {
    const { deps, store } = setup({ 1: { productId: 1, batchNumber: "L1", areaId: 1, quantity: 5 } });
    expect((await domainError(registerLot(deps, actor, lotData({ areaId: null })))).message).toBe(
      "La ubicación es obligatoria"
    );
    expect((await domainError(updateLot(deps, actor, 1, lotData({ areaId: null })))).kind).toBe(
      "invalid"
    );
    expect(store.get(1)!.areaId).toBe(1);
  });

  it("registra, edita y elimina auditando cada paso", async () => {
    const { deps, store, audit } = setup({});
    const id = await registerLot(deps, actor, lotData());
    expect(audit).toHaveBeenLastCalledWith(2, "create", "inventory", id, {
      product_id: 1,
      quantity_available: 10,
    });

    await updateLot(deps, actor, id, lotData({ quantityAvailable: 7, areaId: 2 }));
    expect(store.get(id)).toMatchObject({ quantity: 7, areaId: 2 });

    await deleteLot(deps, actor, id);
    expect(store.has(id)).toBe(false);
    expect(audit).toHaveBeenLastCalledWith(2, "delete", "inventory", id);
  });

  it("da not_found al editar o eliminar un lote inexistente (o de otra farmacia)", async () => {
    const { deps, audit } = setup({});
    expect((await domainError(updateLot(deps, actor, 9, lotData()))).kind).toBe("not_found");
    expect((await domainError(deleteLot(deps, actor, 9))).kind).toBe("not_found");
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("transferLot", () => {
  const lots = () => ({
    10: { productId: 1, batchNumber: "L1", areaId: 1, quantity: 10 },
    11: { productId: 1, batchNumber: "L1", areaId: 2, quantity: 3 },
  });
  const cmd = (overrides = {}) => ({
    destinationAreaId: 2,
    quantity: 4,
    reason: "reposicion",
    notes: null,
    ...overrides,
  });

  it("suma al mismo lote si ya está en el área destino", async () => {
    const { deps, store, movements, audit } = setup(lots());
    await transferLot(deps, actor, 10, cmd());
    expect(store.get(10)!.quantity).toBe(6);
    expect(store.get(11)!.quantity).toBe(7);
    expect(movements[0]).toMatchObject({ sourceInventoryId: 10, destinationInventoryId: 11, quantity: 4 });
    expect(audit).toHaveBeenCalledWith(2, "update", "inventory", 10, {
      action: "transfer",
      destination_area_id: 2,
      quantity: 4,
    });
  });

  it("crea un lote nuevo si el área destino no lo tiene", async () => {
    const { deps, store, movements } = setup(lots());
    await transferLot(deps, actor, 10, cmd({ destinationAreaId: 3 }));
    const created = movements[0].destinationInventoryId;
    expect(store.get(created)).toMatchObject({ productId: 1, batchNumber: "L1", areaId: 3, quantity: 4 });
    expect(store.get(10)!.quantity).toBe(6);
  });

  it("valida la petición y el lote antes de mover nada", async () => {
    const { deps, store } = setup(lots(), [1, 2]);
    const cases: [object, string][] = [
      [{ quantity: 0 }, "Área destino y cantidad (mayor a 0) son obligatorios"],
      [{ reason: "regalo" }, "El motivo de la transferencia es obligatorio"],
      [{ destinationAreaId: 1 }, "El área destino debe ser distinta al área actual"],
      [{ quantity: 11 }, "La cantidad a transferir supera la cantidad disponible"],
      [{ destinationAreaId: 3 }, "El área destino no existe o no está activa"],
    ];
    for (const [overrides, message] of cases) {
      expect((await domainError(transferLot(deps, actor, 10, cmd(overrides)))).message).toBe(message);
    }
    expect((await domainError(transferLot(deps, actor, 99, cmd()))).kind).toBe("not_found");
    expect(store.get(10)!.quantity).toBe(10);
  });
});
