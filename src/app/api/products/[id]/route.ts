import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import {
  deleteProduct,
  updateProduct,
  updateProductThresholds,
} from "@/core/catalog/application/useCases";
import { catalogDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toProductData } from "@/infrastructure/http/apiAdapter";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const client = await pool.connect();
    try {
      const result = await client.query("SELECT * FROM products WHERE product_id = $1", [params.id]);
      if (result.rows.length === 0) {
        return NextResponse.json({ message: "Producto no encontrado" }, { status: 404 });
      }
      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const body = await request.json();
    const session = await getSessionFromRequest(request);
    await updateProduct(catalogDeps, toActor(session), Number(params.id), toProductData(body));
    const { rows } = await pool.query("SELECT * FROM products WHERE product_id = $1", [params.id]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar el producto");
  }
}

// Edición rápida de los umbrales de alerta desde /inventory: el PUT reemplaza
// todas las columnas del producto, así que mandarle solo estos dos campos
// borraría el resto.
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const { low_stock_threshold, expiry_alert_days } = await request.json();
    const session = await getSessionFromRequest(request);
    await updateProductThresholds(catalogDeps, toActor(session), Number(params.id), {
      lowStockThreshold: low_stock_threshold,
      expiryAlertDays: expiry_alert_days,
    });
    const { rows } = await pool.query(
      `SELECT product_id, name, low_stock_threshold, expiry_alert_days
       FROM products WHERE product_id = $1`,
      [params.id]
    );
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar las alertas del producto");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getSessionFromRequest(request);
    await deleteProduct(catalogDeps, toActor(session), Number(params.id));
    return NextResponse.json({ message: "Producto eliminado" });
  } catch (error) {
    return errorResponse(error, "Error al eliminar el producto");
  }
}
