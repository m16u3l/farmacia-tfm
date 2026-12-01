import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { createArea } from "@/core/areas/application/useCases";
import { areasDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toAreaCommand } from "@/infrastructure/http/apiAdapter";

export async function GET() {
  try {
    const client = await pool.connect();
    try {
      const result = await client.query(`
        SELECT
          a.*,
          p.name as parent_name
        FROM inventory_areas a
        LEFT JOIN inventory_areas p ON a.parent_area_id = p.area_id
        ORDER BY a.parent_area_id NULLS FIRST, a.map_y, a.map_x, a.name
      `);
      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching inventory areas:", error);
    return NextResponse.json(
      { error: "Error al obtener las áreas de inventario" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const session = await getSessionFromRequest(request);
    const areaId = await createArea(areasDeps, toActor(session), toAreaCommand(data));
    const { rows } = await pool.query("SELECT * FROM inventory_areas WHERE area_id = $1", [areaId]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al crear el área de inventario");
  }
}
