import { DomainError } from "../../../shared/domainError";
import { productInUse, type ProductData } from "../../domain/product";
import type { CatalogTransaction } from "../ports";
import {
  createProduct,
  deleteProduct,
  updateProduct,
  updateProductThresholds,
  type CatalogDeps,
} from "../useCases";

function setup() {
  const products = new Map<number, ProductData & { inUse?: boolean }>();
  const audit = jest.fn().mockResolvedValue(undefined);
  let nextId = 1;
  const tx: CatalogTransaction = {
    async insertProduct(data) {
      const id = nextId++;
      products.set(id, { ...data });
      return id;
    },
    async updateProduct(id, data) {
      if (!products.has(id)) return false;
      products.set(id, { ...data });
      return true;
    },
    async setThresholds(id, t) {
      const product = products.get(id);
      if (!product) return false;
      Object.assign(product, t);
      return true;
    },
    async deleteProduct(id) {
      if (products.get(id)?.inUse) throw productInUse();
      return products.delete(id);
    },
  };
  const deps: CatalogDeps = { uow: { run: (work) => work(tx) }, audit };
  return { deps, products, audit };
}

const actor = { userId: 1, role: "admin" };
const product = (overrides: Partial<ProductData> = {}): ProductData => ({
  name: "Paracetamol",
  description: null,
  possibleUses: null,
  additionalInfo: null,
  laboratory: null,
  activeIngredient: null,
  concentration: null,
  healthRegistry: null,
  category: null,
  type: "medicamento",
  dosageForm: null,
  unit: "unidad",
  dosageInstructions: null,
  barcode: null,
  saleControl: null,
  lowStockThreshold: null,
  expiryAlertDays: null,
  status: true,
  ...overrides,
});

async function domainError(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    return error as DomainError;
  }
  throw new Error("se esperaba un DomainError");
}

describe("productos", () => {
  it("normaliza el código de barras y aplica el control de venta por defecto", async () => {
    const { deps, products } = setup();
    const id = await createProduct(deps, actor, product({ barcode: "   " }));
    expect(products.get(id)).toMatchObject({ barcode: null, saleControl: "libre" });
    await updateProduct(deps, actor, id, product({ barcode: " 7790 ", saleControl: "receta" }));
    expect(products.get(id)).toMatchObject({ barcode: "7790", saleControl: "receta" });
  });

  it("valida umbrales y da not_found para productos inexistentes", async () => {
    const { deps, products } = setup();
    const id = await createProduct(deps, actor, product());
    await updateProductThresholds(deps, actor, id, { lowStockThreshold: 5, expiryAlertDays: null });
    expect(products.get(id)).toMatchObject({ lowStockThreshold: 5, expiryAlertDays: null });

    expect(
      (await domainError(updateProductThresholds(deps, actor, id, { lowStockThreshold: -1, expiryAlertDays: null })))
        .kind
    ).toBe("invalid");
    expect((await domainError(updateProduct(deps, actor, 99, product()))).kind).toBe("not_found");
    expect((await domainError(deleteProduct(deps, actor, 99))).kind).toBe("not_found");
  });

  it("no elimina un producto en uso", async () => {
    const { deps, products } = setup();
    const id = await createProduct(deps, actor, product());
    products.get(id)!.inUse = true;
    expect((await domainError(deleteProduct(deps, actor, id))).message).toMatch(/Desactívalo/);
  });
});
