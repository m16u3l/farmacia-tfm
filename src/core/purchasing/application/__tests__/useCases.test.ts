import { DomainError } from "../../../shared/domainError";
import type { PurchasingTransaction } from "../ports";
import {
  createExpense,
  createOrder,
  createSupplier,
  deleteSupplier,
  updateSupplier,
  deleteExpense,
  deleteOrder,
  updateExpense,
  updateOrder,
  type PurchasingDeps,
} from "../useCases";

function setup() {
  const orders = new Map<number, { status: string; note: string | null; products: number[] }>();
  const expenses = new Map<number, Record<string, unknown>>();
  const suppliers = new Map<number, { email: string | null }>();
  const audit = jest.fn().mockResolvedValue(undefined);
  let nextId = 1;

  const tx: PurchasingTransaction = {
    async insertOrder(note) {
      const id = nextId++;
      orders.set(id, { status: "pendiente", note, products: [] });
      return id;
    },
    async updateOrder(id, status, note) {
      const order = orders.get(id);
      if (!order) return false;
      order.status = status ?? order.status;
      order.note = note ?? order.note;
      return true;
    },
    async setOrderProducts(id, productIds) {
      orders.get(id)!.products = productIds;
    },
    async deleteOrder(id) {
      return orders.delete(id);
    },
    async insertExpense(expense) {
      const id = nextId++;
      expenses.set(id, { ...expense });
      return id;
    },
    async updateExpense(id, patch) {
      const expense = expenses.get(id);
      if (!expense) return false;
      for (const [key, value] of Object.entries(patch)) if (value !== null) expense[key] = value;
      return true;
    },
    async deleteExpense(id) {
      return expenses.delete(id);
    },
    async supplierEmailInUse(email, exceptId) {
      return [...suppliers].some(([id, s]) => s.email === email && id !== exceptId);
    },
    async insertSupplier(data) {
      const id = nextId++;
      suppliers.set(id, { email: data.email });
      return id;
    },
    async updateSupplier(id, data) {
      if (!suppliers.has(id)) return false;
      suppliers.set(id, { email: data.email });
      return true;
    },
    async deleteSupplier(id) {
      return suppliers.delete(id);
    },
  };

  const deps: PurchasingDeps = { uow: { run: (work) => work(tx) }, audit };
  return { deps, orders, expenses, suppliers, audit };
}

const actor = { userId: 1, role: "admin" };

async function domainError(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    return error as DomainError;
  }
  throw new Error("se esperaba un DomainError");
}

describe("solicitudes de reposición", () => {
  it("crea sin productos repetidos y actualiza solo lo enviado", async () => {
    const { deps, orders } = setup();
    const id = await createOrder(deps, actor, { productIds: [3, 5, 3], note: "urgente" });
    expect(orders.get(id)).toEqual({ status: "pendiente", note: "urgente", products: [3, 5] });

    await updateOrder(deps, actor, id, { status: "comprado", note: null, productIds: undefined });
    expect(orders.get(id)).toEqual({ status: "comprado", note: "urgente", products: [3, 5] });
  });

  it("valida productos y estado, y da not_found si no existe", async () => {
    const { deps } = setup();
    expect((await domainError(createOrder(deps, actor, { productIds: [], note: null }))).message).toBe(
      "Selecciona al menos un producto faltante"
    );
    expect(
      (await domainError(updateOrder(deps, actor, 1, { status: "perdido", note: null, productIds: undefined })))
        .message
    ).toBe("Estado inválido");
    expect((await domainError(updateOrder(deps, actor, 9, { status: null, note: null, productIds: [1] }))).kind).toBe(
      "not_found"
    );
    expect((await domainError(deleteOrder(deps, actor, 9))).kind).toBe("not_found");
  });
});

describe("gastos", () => {
  const expense = (overrides = {}) => ({
    category: "administrativo",
    amount: "15.5",
    expenseDate: null,
    description: null,
    orderId: null,
    ...overrides,
  });

  it("registra con el monto numérico y edita parcialmente", async () => {
    const { deps, expenses, audit } = setup();
    const id = await createExpense(deps, actor, expense());
    expect(expenses.get(id)).toMatchObject({ category: "administrativo", amount: 15.5 });
    expect(audit).toHaveBeenCalledWith(1, "create", "expense", id, {
      category: "administrativo",
      amount: 15.5,
      order_id: null,
    });

    await updateExpense(deps, actor, id, { category: null, amount: undefined, expenseDate: null, description: "luz" });
    expect(expenses.get(id)).toMatchObject({ amount: 15.5, description: "luz" });

    await deleteExpense(deps, actor, id);
    expect(expenses.has(id)).toBe(false);
  });

  it("valida categoría y monto", async () => {
    const { deps } = setup();
    expect((await domainError(createExpense(deps, actor, expense({ category: "viajes" })))).message).toBe(
      "Categoría inválida"
    );
    for (const amount of [0, -3, "abc"]) {
      expect((await domainError(createExpense(deps, actor, expense({ amount })))).message).toBe(
        "El monto debe ser mayor a 0"
      );
    }
    const patch = { category: null, expenseDate: null, description: null };
    expect((await domainError(updateExpense(deps, actor, 1, { ...patch, amount: 0 }))).kind).toBe("invalid");
    expect((await domainError(updateExpense(deps, actor, 1, { ...patch, amount: undefined }))).kind).toBe(
      "not_found"
    );
  });
});

describe("proveedores", () => {
  const supplier = (email: string | null) => ({ name: "Droguería", contactName: null, phone: null, email, address: null });

  it("solo los administra un admin y sin emails repetidos", async () => {
    const { deps, suppliers } = setup();
    const cajero = { userId: 2, role: "cajero" };
    expect((await domainError(createSupplier(deps, cajero, supplier(null)))).kind).toBe("forbidden");
    expect((await domainError(deleteSupplier(deps, cajero, 1))).kind).toBe("forbidden");

    const id = await createSupplier(deps, actor, supplier("ventas@drogueria.bo"));
    expect((await domainError(createSupplier(deps, actor, supplier("ventas@drogueria.bo")))).message).toBe(
      "El correo electrónico ya está registrado"
    );
    await updateSupplier(deps, actor, id, supplier("ventas@drogueria.bo"));
    expect((await domainError(updateSupplier(deps, actor, 99, supplier(null)))).kind).toBe("not_found");
    await deleteSupplier(deps, actor, id);
    expect(suppliers.has(id)).toBe(false);
  });
});
