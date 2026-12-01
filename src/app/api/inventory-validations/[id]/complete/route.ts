import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { finishValidation } from "@/core/validations/application/useCases";
import { validationDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";
import { readValidation } from "@/infrastructure/postgres/validationReads";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getSessionFromRequest(request);
    await finishValidation(validationDeps, toActor(session), Number(params.id), "completed");
    return NextResponse.json(await readValidation(Number(params.id)));
  } catch (error) {
    return errorResponse(error, "Error al finalizar la validación de inventario");
  }
}
