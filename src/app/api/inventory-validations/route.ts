import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { corsHeaders } from "@/lib/cors";
import { startValidation } from "@/core/validations/application/useCases";
import { validationDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";
import { readValidation, readValidationItems } from "@/infrastructure/postgres/validationReads";

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const client = await pool.connect();
    try {
      const result = await client.query(
        `SELECT
          v.*,
          a.name as area_name
        FROM inventory_validations v
        LEFT JOIN inventory_areas a ON v.area_id = a.area_id
        ${status ? "WHERE v.status = $1" : ""}
        ORDER BY v.started_at DESC`,
        status ? [status] : []
      );
      return NextResponse.json(result.rows, { headers: corsHeaders });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching inventory validations:", error);
    return NextResponse.json(
      { error: "Error al obtener las validaciones de inventario" },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { type, area_id, notes } = await request.json();
    const session = await getSessionFromRequest(request);
    const validationId = await startValidation(validationDeps, toActor(session), {
      type: type ?? null,
      areaId: area_id ?? null,
      notes: notes || null,
    });
    const validation = await readValidation(validationId);
    const items = await readValidationItems(validationId);
    return NextResponse.json({ ...validation, items }, { headers: corsHeaders });
  } catch (error) {
    return errorResponse(error, "Error al crear la validación de inventario", corsHeaders);
  }
}
