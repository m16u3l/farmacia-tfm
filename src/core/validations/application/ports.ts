import type {
  AdjustableItem,
  CountStatus,
  ValidationItemRecord,
  ValidationLot,
  ValidationRecord,
  ValidationType,
} from "../domain/validation";

// Persistencia de las sesiones de validación, dentro de una misma transacción.
export interface ValidationTransaction {
  // Lanza DomainError "conflict" si ya hay una en progreso del mismo tipo/área.
  insertValidation(
    type: ValidationType,
    areaId: number | null,
    notes: string | null,
    startedBy: number | null
  ): Promise<number>;
  // Copia como ítems 'pending' los lotes que entran en la validación según su tipo.
  snapshotItems(validationId: number, type: ValidationType, areaId: number | null): Promise<void>;
  // false si no existe o ya no estaba en progreso.
  finishValidation(validationId: number, status: "completed" | "cancelled"): Promise<boolean>;
  // Bloquea la sesión: serializa agregar/quitar ítems, completar y aplicar ajustes.
  lockValidation(validationId: number): Promise<ValidationRecord | null>;
  lockItem(itemId: number, validationId: number): Promise<ValidationItemRecord | null>;
  hasItemForLot(validationId: number, inventoryId: number): Promise<boolean>;
  insertPendingItem(
    validationId: number,
    inventoryId: number,
    expectedQuantity: number,
    notes: string | null
  ): Promise<number>;
  // Ítem que nace verificado: expected 0 / actual = cantidad contada.
  insertAddedItem(
    validationId: number,
    inventoryId: number,
    quantity: number,
    notes: string | null,
    verifiedBy: number | null
  ): Promise<number>;
  recordCount(
    itemId: number,
    count: {
      actualQuantity: number;
      actualExpiryDate: string | null;
      status: CountStatus;
      notes: string | null;
      discrepancyReason: string | null;
      verifiedBy: number | null;
    }
  ): Promise<void>;
  markItemMoved(itemId: number, notes: string, verifiedBy: number | null): Promise<void>;
  markItemGone(
    itemId: number,
    notes: string | null,
    discrepancyReason: string | null,
    verifiedBy: number | null
  ): Promise<void>;
  lockLot(inventoryId: number): Promise<ValidationLot | null>;
  productExists(productId: number): Promise<boolean>;
  createLot(
    lot: {
      productId: number;
      batchNumber: string | null;
      expiryDate: string | null;
      quantity: number;
      purchasePrice: number;
      salePrice: number;
    },
    areaId: number,
    createdBy: number | null
  ): Promise<number>;
  findAreaName(areaId: number): Promise<string | null>;
  setLotArea(inventoryId: number, areaId: number): Promise<void>;
  insertRelocation(movement: {
    inventoryId: number;
    fromAreaId: number | null;
    toAreaId: number;
    quantity: number;
    notes: string;
    movedBy: number | null;
  }): Promise<void>;
  // Ítems verificados con discrepancia de cantidad o fecha corregida, con lote.
  itemsToAdjust(validationId: number): Promise<AdjustableItem[]>;
  // Una fecha corregida deja de ser aproximada.
  applyLotAdjustment(
    inventoryId: number,
    change: { quantity?: number; expiryDate?: string }
  ): Promise<void>;
  markAdjusted(validationId: number, adjustedBy: number | null): Promise<void>;
}

export interface ValidationUnitOfWork {
  run<T>(work: (tx: ValidationTransaction) => Promise<T>): Promise<T>;
}
