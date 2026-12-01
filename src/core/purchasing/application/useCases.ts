import type { Actor, AuditLog } from "../../shared/ports";
import {
  assertCanManageSuppliers,
  assertValidExpenseCategory,
  assertValidOrderStatus,
  expenseAmount,
  expenseNotFound,
  orderNotFound,
  orderProducts,
  supplierEmailTaken,
  supplierNotFound,
  type ExpenseCategory,
  type SupplierData,
} from "../domain/purchasing";
import type { PurchasingUnitOfWork } from "./ports";

export interface PurchasingDeps {
  uow: PurchasingUnitOfWork;
  audit: AuditLog;
}

export async function createOrder(
  deps: PurchasingDeps,
  actor: Actor,
  cmd: { productIds: unknown; note: string | null }
): Promise<number> {
  const productIds = orderProducts(cmd.productIds);
  const orderId = await deps.uow.run(async (tx) => {
    const id = await tx.insertOrder(cmd.note || null, actor.userId);
    await tx.setOrderProducts(id, productIds);
    return id;
  });
  await deps.audit(actor.userId, "create", "order", orderId, {
    product_ids: cmd.productIds,
    note: cmd.note,
  });
  return orderId;
}

// Cada campo es opcional: lo que no llega conserva su valor actual.
export async function updateOrder(
  deps: PurchasingDeps,
  actor: Actor,
  orderId: number,
  cmd: { status: string | null; note: string | null; productIds: unknown }
): Promise<void> {
  assertValidOrderStatus(cmd.status);
  const productIds = cmd.productIds ? orderProducts(cmd.productIds) : null;

  await deps.uow.run(async (tx) => {
    if (!(await tx.updateOrder(orderId, cmd.status, cmd.note))) throw orderNotFound();
    if (productIds) await tx.setOrderProducts(orderId, productIds);
  });
  await deps.audit(actor.userId, "update", "order", orderId, {
    status: cmd.status,
    note: cmd.note,
    product_ids: cmd.productIds,
  });
}

export async function deleteOrder(deps: PurchasingDeps, actor: Actor, orderId: number): Promise<void> {
  if (!(await deps.uow.run((tx) => tx.deleteOrder(orderId)))) throw orderNotFound();
  await deps.audit(actor.userId, "delete", "order", orderId);
}

export async function createExpense(
  deps: PurchasingDeps,
  actor: Actor,
  cmd: {
    category: string | null;
    amount: unknown;
    expenseDate: string | null;
    description: string | null;
    orderId: number | null;
  }
): Promise<number> {
  assertValidExpenseCategory(cmd.category);
  const amount = expenseAmount(cmd.amount);
  const category = cmd.category as ExpenseCategory;

  const expenseId = await deps.uow.run((tx) =>
    tx.insertExpense(
      {
        category,
        amount,
        expenseDate: cmd.expenseDate,
        description: cmd.description,
        orderId: cmd.orderId,
      },
      actor.userId
    )
  );
  await deps.audit(actor.userId, "create", "expense", expenseId, {
    category,
    amount,
    order_id: cmd.orderId,
  });
  return expenseId;
}

// Cada campo es opcional: lo que no llega conserva su valor actual.
export async function updateExpense(
  deps: PurchasingDeps,
  actor: Actor,
  expenseId: number,
  cmd: {
    category: string | null;
    amount: unknown;
    expenseDate: string | null;
    description: string | null;
  }
): Promise<void> {
  if (cmd.category) assertValidExpenseCategory(cmd.category);
  const amount = cmd.amount !== undefined ? expenseAmount(cmd.amount) : null;

  const updated = await deps.uow.run((tx) =>
    tx.updateExpense(expenseId, {
      category: cmd.category,
      amount,
      expenseDate: cmd.expenseDate,
      description: cmd.description,
    })
  );
  if (!updated) throw expenseNotFound();
  await deps.audit(actor.userId, "update", "expense", expenseId, {
    category: cmd.category,
    amount: cmd.amount,
  });
}

export async function deleteExpense(
  deps: PurchasingDeps,
  actor: Actor,
  expenseId: number
): Promise<void> {
  if (!(await deps.uow.run((tx) => tx.deleteExpense(expenseId)))) throw expenseNotFound();
  await deps.audit(actor.userId, "delete", "expense", expenseId);
}

export async function createSupplier(deps: PurchasingDeps, actor: Actor, data: SupplierData): Promise<number> {
  assertCanManageSuppliers(actor.role);
  return deps.uow.run(async (tx) => {
    if (data.email && (await tx.supplierEmailInUse(data.email, null))) throw supplierEmailTaken();
    return tx.insertSupplier(data);
  });
}

export async function updateSupplier(
  deps: PurchasingDeps,
  actor: Actor,
  supplierId: number,
  data: SupplierData
): Promise<void> {
  assertCanManageSuppliers(actor.role);
  await deps.uow.run(async (tx) => {
    if (data.email && (await tx.supplierEmailInUse(data.email, supplierId))) throw supplierEmailTaken();
    if (!(await tx.updateSupplier(supplierId, data))) throw supplierNotFound();
  });
}

export async function deleteSupplier(deps: PurchasingDeps, actor: Actor, supplierId: number): Promise<void> {
  assertCanManageSuppliers(actor.role);
  if (!(await deps.uow.run((tx) => tx.deleteSupplier(supplierId)))) throw supplierNotFound();
}
