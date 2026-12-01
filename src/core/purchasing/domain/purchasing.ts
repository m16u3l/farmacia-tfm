import { DomainError } from "../../shared/domainError";

export const ORDER_STATUSES = ["pendiente", "comprado", "descartado"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const EXPENSE_CATEGORIES = ["administrativo", "orden_compra"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export function orderNotFound(): DomainError {
  return new DomainError("not_found", "Orden no encontrada");
}

export function expenseNotFound(): DomainError {
  return new DomainError("not_found", "Gasto no encontrado");
}

// Una solicitud de reposición es una lista de productos faltantes, sin repetidos.
export function orderProducts(productIds: unknown): number[] {
  if (!Array.isArray(productIds) || productIds.length === 0) {
    throw new DomainError("invalid", "Selecciona al menos un producto faltante");
  }
  return [...new Set(productIds as number[])];
}

export function assertValidOrderStatus(status: string | null): void {
  if (status && !(ORDER_STATUSES as readonly string[]).includes(status)) {
    throw new DomainError("invalid", "Estado inválido");
  }
}

export function assertValidExpenseCategory(category: string | null): void {
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category as string)) {
    throw new DomainError("invalid", "Categoría inválida");
  }
}

export function expenseAmount(amount: unknown): number {
  const parsed = Number(amount);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new DomainError("invalid", "El monto debe ser mayor a 0");
  }
  return parsed;
}

export interface SupplierData {
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
}

export function supplierNotFound(): DomainError {
  return new DomainError("not_found", "Proveedor no encontrado");
}

export function supplierEmailTaken(): DomainError {
  return new DomainError("invalid", "El correo electrónico ya está registrado");
}

// Los proveedores solo puede crearlos/modificarlos un administrador.
export function assertCanManageSuppliers(role: string | null): void {
  if (role !== "admin") {
    throw new DomainError("forbidden", "Solo un administrador puede modificar proveedores");
  }
}
