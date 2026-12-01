import type { PoolClient } from "pg";
import { pool } from "@/config/db";

// Commit si `work` termina, rollback si lanza. La conexión ya viene limitada
// a la farmacia de la sesión (ver src/config/db.ts).
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
