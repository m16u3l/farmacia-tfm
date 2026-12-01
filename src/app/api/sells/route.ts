import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { registerSale } from "@/core/sales/application/useCases";
import { salesDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toSaleLines } from "@/infrastructure/http/apiAdapter";
import { corsHeaders } from "@/lib/cors";

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function GET(request: NextRequest) {
  try {
    const session = await getSessionFromRequest(request);
    // admin ve todas las ventas; los demás roles solo ven las que ellos registraron
    const isAdmin = session?.role === "admin";
    const client = await pool.connect();
    try {
      const result = await client.query(
        `
        SELECT
          s.*,
          u.first_name || ' ' || u.last_name as user_name,
          json_agg(
            json_build_object(
              'sell_item_id', si.sell_item_id,
              'inventory_id', si.inventory_id,
              'quantity', si.quantity,
              'unit_price', si.unit_price,
              'subtotal', si.subtotal,
              'inventory', json_build_object(
                'inventory_id', i.inventory_id,
                'product_name', p.name,
                'product_id', i.product_id
              )
            )
          ) FILTER (WHERE si.sell_item_id IS NOT NULL) as items
        FROM sells s
        LEFT JOIN users u ON s.user_id = u.id
        LEFT JOIN sell_items si ON s.sell_id = si.sell_id
        LEFT JOIN inventory i ON si.inventory_id = i.inventory_id
        LEFT JOIN products p ON i.product_id = p.product_id
        ${isAdmin ? "" : "WHERE s.user_id = $1"}
        GROUP BY s.sell_id, u.first_name, u.last_name
        ORDER BY s.sell_date DESC
      `,
        isAdmin ? [] : [session?.userId ?? null]
      );
      if (!result.rows) {
        return NextResponse.json([], { headers: corsHeaders });
      }
      return NextResponse.json(result.rows, { headers: corsHeaders });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching sells:", error);
    return NextResponse.json(
      { error: "Error al obtener las ventas" },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { payment_method, items, fefo_confirmed } = await request.json();
    const session = await getSessionFromRequest(request);
    const id = await registerSale(salesDeps, toActor(session), {
      paymentMethod: payment_method,
      lines: toSaleLines(items),
      fefoConfirmed: Boolean(fefo_confirmed),
    });
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Error al crear la venta");
  }
}
