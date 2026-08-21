-- =============================================================================
-- Migración 028 — Días de alerta de vencimiento por producto
-- =============================================================================
-- Agrega expiry_alert_days a "products": días de anticipación propios del
-- producto para la alerta de "próximo a vencer". Completa la cascada que hasta
-- ahora saltaba directo del lote al global:
--
--   inventory.expiry_alert_days  (migración 027, por lote)
--     → products.expiry_alert_days  (esta migración, por producto)
--       → configuracion.expiry_alert_days  (global)
--
-- NULL (el default) significa "usar el valor del siguiente nivel". Análogo a
-- products.low_stock_threshold (migración 019).
--
-- Ejecutar:
--   psql "$DB_CONNECTION" -f db/migrations/028_products_expiry_alert_days.sql
-- =============================================================================

BEGIN;

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS expiry_alert_days INTEGER
  CHECK (expiry_alert_days IS NULL OR expiry_alert_days >= 0);

COMMENT ON COLUMN products.expiry_alert_days IS
  'Días de anticipación para la alerta de vencimiento de este producto; NULL = usar el global de configuracion. El lote (inventory.expiry_alert_days) tiene prioridad sobre este valor';

COMMIT;
