import { DomainError } from "../../shared/domainError";

// Umbrales globales de la farmacia; productos y lotes pueden sobrescribirlos.
export interface Settings {
  lowStockThreshold: number;
  expiryAlertDays: number;
  validationDueDay: number;
}

// El día límite del ciclo mensual de validación existe en todos los meses.
const MAX_VALIDATION_DUE_DAY = 28;

export function assertValidSettings(settings: Settings): void {
  const nonNegativeInt = (value: number) => Number.isInteger(value) && value >= 0;
  if (!nonNegativeInt(settings.lowStockThreshold) || !nonNegativeInt(settings.expiryAlertDays)) {
    throw new DomainError("invalid", "Los parámetros deben ser números enteros mayores o iguales a 0");
  }
  const day = settings.validationDueDay;
  if (!Number.isInteger(day) || day < 1 || day > MAX_VALIDATION_DUE_DAY) {
    throw new DomainError(
      "invalid",
      `El día límite de validación debe ser un número entero entre 1 y ${MAX_VALIDATION_DUE_DAY}`
    );
  }
}
