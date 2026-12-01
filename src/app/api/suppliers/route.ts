import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { createSupplier } from "@/core/purchasing/application/useCases";
import { purchasingDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toSupplierData } from "@/infrastructure/http/apiAdapter";

export async function GET() {
  const client = await pool.connect();
  try {
    const result = await client.query(`
      SELECT * FROM suppliers 
      ORDER BY supplier_id DESC
    `);
    if (!result.rows) {
      return NextResponse.json([], { status: 200 });
    }
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error("Error fetching suppliers:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al obtener los proveedores" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const session = await getSessionFromRequest(request);
    const supplierId = await createSupplier(purchasingDeps, toActor(session), toSupplierData(body));
    const { rows } = await pool.query("SELECT * FROM suppliers WHERE supplier_id = $1", [supplierId]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al crear el proveedor");
  }
}
