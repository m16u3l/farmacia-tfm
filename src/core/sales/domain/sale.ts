import { DomainError } from "../../shared/domainError";

export type PaymentMethod = "efectivo" | "qr_transferencia";

export interface SaleLine {
  inventoryId: number;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Lot {
  inventoryId: number;
  productId: number;
  productName: string;
  quantityAvailable: number;
  expiryDate: Date | null;
  // Decimal tal como lo guarda la BD; se congela en unit_cost para que la
  // ganancia histórica no cambie si luego se actualiza el precio de compra.
  purchasePrice: string | null;
}

export function saleTotal(lines: { subtotal: number }[]): number {
  return lines.reduce((sum, line) => sum + line.subtotal, 0);
}

export function lotNotFound(): DomainError {
  return new DomainError("not_found", "Uno de los lotes ya no existe en el inventario");
}

export function saleNotFound(): DomainError {
  return new DomainError("not_found", "Venta no encontrada");
}

export function assertNotExpired(lot: Lot, now: Date): void {
  if (lot.expiryDate && lot.expiryDate < now) {
    throw new DomainError(
      "conflict",
      "No se puede vender un lote vencido (revise Validación de Inventario)"
    );
  }
}

export function assertEnoughStock(available: number, requested: number): void {
  if (available < requested) {
    throw new DomainError(
      "conflict",
      `Stock insuficiente: solo quedan ${available} unidades disponibles`
    );
  }
}

// Regla FEFO: hay otro lote del mismo producto, con stock y sin vencer, que
// vence antes que el elegido. Se puede saltar con confirmación del cajero.
export function fefoConflict(productName: string, batchNumber: string | null): DomainError {
  return new DomainError(
    "conflict",
    `FEFO: de "${productName}" existe otro lote${batchNumber ? ` (${batchNumber})` : ""} que vence antes y aún tiene stock. Vende ese lote primero, o confirma para continuar con el elegido.`,
    "fefo_conflict"
  );
}

// Una venta incluida en un cierre de caja queda bloqueada salvo para admin.
export function assertSaleEditable(
  closureId: number | null,
  role: string | null,
  verb: "modificarse" | "eliminarse"
): void {
  if (closureId !== null && role !== "admin") {
    throw new DomainError(
      "forbidden",
      `Esta venta ya fue incluida en un cierre de caja y no puede ${verb}`
    );
  }
}

// Diferencia de unidades por lote entre la venta original y la editada
// (positivo = hay que descontar más stock, negativo = hay que reponer).
export function quantityDeltas(
  oldItems: { inventoryId: number; quantity: number }[],
  newItems: { inventoryId: number; quantity: number }[]
): Map<number, number> {
  const deltas = new Map<number, number>();
  for (const item of newItems) {
    deltas.set(item.inventoryId, (deltas.get(item.inventoryId) ?? 0) + item.quantity);
  }
  for (const item of oldItems) {
    deltas.set(item.inventoryId, (deltas.get(item.inventoryId) ?? 0) - item.quantity);
  }
  return deltas;
}
