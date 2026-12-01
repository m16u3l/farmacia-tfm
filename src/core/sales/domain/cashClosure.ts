import { DomainError } from "../../shared/domainError";
import type { PaymentMethod } from "./sale";

export interface PendingSale {
  saleId: number;
  saleDate: Date;
  total: number;
  paymentMethod: PaymentMethod;
}

export interface ClosureSummary {
  saleIds: number[];
  sellCount: number;
  totalAmount: number;
  totalEfectivo: number;
  totalQr: number;
  periodStart: Date;
  periodEnd: Date;
  countedCash: number;
  cashDifference: number;
}

export function assertValidCountedCash(countedCash: number): void {
  if (Number.isNaN(countedCash) || countedCash < 0) {
    throw new DomainError(
      "invalid",
      "El efectivo contado es obligatorio y debe ser un número válido"
    );
  }
}

// Un cierre toma todas las ventas pendientes del cajero; la diferencia de caja
// compara el efectivo contado solo contra las ventas en efectivo.
export function summarizeClosure(pending: PendingSale[], countedCash: number): ClosureSummary {
  if (pending.length === 0) {
    throw new DomainError("invalid", "No hay ventas pendientes de cierre");
  }
  const sum = (sales: PendingSale[]) => sales.reduce((total, sale) => total + sale.total, 0);
  const totalEfectivo = sum(pending.filter((sale) => sale.paymentMethod === "efectivo"));
  const dates = pending.map((sale) => sale.saleDate.getTime());
  return {
    saleIds: pending.map((sale) => sale.saleId),
    sellCount: pending.length,
    totalAmount: sum(pending),
    totalEfectivo,
    totalQr: sum(pending.filter((sale) => sale.paymentMethod === "qr_transferencia")),
    periodStart: new Date(Math.min(...dates)),
    periodEnd: new Date(Math.max(...dates)),
    countedCash,
    cashDifference: countedCash - totalEfectivo,
  };
}

export function assertCanCancelClosure(role: string | null): void {
  if (role !== "admin") {
    throw new DomainError("forbidden", "Solo un administrador puede anular un cierre de caja");
  }
}
