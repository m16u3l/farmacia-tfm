import type { LotData, StockLot, TransferReason } from "../domain/lot";

// Operaciones de persistencia del inventario, dentro de una misma transacción.
export interface InventoryTransaction {
  insertLot(data: LotData, createdBy: number | null): Promise<number>;
  // Una edición manual confirma el vencimiento (deja de ser aproximado).
  // false si el lote no existe (o es de otra farmacia).
  updateLot(inventoryId: number, data: LotData): Promise<boolean>;
  deleteLot(inventoryId: number): Promise<boolean>;
  // Bloquea el lote hasta el fin de la transacción.
  lockLot(inventoryId: number): Promise<StockLot | null>;
  isActiveArea(areaId: number): Promise<boolean>;
  // Lote del mismo producto, número de lote y vencimiento ya ubicado en el área.
  findSameBatchInArea(sourceId: number, areaId: number): Promise<number | null>;
  // Nuevo lote en el área, copiando producto, lote, vencimiento y precios del origen.
  splitLot(sourceId: number, areaId: number, quantity: number): Promise<number>;
  // delta > 0 suma unidades, delta < 0 las descuenta.
  adjustQuantity(inventoryId: number, delta: number): Promise<void>;
  insertMovement(movement: {
    sourceInventoryId: number;
    destinationInventoryId: number;
    sourceAreaId: number | null;
    destinationAreaId: number;
    quantity: number;
    reason: TransferReason;
    notes: string | null;
    movedBy: number | null;
  }): Promise<number>;
}

export interface InventoryUnitOfWork {
  run<T>(work: (tx: InventoryTransaction) => Promise<T>): Promise<T>;
}
