import { roleCanAccessApi } from "@/lib/permissions";

describe("roleCanAccessApi", () => {
  it("el cajero puede leer productos, áreas y configuración (los usa Lotes y stock)", () => {
    expect(roleCanAccessApi("cajero", "/api/products", "GET")).toBe(true);
    expect(roleCanAccessApi("cajero", "/api/inventory-areas/3/lots", "GET")).toBe(true);
    expect(roleCanAccessApi("farmaceutico", "/api/configuracion", "GET")).toBe(true);
  });

  it("pero no puede modificarlos", () => {
    expect(roleCanAccessApi("cajero", "/api/products", "POST")).toBe(false);
    expect(roleCanAccessApi("cajero", "/api/inventory-areas/3", "PUT")).toBe(false);
    expect(roleCanAccessApi("farmaceutico", "/api/configuracion", "PUT")).toBe(false);
  });

  it("los demás dominios siguen restringidos también en lectura", () => {
    expect(roleCanAccessApi("cajero", "/api/expenses", "GET")).toBe(false);
    expect(roleCanAccessApi("cajero", "/api/users", "GET")).toBe(false);
    expect(roleCanAccessApi("farmaceutico", "/api/employees", "GET")).toBe(false);
  });

  it("admin accede a todo", () => {
    expect(roleCanAccessApi("admin", "/api/configuracion", "PUT")).toBe(true);
  });
});
