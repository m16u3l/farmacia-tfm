import type { ExpenseCategory, SupplierData } from "../domain/purchasing";

// Persistencia de solicitudes de reposición y gastos, en una misma transacción.
export interface PurchasingTransaction {
  insertOrder(note: string | null, createdBy: number | null): Promise<number>;
  // null conserva el valor actual. false si no existe.
  updateOrder(orderId: number, status: string | null, note: string | null): Promise<boolean>;
  setOrderProducts(orderId: number, productIds: number[]): Promise<void>;
  // Borra la solicitud con sus ítems. false si no existe.
  deleteOrder(orderId: number): Promise<boolean>;
  // expenseDate null = hoy.
  insertExpense(
    expense: {
      category: ExpenseCategory;
      amount: number;
      expenseDate: string | null;
      description: string | null;
      orderId: number | null;
    },
    createdBy: number | null
  ): Promise<number>;
  // null conserva el valor actual. false si no existe.
  updateExpense(
    expenseId: number,
    patch: {
      category: string | null;
      amount: number | null;
      expenseDate: string | null;
      description: string | null;
    }
  ): Promise<boolean>;
  deleteExpense(expenseId: number): Promise<boolean>;
  // ¿Otro proveedor de la farmacia ya usa ese email?
  supplierEmailInUse(email: string, exceptSupplierId: number | null): Promise<boolean>;
  insertSupplier(data: SupplierData): Promise<number>;
  updateSupplier(supplierId: number, data: SupplierData): Promise<boolean>;
  deleteSupplier(supplierId: number): Promise<boolean>;
}

export interface PurchasingUnitOfWork {
  run<T>(work: (tx: PurchasingTransaction) => Promise<T>): Promise<T>;
}
