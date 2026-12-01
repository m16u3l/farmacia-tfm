import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { cancelSale, updateSale } from "@/core/sales/application/useCases";
import { salesDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toSaleLines } from "@/infrastructure/http/apiAdapter";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  try {
    const sellsResult = await pool.query(`SELECT * FROM sells WHERE sell_id = $1`, [
      params.id,
    ]);

    const sells = sellsResult.rows;

    if (!sells || sells.length === 0) {
      return NextResponse.json({ error: "Venta no encontrada" }, { status: 404 });
    }

    // Obtener los items de la venta
    const itemsResult = await pool.query(`SELECT * FROM sell_items WHERE sell_id = $1`, [
      params.id,
    ]);

    const items = itemsResult.rows;

    return NextResponse.json({ ...sells[0], items });
  } catch (error) {
    console.error("Error fetching sell:", error);
    return NextResponse.json({ error: "Error al obtener la venta" }, { status: 500 });
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  try {
    const { payment_method, items } = await request.json();
    const session = await getSessionFromRequest(request as NextRequest);
    await updateSale(salesDeps, toActor(session), Number(params.id), {
      paymentMethod: payment_method,
      lines: toSaleLines(items),
    });
    return NextResponse.json({ id: params.id });
  } catch (error) {
    return errorResponse(error, "Error al actualizar la venta");
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  try {
    const session = await getSessionFromRequest(request as NextRequest);
    await cancelSale(salesDeps, toActor(session), Number(params.id));
    return NextResponse.json({});
  } catch (error) {
    return errorResponse(error, "Error al eliminar la venta");
  }
}
