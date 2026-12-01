import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { deleteArea, updateArea } from "@/core/areas/application/useCases";
import { deletedAreaMessage } from "@/core/areas/domain/area";
import { areasDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toAreaCommand } from "@/infrastructure/http/apiAdapter";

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
          a.*,
          p.name as parent_name
        FROM inventory_areas a
        LEFT JOIN inventory_areas p ON a.parent_area_id = p.area_id
        WHERE a.area_id = $1`,
        [params.id]
      );

      if (result.rows.length === 0) {
        return NextResponse.json(
          { error: "Área de inventario no encontrada" },
          { status: 404 }
        );
      }

      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching inventory area:", error);
    return NextResponse.json(
      { error: "Error al obtener el área de inventario" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  const areaId = Number(params.id);
  try {
    const data = await request.json();
    const session = await getSessionFromRequest(request);
    await updateArea(areasDeps, toActor(session), areaId, toAreaCommand(data));
    const { rows } = await pool.query("SELECT * FROM inventory_areas WHERE area_id = $1", [areaId]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar el área de inventario");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getSessionFromRequest(request);
    const relocated = await deleteArea(areasDeps, toActor(session), Number(params.id));
    return NextResponse.json({ message: deletedAreaMessage(relocated) });
  } catch (error) {
    return errorResponse(error, "Error al eliminar el área de inventario");
  }
}
