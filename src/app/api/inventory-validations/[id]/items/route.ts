import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { corsHeaders } from "@/lib/cors";
import { addItem } from "@/core/validations/application/useCases";
import { validationDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";
import { readValidationItem } from "@/infrastructure/postgres/validationReads";

// Agrega un ítem a una validación de área en progreso, para productos
// encontrados físicamente que no estaban en el snapshot inicial:
//   mode 'link':   un lote ya registrado (en otra área o creado después de
//                  iniciar la sesión). Si está en otra área se reubica al área
//                  validada (con su movimiento en inventory_movements) y entra
//                  como ítem 'pending' para contarse normalmente.
//   mode 'create': un lote que no existe en el sistema. Se crea en el área
//                  validada con la cantidad contada y entra como ítem 'added'
//                  (expected 0 / actual contado) — no requiere ajuste posterior
//                  porque el lote ya nace con la cantidad real.
export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const data = await request.json();
    const session = await getSessionFromRequest(request);
    const itemId = await addItem(validationDeps, toActor(session), Number(params.id), {
      mode: data.mode,
      inventoryId: data.inventory_id ?? null,
      productId: data.product_id ?? null,
      batchNumber: data.batch_number || null,
      expiryDate: data.expiry_date || null,
      quantity: data.quantity_available,
      purchasePrice: data.purchase_price ?? 0,
      salePrice: data.sale_price ?? 0,
      notes: data.notes || null,
    });
    return NextResponse.json(await readValidationItem(itemId), { headers: corsHeaders });
  } catch (error) {
    return errorResponse(error, "Error al agregar el ítem a la validación", corsHeaders);
  }
}
