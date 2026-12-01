import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { saveLayout } from "@/core/areas/application/useCases";
import { areasDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const session = await getSessionFromRequest(request);
    const updated = await saveLayout(areasDeps, toActor(session), body);
    const areas = await pool.query(
      `SELECT a.*, p.name as parent_name
       FROM inventory_areas a
       LEFT JOIN inventory_areas p ON a.parent_area_id = p.area_id
       ORDER BY a.parent_area_id NULLS FIRST, a.map_y, a.map_x, a.name`
    );
    return NextResponse.json({ updated, areas: areas.rows });
  } catch (error) {
    return errorResponse(error, "Error al guardar el mapa de áreas");
  }
}
