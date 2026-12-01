import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { applyAdjustments } from "@/core/validations/application/useCases";
import { validationDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";
import { readValidation } from "@/infrastructure/postgres/validationReads";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  const validationId = Number(params.id);
  try {
    const session = await getSessionFromRequest(request);
    const { applied, skipped } = await applyAdjustments(validationDeps, toActor(session), validationId);
    return NextResponse.json({ validation: await readValidation(validationId), applied, skipped });
  } catch (error) {
    return errorResponse(error, "Error al aplicar los ajustes de inventario");
  }
}
