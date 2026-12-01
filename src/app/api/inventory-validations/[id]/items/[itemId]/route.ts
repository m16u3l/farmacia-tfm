import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { verifyItem } from "@/core/validations/application/useCases";
import { validationDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  const params = await context.params;
  try {
    const { actual_quantity, actual_expiry_date, notes, discrepancy_reason } = await request.json();
    const session = await getSessionFromRequest(request);
    await verifyItem(validationDeps, toActor(session), Number(params.id), Number(params.itemId), {
      actualQuantity: actual_quantity,
      actualExpiryDate: actual_expiry_date ?? null,
      notes: notes || null,
      discrepancyReason: discrepancy_reason || null,
    });
    const { rows } = await pool.query(
      "SELECT * FROM inventory_validation_items WHERE validation_item_id = $1",
      [params.itemId]
    );
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar el ítem de validación");
  }
}
