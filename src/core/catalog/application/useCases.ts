import type { Actor, AuditLog } from "../../shared/ports";
import {
  assertValidThresholds,
  normalizeProduct,
  productNotFound,
  type AlertThresholds,
  type ProductData,
} from "../domain/product";
import type { CatalogUnitOfWork } from "./ports";

export interface CatalogDeps {
  uow: CatalogUnitOfWork;
  audit: AuditLog;
}

export async function createProduct(deps: CatalogDeps, actor: Actor, data: ProductData): Promise<number> {
  const product = normalizeProduct(data);
  const productId = await deps.uow.run((tx) => tx.insertProduct(product, actor.userId));
  await deps.audit(actor.userId, "create", "product", productId, { name: data.name });
  return productId;
}

export async function updateProduct(
  deps: CatalogDeps,
  actor: Actor,
  productId: number,
  data: ProductData
): Promise<void> {
  const product = normalizeProduct(data);
  if (!(await deps.uow.run((tx) => tx.updateProduct(productId, product)))) throw productNotFound();
  await deps.audit(actor.userId, "update", "product", productId, { name: data.name });
}

// Edición rápida de los umbrales de alerta: solo toca esas dos columnas.
export async function updateProductThresholds(
  deps: CatalogDeps,
  actor: Actor,
  productId: number,
  thresholds: AlertThresholds
): Promise<void> {
  assertValidThresholds(thresholds);
  if (!(await deps.uow.run((tx) => tx.setThresholds(productId, thresholds)))) throw productNotFound();
  await deps.audit(actor.userId, "update", "product", productId, {
    low_stock_threshold: thresholds.lowStockThreshold,
    expiry_alert_days: thresholds.expiryAlertDays,
  });
}

export async function deleteProduct(deps: CatalogDeps, actor: Actor, productId: number): Promise<void> {
  if (!(await deps.uow.run((tx) => tx.deleteProduct(productId)))) throw productNotFound();
  await deps.audit(actor.userId, "delete", "product", productId);
}
