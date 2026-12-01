import { foreignKeyError } from "../pgErrors";

describe("foreignKeyError", () => {
  it("referencia inexistente (o de otra farmacia) → invalid", () => {
    const error = foreignKeyError({
      code: "23503",
      detail: 'Key (tenant_id, product_id)=(2, 1) is not present in table "products".',
    });
    expect(error).toMatchObject({ kind: "invalid", message: "Uno de los registros relacionados no existe" });
  });

  it("borrar algo en uso → conflict", () => {
    const error = foreignKeyError({
      code: "23503",
      detail: 'Key (tenant_id, inventory_id)=(1, 5) is still referenced from table "sell_items".',
    });
    expect(error).toMatchObject({ kind: "conflict" });
  });

  it("ignora otros errores", () => {
    expect(foreignKeyError({ code: "23505" })).toBeNull();
    expect(foreignKeyError(new Error("x"))).toBeNull();
    expect(foreignKeyError(undefined)).toBeNull();
  });
});
