import { DomainError } from "../../shared/domainError";

export interface ProductData {
  name: string;
  description: string | null;
  possibleUses: string | null;
  additionalInfo: string | null;
  laboratory: string | null;
  activeIngredient: string | null;
  concentration: string | null;
  healthRegistry: string | null;
  category: string | null;
  type: string | null;
  dosageForm: string | null;
  unit: string | null;
  dosageInstructions: string | null;
  barcode: string | null;
  saleControl: string | null;
  lowStockThreshold: number | null;
  expiryAlertDays: number | null;
  status: boolean;
}

export interface AlertThresholds {
  lowStockThreshold: number | null;
  expiryAlertDays: number | null;
}

export function productNotFound(): DomainError {
  return new DomainError("not_found", "Producto no encontrado");
}

export function productInUse(): DomainError {
  return new DomainError(
    "conflict",
    "No se puede eliminar el producto porque tiene inventario u otros registros asociados. Desactívalo en su lugar."
  );
}

// Un código de barras vacío no es un código: se guarda como NULL (la unicidad
// por farmacia no debe chocar entre productos sin código).
export function normalizeBarcode(barcode: unknown): string | null {
  if (typeof barcode === "string") return barcode.trim() || null;
  return (barcode as string | null | undefined) ?? null;
}

// Un entero >= 0 fija el umbral propio del producto; null vuelve al global.
export function assertValidThresholds(thresholds: AlertThresholds): void {
  const valid = (value: unknown) => value === null || (Number.isInteger(value) && (value as number) >= 0);
  if (!valid(thresholds.lowStockThreshold) || !valid(thresholds.expiryAlertDays)) {
    throw new DomainError(
      "invalid",
      "Los umbrales deben ser enteros mayores o iguales a 0, o vacíos para usar el global"
    );
  }
}

const DEFAULT_SALE_CONTROL = "libre";

export function normalizeProduct(data: ProductData): ProductData {
  return {
    ...data,
    barcode: normalizeBarcode(data.barcode),
    saleControl: data.saleControl ?? DEFAULT_SALE_CONTROL,
  };
}
