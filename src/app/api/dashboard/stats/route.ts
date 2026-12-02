import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { getConfiguracionThresholds } from "@/lib/configuracion";

// Estadísticas del panel agregadas en SQL: antes el dashboard descargaba
// products/inventory/sells/orders completos solo para contarlos en el
// navegador, y el "bajo stock" usaba un 10 hardcodeado en vez del umbral de
// configuración (global o por producto).
//
// Mismas condiciones de alerta que el cron (src/app/api/cron/route.ts):
// vencimiento con cascada lote → producto → global; bajo stock producto → global.
const EXPIRED = `i.expiry_date IS NOT NULL AND i.expiry_date < CURRENT_DATE`;
const EXPIRING = `i.expiry_date IS NOT NULL
  AND i.expiry_date >= CURRENT_DATE
  AND i.expiry_date <= CURRENT_DATE + (COALESCE(i.expiry_alert_days, p.expiry_alert_days, $1) || ' days')::interval`;
const LOW_STOCK = `i.quantity_available <= COALESCE(p.low_stock_threshold, $2)`;

export async function GET(request: NextRequest) {
  try {
    const session = await getSessionFromRequest(request);
    // Igual que GET /api/sells: los roles no-admin solo cuentan sus propias ventas.
    const isAdmin = session?.role === "admin";
    const sellsFilter = isAdmin ? "" : "AND s.user_id = $1";
    const sellsParams = isAdmin ? [] : [session?.userId ?? null];
    const { low_stock_threshold, expiry_alert_days } = await getConfiguracionThresholds(pool);
    const alertParams = [expiry_alert_days, low_stock_threshold];

    const [products, alertCounts, attention, salesToday, week, recentSales, pendingOrders] =
      await Promise.all([
        pool.query(`SELECT COUNT(*)::int AS count FROM products WHERE status = TRUE`),
        pool.query(
          `SELECT
             COUNT(*) FILTER (WHERE ${EXPIRED})::int AS expired,
             COUNT(*) FILTER (WHERE ${EXPIRING})::int AS expiring,
             COUNT(*) FILTER (WHERE ${LOW_STOCK})::int AS low_stock
           FROM inventory i
           JOIN products p ON p.product_id = i.product_id
           WHERE i.quantity_available > 0`,
          alertParams
        ),
        // Lo más urgente primero: vencidos, luego por vencer, luego bajo stock.
        pool.query(
          `WITH RECURSIVE area_path AS (
             SELECT area_id, name::text AS full_path FROM inventory_areas WHERE parent_area_id IS NULL
             UNION ALL
             SELECT a.area_id, ap.full_path || ' › ' || a.name
             FROM inventory_areas a JOIN area_path ap ON a.parent_area_id = ap.area_id
           )
           SELECT * FROM (
             SELECT
               i.inventory_id,
               p.name AS product_name,
               i.batch_number,
               TO_CHAR(i.expiry_date, 'YYYY-MM-DD') AS expiry_date,
               i.quantity_available,
               ap.full_path AS area_name,
               CASE WHEN ${EXPIRED} THEN 'expired'
                    WHEN ${EXPIRING} THEN 'expiring'
                    ELSE 'low_stock' END AS kind
             FROM inventory i
             JOIN products p ON p.product_id = i.product_id
             LEFT JOIN area_path ap ON ap.area_id = i.area_id
             WHERE i.quantity_available > 0
               AND ((${EXPIRED}) OR (${EXPIRING}) OR ${LOW_STOCK})
           ) t
           ORDER BY CASE kind WHEN 'expired' THEN 0 WHEN 'expiring' THEN 1 ELSE 2 END,
                    expiry_date NULLS LAST, quantity_available
           LIMIT 5`,
          alertParams
        ),
        pool.query(
          `SELECT s.payment_method, COUNT(*)::int AS count, COALESCE(SUM(s.total_amount), 0)::float AS total
           FROM sells s
           WHERE s.sell_date::date = CURRENT_DATE ${sellsFilter}
           GROUP BY s.payment_method`,
          sellsParams
        ),
        pool.query(
          `SELECT TO_CHAR(d, 'YYYY-MM-DD') AS day, COALESCE(SUM(s.total_amount), 0)::float AS total
           FROM generate_series(CURRENT_DATE - 6, CURRENT_DATE, interval '1 day') d
           LEFT JOIN sells s ON s.sell_date::date = d::date ${sellsFilter}
           GROUP BY d
           ORDER BY d`,
          sellsParams
        ),
        pool.query(
          `SELECT
             s.sell_id,
             s.sell_date,
             s.total_amount::float AS total_amount,
             s.payment_method,
             STRING_AGG(
               p.name || CASE WHEN si.quantity > 1 THEN ' ×' || si.quantity ELSE '' END,
               ', ' ORDER BY si.sell_item_id
             ) AS items
           FROM sells s
           JOIN sell_items si ON si.sell_id = s.sell_id
           JOIN inventory i ON i.inventory_id = si.inventory_id
           JOIN products p ON p.product_id = i.product_id
           WHERE TRUE ${sellsFilter}
           GROUP BY s.sell_id
           ORDER BY s.sell_date DESC
           LIMIT 5`,
          sellsParams
        ),
        pool.query(`SELECT COUNT(*)::int AS count FROM orders WHERE status = 'pendiente'`),
      ]);

    const byMethod = Object.fromEntries(
      salesToday.rows.map((row) => [row.payment_method, { count: row.count, total: row.total }])
    );
    const counts = alertCounts.rows[0];

    return NextResponse.json({
      products: products.rows[0].count,
      low_stock_lots: counts.low_stock,
      expired_lots: counts.expired,
      expiring_lots: counts.expiring,
      sells_today: salesToday.rows.reduce((sum, row) => sum + row.count, 0),
      sales_today_total: salesToday.rows.reduce((sum, row) => sum + row.total, 0),
      sales_today_by_method: {
        efectivo: byMethod.efectivo?.total ?? 0,
        qr_transferencia: byMethod.qr_transferencia?.total ?? 0,
      },
      sales_last_7_days: week.rows,
      recent_sales: recentSales.rows,
      attention: attention.rows,
      pending_orders: pendingOrders.rows[0].count,
    });
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    return NextResponse.json(
      { error: "Error al obtener las estadísticas del panel" },
      { status: 500 }
    );
  }
}
