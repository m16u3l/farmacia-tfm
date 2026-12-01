import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { deleteSupplier, updateSupplier } from "@/core/purchasing/application/useCases";
import { purchasingDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toSupplierData } from "@/infrastructure/http/apiAdapter";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const id = parseInt(params.id);
    const client = await pool.connect();
    try {
      const result = await client.query(
        'SELECT * FROM suppliers WHERE supplier_id = $1',
        [id]
      );
      
      if (result.rows.length === 0) {
        return NextResponse.json(
          { error: "Proveedor no encontrado" },
          { status: 404 }
        );
      }
      
      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching supplier:", error);
    return NextResponse.json(
      { error: "Error al obtener el proveedor" },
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
    const body = await request.json();
    const session = await getSessionFromRequest(request);
    await updateSupplier(purchasingDeps, toActor(session), Number(params.id), toSupplierData(body));
    const { rows } = await pool.query("SELECT * FROM suppliers WHERE supplier_id = $1", [params.id]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar el proveedor");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getSessionFromRequest(request);
    await deleteSupplier(purchasingDeps, toActor(session), Number(params.id));
    return NextResponse.json({ message: "Proveedor eliminado correctamente" });
  } catch (error) {
    return errorResponse(error, "Error al eliminar el proveedor");
  }
}
