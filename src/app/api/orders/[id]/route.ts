import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { deleteOrder, updateOrder } from "@/core/purchasing/application/useCases";
import { purchasingDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";

// GET - Obtener una solicitud específica
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const id = params.id;

    const result = await pool.query(
      `SELECT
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
       WHERE o.order_id = $1
       GROUP BY o.order_id`,
      [id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "Orden no encontrada" },
        { status: 404 }
      );
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error("Error al obtener orden:", error);
    return NextResponse.json(
      { error: "Error al obtener orden" },
      { status: 500 }
    );
  }
}

// PUT - Actualizar solicitud (nota, estado y/o productos)
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const { status, note, product_ids } = await request.json();
    const session = await getSessionFromRequest(request as NextRequest);
    await updateOrder(purchasingDeps, toActor(session), Number(params.id), {
      status: status ?? null,
      note: note ?? null,
      productIds: product_ids,
    });
    const { rows } = await pool.query("SELECT * FROM orders WHERE order_id = $1", [params.id]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar orden");
  }
}

// DELETE - Eliminar solicitud
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getSessionFromRequest(request as NextRequest);
    await deleteOrder(purchasingDeps, toActor(session), Number(params.id));
    return NextResponse.json({ message: "Orden eliminada correctamente" });
  } catch (error) {
    return errorResponse(error, "Error al eliminar orden");
  }
}
