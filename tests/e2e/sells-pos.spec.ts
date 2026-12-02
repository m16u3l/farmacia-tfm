import { test, expect, Page, APIRequestContext, request as playwrightRequest } from '@playwright/test';

const ADMIN = { email: 'admin@biofarm.bo', password: 'biofarm2026' };
const CAJERO = { email: 'caja@biofarm.bo', password: 'biofarm2026' };

interface Lot {
  inventory_id: number;
  quantity_available: number;
}

async function login(page: Page, creds: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(creds.email);
  await page.getByLabel('Contraseña').fill(creds.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL('**/dashboard');
}

function isoDateFromToday(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

async function stockOf(api: APIRequestContext, inventoryId: number) {
  const res = await api.get(`/api/inventory/${inventoryId}`);
  expect(res.ok()).toBeTruthy();
  return Number(((await res.json()) as Lot).quantity_available);
}

test.describe.configure({ mode: 'serial' });

test.describe('Punto de venta', () => {
  // Producto propio de la corrida con dos lotes: "early" vence antes (FEFO) y
  // "late" después. Un precio con centavos aleatorios identifica la venta en
  // la lista aunque otras pruebas vendan en paralelo.
  const productName = `E2ETPV${Date.now()}`;
  const price = 17 + Math.floor(Math.random() * 99) / 100;
  const money = `$${price.toFixed(2)}`;
  let admin: APIRequestContext;
  let productId: number;
  let early: Lot;
  let late: Lot;

  test.beforeAll(async ({ baseURL }) => {
    admin = await playwrightRequest.newContext({ baseURL });
    expect((await admin.post('/api/auth/login', { data: ADMIN })).ok()).toBeTruthy();

    const areas: { area_id: number }[] = await (await admin.get('/api/inventory-areas')).json();
    const areaId = areas[0].area_id;

    const product = await admin.post('/api/products', { data: { name: productName, status: true } });
    expect(product.ok()).toBeTruthy();
    productId = (await product.json()).product_id;

    const createLot = async (batch: string, expiry: string) => {
      const res = await admin.post('/api/inventory', {
        data: {
          product_id: productId,
          batch_number: batch,
          expiry_date: expiry,
          quantity_available: 5,
          area_id: areaId,
          purchase_price: 10,
          sale_price: price,
        },
      });
      expect(res.ok()).toBeTruthy();
      return (await res.json()) as Lot;
    };
    early = await createLot('E2E-EARLY', isoDateFromToday(60));
    late = await createLot('E2E-LATE', isoDateFromToday(300));
  });

  test.afterAll(async () => {
    // Limpieza best-effort: si una prueba falló a mitad, puede quedar algo atado.
    await admin.delete(`/api/inventory/${early.inventory_id}`);
    await admin.delete(`/api/inventory/${late.inventory_id}`);
    await admin.delete(`/api/products/${productId}`);
    await admin.dispose();
  });

  test('vender un lote que no vence primero pide confirmación FEFO y descuenta stock', async ({ page }) => {
    await login(page, CAJERO);
    // Escribir antes de que llegue el inventario deja el buscador sin filtrar.
    const inventoryLoaded = page.waitForResponse((r) => r.url().endsWith('/api/inventory') && r.ok());
    await page.goto('/sells');
    await inventoryLoaded;

    await page.getByLabel('Producto (nombre, código de barras o principio activo)').fill(productName);
    const options = page.getByRole('option');
    await expect(options).toHaveCount(2);
    await expect(options.filter({ hasText: 'Vence primero' })).toHaveCount(1);
    await options.filter({ hasNotText: 'Vence primero' }).click();
    await page.getByRole('button', { name: 'Agregar' }).click();

    await page.getByRole('button', { name: `Cobrar ${money}` }).click();
    await expect(page.getByText('Hay un lote que vence antes')).toBeVisible();
    await page.getByRole('button', { name: 'Vender de todos modos' }).click();
    await expect(page.getByText('Venta creada exitosamente')).toBeVisible();

    expect(await stockOf(admin, late.inventory_id)).toBe(4);
    expect(await stockOf(admin, early.inventory_id)).toBe(5);
  });

  test('anular la venta repone el stock del lote', async ({ page }) => {
    // El admin anula: si otra prueba cerró la caja del cajero, la venta queda
    // bloqueada para él pero no para el admin.
    await login(page, ADMIN);
    await page.goto('/sells');

    // Contenedor más interno (fila de la tabla o tarjeta móvil) con el total y el botón.
    const saleRow = page
      .locator('div')
      .filter({ hasText: money })
      .filter({ has: page.getByLabel('Eliminar venta') })
      .last();
    await saleRow.getByLabel('Eliminar venta').click();
    await page.getByRole('dialog').getByRole('button', { name: /eliminar|confirmar|aceptar/i }).click();
    await expect(page.getByText('Venta eliminada exitosamente')).toBeVisible();

    expect(await stockOf(admin, late.inventory_id)).toBe(5);
  });
});
