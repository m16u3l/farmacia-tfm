import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { removeItemFromArea } from "@/core/validations/application/useCases";
import { validationDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";
import { readValidationItem } from "@/infrastructure/postgres/validationReads";

// Marca que el producto de un ítem de validación ya no está en el área/
// ubicación que se está contando:
//   outcome 'moved': se movió a otra área — el lote se reubica de inmediato
//                    (UPDATE inventory.area_id + rastro en inventory_movements
//                    con reason 'reubicacion') y el ítem queda 'moved'; no
//                    requiere ajuste posterior.
//   outcome 'gone':  ya no existe en el inventario — el ítem queda 'not_found'
//                    con actual_quantity 0; el lote se lleva a 0 recién en el
//                    paso explícito de apply-adjustments (la fila se conserva).
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  const params = await context.params;
  const itemId = Number(params.itemId);
  try {
    const data = await request.json();
    const session = await getSessionFromRequest(request);
    await removeItemFromArea(validationDeps, toActor(session), Number(params.id), itemId, {
      outcome: data.outcome,
      destinationAreaId: Number(data.destination_area_id),
      notes: data.notes || null,
      discrepancyReason: data.discrepancy_reason || null,
    });
    return NextResponse.json(await readValidationItem(itemId));
  } catch (error) {
    return errorResponse(error, "Error al marcar el ítem como fuera del área");
  }
}
