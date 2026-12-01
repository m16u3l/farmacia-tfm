-- =============================================================================
-- Migración 029 — Multi-farmacia (SaaS), paso EXPAND
-- =============================================================================
-- Cada farmacia es un "tenant". Todas las tablas ganan tenant_id y el
-- aislamiento lo hace Postgres con RLS, no cada query:
--
--   * La app abre cada conexión de petición con
--       set_config('role', 'biofarm_app', false)       -- rol SIN bypass de RLS
--       set_config('app.tenant_id', '<id>', false)     -- farmacia de la sesión
--     (ver src/config/db.ts). Las políticas "tenant_isolation" solo dejan
--     ver/escribir filas con tenant_id = current_tenant_id().
--   * Login, cron y scripts usan el rol dueño (postgres), que ignora RLS.
--   * PostgREST/anon sigue sin acceso: las políticas son solo TO biofarm_app.
--
-- Los datos existentes pasan a la farmacia 1 (BioFarm).
--
-- EXPAND/CONTRACT: aquí el default de tenant_id es 1, para que el código ya
-- desplegado (que no fija app.tenant_id) siga insertando sin romperse. Tras
-- desplegar el código multi-farmacia, correr la 030, que cambia el default a
-- current_tenant_id(). No crear farmacias nuevas antes de la 030.
--
-- Idempotente. Ejecutar:
--   psql "$DB_CONNECTION" -f db/migrations/029_multi_tenant.sql
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS tenants (
  tenant_id   SERIAL PRIMARY KEY,
  name        VARCHAR(150) NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;

INSERT INTO tenants (tenant_id, name) VALUES (1, 'BioFarm') ON CONFLICT DO NOTHING;
SELECT setval('tenants_tenant_id_seq', (SELECT MAX(tenant_id) FROM tenants));

CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS INTEGER
LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('app.tenant_id', true), '')::INTEGER $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biofarm_app') THEN
    CREATE ROLE biofarm_app NOLOGIN NOBYPASSRLS;
  END IF;
END $$;
-- El usuario de conexión de la app tiene que poder hacer SET ROLE biofarm_app.
GRANT biofarm_app TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO biofarm_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO biofarm_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO biofarm_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO biofarm_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO biofarm_app;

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
    EXECUTE format(
      'ALTER TABLE %I ADD COLUMN IF NOT EXISTS tenant_id INTEGER NOT NULL DEFAULT 1 REFERENCES tenants(tenant_id)', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (tenant_id)', 'idx_' || t || '_tenant', t);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I TO biofarm_app '
      'USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())', t);
  END LOOP;
END $$;

-- Unicidades que pasan a ser por farmacia. users.email sigue siendo global:
-- el login identifica la farmacia por el email.
ALTER TABLE products  DROP CONSTRAINT IF EXISTS products_barcode_key;
ALTER TABLE suppliers DROP CONSTRAINT IF EXISTS suppliers_email_key;
ALTER TABLE employees DROP CONSTRAINT IF EXISTS employees_email_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_products_tenant_barcode  ON products  (tenant_id, barcode);
CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_tenant_email   ON suppliers (tenant_id, email);
CREATE UNIQUE INDEX IF NOT EXISTS uq_employees_tenant_email   ON employees (tenant_id, email);
-- Una sola fila de configuración por farmacia.
CREATE UNIQUE INDEX IF NOT EXISTS uq_configuracion_tenant     ON configuracion (tenant_id);

DROP INDEX IF EXISTS uq_inventory_validations_in_progress_area;
DROP INDEX IF EXISTS uq_inventory_validations_in_progress_global;
CREATE UNIQUE INDEX uq_inventory_validations_in_progress_area
  ON inventory_validations (tenant_id, type, area_id)
  WHERE status = 'in_progress' AND type = 'area';
CREATE UNIQUE INDEX uq_inventory_validations_in_progress_global
  ON inventory_validations (tenant_id, type)
  WHERE status = 'in_progress' AND type <> 'area';

-- Claves foráneas compuestas (tenant_id, columna): RLS no aplica a la
-- validación de FKs, así que sin esto una farmacia podría referenciar filas
-- de otra (p. ej. un lote apuntando al producto de otra farmacia). SET NULL
-- solo anula la columna referenciada, nunca tenant_id (requiere Postgres 15+).
DO $$
DECLARE
  fk RECORD;
BEGIN
  FOR fk IN
    SELECT c.conname, c.conrelid::regclass AS child, c.confrelid::regclass AS parent,
           a.attname AS col, pa.attname AS parent_col, c.confdeltype AS on_delete
    FROM pg_constraint c
    JOIN pg_attribute a  ON a.attrelid = c.conrelid   AND a.attnum = c.conkey[1]
    JOIN pg_attribute pa ON pa.attrelid = c.confrelid AND pa.attnum = c.confkey[1]
    WHERE c.contype = 'f'
      AND c.connamespace = 'public'::regnamespace
      AND c.confrelid <> 'tenants'::regclass
      AND array_length(c.conkey, 1) = 1
  LOOP
    EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS %I ON %s (tenant_id, %I)',
      'uq_' || fk.parent::text || '_tenant_' || fk.parent_col, fk.parent, fk.parent_col);
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.child, fk.conname);
    EXECUTE format(
      'ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (tenant_id, %I) REFERENCES %s (tenant_id, %I) ON DELETE %s',
      fk.child, fk.conname, fk.col, fk.parent, fk.parent_col,
      CASE fk.on_delete
        WHEN 'n' THEN format('SET NULL (%I)', fk.col)
        WHEN 'c' THEN 'CASCADE'
        WHEN 'r' THEN 'RESTRICT'
        ELSE 'NO ACTION'
      END);
  END LOOP;
END $$;

COMMIT;
