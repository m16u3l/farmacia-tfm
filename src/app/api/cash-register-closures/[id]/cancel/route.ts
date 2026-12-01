import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { cancelCashClosure } from "@/core/sales/application/cashClosure";
import { salesDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getSessionFromRequest(request);
    await cancelCashClosure(salesDeps, toActor(session), Number(params.id));
    const { rows } = await pool.query(
      `SELECT * FROM cash_register_closures WHERE closure_id = $1`,
      [params.id]
    );
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al anular el cierre de caja");
  }
}
