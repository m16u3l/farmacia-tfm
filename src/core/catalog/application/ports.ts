import type { AlertThresholds, ProductData } from "../domain/product";

export interface CatalogTransaction {
  insertProduct(data: ProductData, createdBy: number | null): Promise<number>;
  // false si no existe (o es de otra farmacia).
  updateProduct(productId: number, data: ProductData): Promise<boolean>;
  setThresholds(productId: number, thresholds: AlertThresholds): Promise<boolean>;
  // Lanza productInUse() si tiene lotes u otros registros asociados.
  deleteProduct(productId: number): Promise<boolean>;
}

export interface CatalogUnitOfWork {
  run<T>(work: (tx: CatalogTransaction) => Promise<T>): Promise<T>;
}
