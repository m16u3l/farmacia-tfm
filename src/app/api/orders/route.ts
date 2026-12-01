import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { createOrder } from "@/core/purchasing/application/useCases";
import { purchasingDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";
import { corsHeaders } from "@/lib/cors";

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

// GET - Obtener todas las solicitudes de reposición
export async function GET() {
  const client = await pool.connect();
  try {
    const result = await client.query(`
      SELECT
        o.order_id,
        o.order_date,
        o.status,
        o.note,
        COALESCE(
          json_agg(json_build_object('product_id', p.product_id, 'name', p.name))
            FILTER (WHERE p.product_id IS NOT NULL),
          '[]'
        ) AS products
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.order_id
      LEFT JOIN products p ON p.product_id = oi.product_id
      GROUP BY o.order_id
      ORDER BY o.order_date DESC
    `);
    return NextResponse.json(result.rows, { headers: corsHeaders });
  } catch (error) {
    console.error("Error al obtener órdenes:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al obtener órdenes" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}

// POST - Crear nueva solicitud de reposición (productos faltantes + nota)
export async function POST(request: NextRequest) {
  try {
    const { product_ids, note } = await request.json();
    const session = await getSessionFromRequest(request);
    const orderId = await createOrder(purchasingDeps, toActor(session), {
      productIds: product_ids,
      note: note ?? null,
    });
    const { rows } = await pool.query("SELECT * FROM orders WHERE order_id = $1", [orderId]);
    return NextResponse.json(rows[0], { status: 201 });
  } catch (error) {
    return errorResponse(error, "Error al crear orden");
  }
}
