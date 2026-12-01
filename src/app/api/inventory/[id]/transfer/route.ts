import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { transferLot } from "@/core/inventory/application/useCases";
import { inventoryDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const { destination_area_id, quantity, reason, notes } = await request.json();
    const session = await getSessionFromRequest(request);
    const movementId = await transferLot(inventoryDeps, toActor(session), Number(params.id), {
      destinationAreaId: destination_area_id,
      quantity,
      reason: reason ?? null,
      notes: notes || null,
    });
    const { rows } = await pool.query(
      "SELECT * FROM inventory_movements WHERE movement_id = $1",
      [movementId]
    );
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al transferir el elemento del inventario");
  }
}
