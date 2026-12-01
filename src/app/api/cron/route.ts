import type { NextRequest } from "next/server";
import { platformPool, pool, runAsTenant } from "@/config/db";
import { getConfiguracionThresholds } from "@/lib/configuracion";

// Job semanal invocado por Vercel Cron (ver "crons" en vercel.json), no por
// node-cron: node-cron necesitaba un proceso vivo entre invocaciones, algo
// que no existe en funciones serverless — nunca podía funcionar en
// producción tal como estaba antes. Vercel firma la petición con
// "Authorization: Bearer $CRON_SECRET" automáticamente cuando esa variable
// de entorno está configurada en el proyecto.
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const tenants = await platformPool.query<{ tenant_id: number }>(
    "SELECT tenant_id FROM tenants ORDER BY tenant_id"
  );
  const summary = [];
  for (const { tenant_id } of tenants.rows) {
    summary.push(await runAsTenant(tenant_id, async () => {
      const { expiry_alert_days, low_stock_threshold } = await getConfiguracionThresholds(pool);

      const [expired, expiring, lowStock] = await Promise.all([
        pool.query(
          `SELECT COUNT(*)::int AS count FROM inventory
           WHERE expiry_date IS NOT NULL AND expiry_date < CURRENT_DATE AND quantity_available > 0`
        ),
        pool.query(
          `SELECT COUNT(*)::int AS count
           FROM inventory i
           JOIN products p ON p.product_id = i.product_id
           WHERE i.expiry_date IS NOT NULL
             AND i.expiry_date >= CURRENT_DATE
             AND i.expiry_date <= CURRENT_DATE
                 + (COALESCE(i.expiry_alert_days, p.expiry_alert_days, $1) || ' days')::interval
             AND i.quantity_available > 0`,
          [expiry_alert_days]
        ),
        pool.query(
          `SELECT COUNT(*)::int AS count
           FROM inventory i
           JOIN products p ON p.product_id = i.product_id
           WHERE i.quantity_available > 0
             AND i.quantity_available <= COALESCE(p.low_stock_threshold, $1)`,
          [low_stock_threshold]
        ),
      ]);

      return {
        tenant_id,
        expired_lots: expired.rows[0].count,
        expiring_soon_lots: expiring.rows[0].count,
        low_stock_lots: lowStock.rows[0].count,
        expiry_alert_days,
        low_stock_threshold,
      };
    }));
  }

  console.log("Chequeo semanal de vencimientos/stock:", summary);

  return Response.json({ success: true, tenants: summary });
}
