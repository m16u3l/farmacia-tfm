import { resolveExpiryAlertDays, resolveLowStockThreshold } from '../stockAlerts';

// La cascada del cliente tiene que dar el mismo resultado que los COALESCE del
// servidor (ver /api/cron y /api/inventory-validations).
describe('resolveExpiryAlertDays (lote → producto → global)', () => {
  it('el valor del lote gana sobre el del producto y el global', () => {
    expect(resolveExpiryAlertDays(90, 60, 40)).toBe(90);
  });

  it('sin valor de lote usa el del producto', () => {
    expect(resolveExpiryAlertDays(null, 60, 40)).toBe(60);
    expect(resolveExpiryAlertDays(undefined, 60, 40)).toBe(60);
  });

  it('sin valor de lote ni de producto cae al global', () => {
    expect(resolveExpiryAlertDays(null, null, 40)).toBe(40);
    expect(resolveExpiryAlertDays(undefined, undefined, 40)).toBe(40);
  });

  it('un 0 explícito es un umbral válido y no cae al siguiente nivel', () => {
    expect(resolveExpiryAlertDays(0, 60, 40)).toBe(0);
    expect(resolveExpiryAlertDays(null, 0, 40)).toBe(0);
  });
});

describe('resolveLowStockThreshold (producto → global)', () => {
  it('el valor del producto gana sobre el global', () => {
    expect(resolveLowStockThreshold(30, 10)).toBe(30);
  });

  it('sin valor propio cae al global', () => {
    expect(resolveLowStockThreshold(null, 10)).toBe(10);
    expect(resolveLowStockThreshold(undefined, 10)).toBe(10);
  });

  it('un 0 explícito es un umbral válido', () => {
    expect(resolveLowStockThreshold(0, 10)).toBe(0);
  });
});
