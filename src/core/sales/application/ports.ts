import type { Lot, PaymentMethod, SaleLine } from "../domain/sale";

// Operaciones de persistencia que necesitan los casos de uso de ventas. Todas
// corren dentro de una misma transacción (ver SalesUnitOfWork).
export interface SalesTransaction {
  // Bloquea el lote hasta el fin de la transacción (evita sobreventa concurrente).
  lockLot(inventoryId: number): Promise<Lot | null>;
  findEarlierLot(
    productId: number,
    excludeInventoryIds: number[],
    expiryDate: Date | null
  ): Promise<{ batchNumber: string | null } | null>;
  // null si la venta no existe (o es de otra farmacia).
  findSale(saleId: number): Promise<{ closureId: number | null } | null>;
  insertSale(userId: number | null, paymentMethod: PaymentMethod): Promise<number>;
  updatePaymentMethod(saleId: number, paymentMethod: PaymentMethod): Promise<void>;
  setTotal(saleId: number, total: number): Promise<void>;
  deleteSale(saleId: number): Promise<void>;
  // Ítems agrupados por lote.
  itemsByLot(
    saleId: number
  ): Promise<{ inventoryId: number; quantity: number; unitCost: string | null }[]>;
  insertItem(saleId: number, line: SaleLine, unitCost: string | null): Promise<void>;
  deleteItems(saleId: number): Promise<void>;
  // delta > 0 suma unidades al lote, delta < 0 las descuenta.
  adjustStock(inventoryId: number, delta: number): Promise<void>;
  recalculateClosureTotals(closureId: number): Promise<void>;
}

export interface SalesUnitOfWork {
  // Hace commit si `work` termina y rollback si lanza.
  run<T>(work: (tx: SalesTransaction) => Promise<T>): Promise<T>;
}
