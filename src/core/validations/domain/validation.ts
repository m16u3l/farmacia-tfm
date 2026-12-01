import { DomainError } from "../../shared/domainError";

export const VALIDATION_TYPES = ["area", "expiring", "expired", "low_stock"] as const;
export type ValidationType = (typeof VALIDATION_TYPES)[number];

export type CountStatus = "confirmed" | "inconsistent" | "not_found";
export type ItemStatus = "pending" | "added" | "moved" | CountStatus;

export interface ValidationRecord {
  validationId: number;
  type: string;
  status: string;
  areaId: number | null;
  adjustedAt: Date | null;
}

export interface ValidationItemRecord {
  itemId: number;
  inventoryId: number | null;
  expectedQuantity: number;
  status: ItemStatus;
}

export interface ValidationLot {
  inventoryId: number;
  areaId: number | null;
  quantityAvailable: number;
  expiryDate: Date | null;
}

export interface AdjustableItem {
  itemId: number;
  inventoryId: number;
  status: ItemStatus;
  actualQuantity: number | null;
  actualExpiryDate: Date | null;
}

export interface LotAdjustment {
  inventory_id: number;
  quantity?: { from: number; to: number };
  expiry_date?: { from: string | null; to: string };
}

export function validationNotFound(): DomainError {
  return new DomainError("not_found", "Validación de inventario no encontrada");
}

export function itemNotFound(): DomainError {
  return new DomainError("not_found", "Ítem de validación no encontrado");
}

export function assertValidStart(
  type: string | null,
  areaId: number | null
): asserts type is ValidationType {
  if (!type || !(VALIDATION_TYPES as readonly string[]).includes(type)) {
    throw new DomainError("invalid", "Tipo de validación inválido");
  }
  if (type === "area" && !areaId) {
    throw new DomainError("invalid", "El área es obligatoria para una validación por área");
  }
}

export function assertInProgress(validation: ValidationRecord, message: string): void {
  if (validation.status !== "in_progress") throw new DomainError("conflict", message);
}

// Un ítem 'added' nace verificado (expected 0 / actual contado, con el lote ya
// creado con la cantidad real): recalcularlo lo marcaría como falsa
// inconsistencia. Un error al agregarlo se corrige editando el lote.
export function assertNotAddedItem(item: ValidationItemRecord): void {
  if (item.status === "added") {
    throw new DomainError("conflict", "Los ítems agregados durante la validación no se re-verifican");
  }
}

export function assertValidCount(actualQuantity: number | null | undefined): asserts actualQuantity is number {
  if (actualQuantity === undefined || actualQuantity === null || actualQuantity < 0) {
    throw new DomainError("invalid", "La cantidad real es obligatoria");
  }
}

// "not_found" queda reservado para cuando se esperaba stock y no apareció
// nada: un lote que ya figuraba en 0 y sigue en 0 es "confirmed".
export function countStatus(expected: number, actual: number): CountStatus {
  if (actual === expected) return "confirmed";
  if (actual === 0) return "not_found";
  return "inconsistent";
}

export function toDateOnly(value: Date | string): string {
  return new Date(value).toISOString().split("T")[0];
}

// El diálogo de verificación viene prellenado con la fecha del lote, así que
// solo es una corrección si difiere de la del inventario; si no, guardarla
// marcaría una discrepancia aunque el conteo sea perfecto.
export function expiryCorrection(
  reported: string | null | undefined,
  system: Date | null
): string | null {
  const reportedDate = reported ? toDateOnly(reported) : null;
  const systemDate = system ? toDateOnly(system) : null;
  return reportedDate === systemDate ? null : reportedDate;
}

// Qué cambia en el lote al aplicar los ajustes de un ítem verificado.
// not_found se asume conteo real 0 (la fila del lote se conserva).
export function planAdjustment(item: AdjustableItem, current: ValidationLot): LotAdjustment | null {
  const adjustment: LotAdjustment = { inventory_id: item.inventoryId };
  if (item.status === "inconsistent" || item.status === "not_found") {
    const newQty = item.status === "not_found" ? 0 : (item.actualQuantity ?? 0);
    if (newQty !== current.quantityAvailable) {
      adjustment.quantity = { from: current.quantityAvailable, to: newQty };
    }
  }
  if (item.actualExpiryDate) {
    const currentExpiry = current.expiryDate ? toDateOnly(current.expiryDate) : null;
    const newExpiry = toDateOnly(item.actualExpiryDate);
    if (newExpiry !== currentExpiry) {
      adjustment.expiry_date = { from: currentExpiry, to: newExpiry };
    }
  }
  return adjustment.quantity || adjustment.expiry_date ? adjustment : null;
}
