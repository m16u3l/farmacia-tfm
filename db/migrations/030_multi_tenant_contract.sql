-- =============================================================================
-- Migración 030 — Multi-farmacia (SaaS), paso CONTRACT
-- =============================================================================
-- Cambia el default de tenant_id de 1 a current_tenant_id(): desde aquí cada
-- INSERT queda en la farmacia de la sesión, y un INSERT sin farmacia fijada
-- falla (NOT NULL) en vez de caer en otra farmacia.
--
-- ⚠️  Correr SOLO después de desplegar el código multi-farmacia (el que fija
-- app.tenant_id en cada conexión). Con el código viejo, cada INSERT fallaría.
--
-- Idempotente. Ejecutar:
--   psql "$DB_CONNECTION" -f db/migrations/030_multi_tenant_contract.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'products', 'suppliers', 'inventory_areas', 'inventory', 'employees',
    'orders', 'order_items', 'sells', 'sell_items', 'cash_register_closures',
    'expenses', 'configuracion', 'audit_log', 'inventory_movements',
    'inventory_validations', 'inventory_validation_items'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id SET DEFAULT current_tenant_id()', t);
  END LOOP;
END $$;

COMMIT;
