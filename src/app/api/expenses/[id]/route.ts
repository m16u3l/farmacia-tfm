import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { deleteExpense, updateExpense } from "@/core/purchasing/application/useCases";
import { purchasingDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";

// PUT - Actualizar un gasto
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const { category, amount, expense_date, description } = await request.json();
    const session = await getSessionFromRequest(request as NextRequest);
    await updateExpense(purchasingDeps, toActor(session), Number(params.id), {
      category: category ?? null,
      amount,
      expenseDate: expense_date || null,
      description: description ?? null,
    });
    const { rows } = await pool.query("SELECT * FROM expenses WHERE expense_id = $1", [params.id]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar gasto");
  }
}

// DELETE - Eliminar un gasto
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getSessionFromRequest(request as NextRequest);
    await deleteExpense(purchasingDeps, toActor(session), Number(params.id));
    return NextResponse.json({ message: "Gasto eliminado correctamente" });
  } catch (error) {
    return errorResponse(error, "Error al eliminar gasto");
  }
}
