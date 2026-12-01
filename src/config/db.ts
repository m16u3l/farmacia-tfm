import { AsyncLocalStorage } from "node:async_hooks";
import { cookies } from "next/headers";
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";

const localDefaultConnection = 'postgresql://postgres:postgres@localhost:5432/farmacia';
const connectionString = process.env.DB_CONNECTION || (process.env.NODE_ENV !== 'production' ? localDefaultConnection : undefined);

if (!connectionString) {
  throw new Error('Database connection string not found in environment variables');
}

const connectionUrl = new URL(connectionString);
const isLocalConnection = ['localhost', '127.0.0.1', '::1'].includes(connectionUrl.hostname);
const poolMax = Number.parseInt(process.env.DB_POOL_MAX || '5', 10);

function createPool(max: number) {
  const created = new Pool({
    connectionString,
    ssl: isLocalConnection ? false : {
      rejectUnauthorized: false,
    },
    max,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
  created.on('error', (err) => {
    console.error('Unexpected error on idle client', err);
  });
  return created;
}

// Pools separados: las conexiones de farmacia quedan con role/app.tenant_id
// fijados a nivel sesión, y no deben reusarse nunca como conexión de plataforma.
// shortcut: set_config a nivel sesión exige un pooler en modo sesión (Supabase
// :5432); con el modo transacción (:6543) el tenant podría filtrarse entre peticiones.
const tenantBasePool = createPool(Number.isFinite(poolMax) && poolMax > 0 ? poolMax : 5);

// Rol dueño de las tablas: ignora RLS y ve TODAS las farmacias. Solo para
// login, cron y tareas de plataforma; el resto de la app usa `pool`.
export const platformPool = createPool(2);

// Only attempt connection in runtime, not during build
if (process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV === 'production') {
  console.log('Testing database connection...');
  platformPool
    .connect()
    .then((client) => {
      console.log("Database connected successfully. Connection config:", {
        host: connectionUrl.hostname,
        database: connectionUrl.pathname.slice(1),
        ssl: true,
        max_connections: platformPool.totalCount,
        environment: process.env.NODE_ENV
      });
      client.release();
    })
    .catch((err) => {
      console.error("Error connecting to database:", {
        error: err.message,
        code: err.code,
        stack: err.stack,
        detail: err.detail
      });
    });
}

const tenantOverride = new AsyncLocalStorage<number>();

// Ejecuta `work` como la farmacia indicada, sin sesión de por medio (login,
// cron, scripts). Dentro, `pool` queda limitado a esa farmacia.
export function runAsTenant<T>(tenantId: number, work: () => Promise<T>): Promise<T> {
  return tenantOverride.run(tenantId, work);
}

async function currentTenantId(): Promise<number> {
  const override = tenantOverride.getStore();
  if (override !== undefined) return override;
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session) throw new Error("Consulta a la BD sin farmacia: no hay sesión válida");
  return session.tenantId;
}

// Conexión limitada a la farmacia actual: rol sin bypass de RLS + tenant fijado,
// así las políticas "tenant_isolation" filtran cada query (migración 029).
export const pool = {
  async connect(): Promise<PoolClient> {
    const tenantId = await currentTenantId();
    const client = await tenantBasePool.connect();
    try {
      await client.query(
        "SELECT set_config('role', 'biofarm_app', false), set_config('app.tenant_id', $1, false)",
        [String(tenantId)]
      );
    } catch (error) {
      client.release(true);
      throw error;
    }
    return client;
  },

  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[]
  ): Promise<QueryResult<R>> {
    const client = await pool.connect();
    try {
      return await client.query<R>(text, values);
    } finally {
      client.release();
    }
  },
};
