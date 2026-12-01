import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { deleteLot, updateLot } from "@/core/inventory/application/useCases";
import { inventoryDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toLotData } from "@/infrastructure/http/apiAdapter";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const client = await pool.connect();
    try {
      const result = await client.query(
        `SELECT
          i.*,
          p.name as product_name,
          p.description as product_description,
          p.category as product_category,
          a.name as area_name
        FROM inventory i
        LEFT JOIN products p ON i.product_id = p.product_id
        LEFT JOIN inventory_areas a ON i.area_id = a.area_id
        WHERE i.inventory_id = $1`,
        [params.id]
      );
      
      if (result.rows.length === 0) {
        return NextResponse.json(
          { error: "Elemento del inventario no encontrado" },
          { status: 404 }
        );
      }

      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching inventory item:", error);
    return NextResponse.json(
      { error: "Error al obtener el elemento del inventario" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const data = await request.json();
    const session = await getSessionFromRequest(request);
    await updateLot(inventoryDeps, toActor(session), Number(params.id), toLotData(data));
    const { rows } = await pool.query("SELECT * FROM inventory WHERE inventory_id = $1", [
      params.id,
    ]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar el elemento del inventario");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getSessionFromRequest(request);
    await deleteLot(inventoryDeps, toActor(session), Number(params.id));
    return NextResponse.json({ message: "Elemento del inventario eliminado correctamente" });
  } catch (error) {
    return errorResponse(error, "Error al eliminar el elemento del inventario");
  }
}
