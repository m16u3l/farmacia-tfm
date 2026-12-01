import { DomainError } from "../../shared/domainError";

export const TRANSFER_REASONS = ["reposicion", "reubicacion", "vencido", "dañado", "otro"] as const;
export type TransferReason = (typeof TRANSFER_REASONS)[number];

// Datos editables de un lote, tal como llegan del formulario.
export interface LotData {
  productId: number;
  batchNumber: string | null;
  expiryDate: string | null;
  expiryAlertDays: number | null;
  quantityAvailable: number;
  areaId: number | null;
  purchasePrice: number;
  salePrice: number;
}

export interface StockLot {
  inventoryId: number;
  areaId: number | null;
  quantityAvailable: number;
}

export function lotNotFound(): DomainError {
  return new DomainError("not_found", "Elemento del inventario no encontrado");
}

// Un lote sin área queda fuera de las validaciones por área y del estado de
// cobertura — si aún no tiene ubicación real, se usa "Por clasificar".
export function assertAreaAssigned(areaId: number | null): void {
  if (!areaId) throw new DomainError("invalid", "La ubicación es obligatoria");
}

export function assertValidTransferRequest(
  destinationAreaId: number | null,
  quantity: number,
  reason: string | null
): asserts reason is TransferReason {
  if (!destinationAreaId || !quantity || quantity <= 0) {
    throw new DomainError("invalid", "Área destino y cantidad (mayor a 0) son obligatorios");
  }
  if (!reason || !(TRANSFER_REASONS as readonly string[]).includes(reason)) {
    throw new DomainError("invalid", "El motivo de la transferencia es obligatorio");
  }
}

export function assertTransferable(source: StockLot, destinationAreaId: number, quantity: number): void {
  if (destinationAreaId === source.areaId) {
    throw new DomainError("invalid", "El área destino debe ser distinta al área actual");
  }
  if (quantity > source.quantityAvailable) {
    throw new DomainError("invalid", "La cantidad a transferir supera la cantidad disponible");
  }
}
