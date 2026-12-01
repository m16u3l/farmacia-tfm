import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { createExpense } from "@/core/purchasing/application/useCases";
import { purchasingDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";

// El acceso a /api/expenses ya queda restringido a admin por el middleware
// (roleCanAccessApi): /expenses no está en las secciones de los demás roles.

// GET - Obtener todos los gastos
export async function GET() {
  const client = await pool.connect();
  try {
    const result = await client.query(`
      SELECT
        e.*,
        string_agg(p.name, ', ') AS order_products
      FROM expenses e
      LEFT JOIN order_items oi ON oi.order_id = e.order_id
      LEFT JOIN products p ON p.product_id = oi.product_id
      GROUP BY e.expense_id
      ORDER BY e.expense_date DESC, e.expense_id DESC
    `);
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error("Error al obtener gastos:", error);
    return NextResponse.json(
      { error: "Error al obtener gastos" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}

// POST - Registrar un gasto
export async function POST(request: NextRequest) {
  try {
    const { category, amount, expense_date, description, order_id } = await request.json();
    const session = await getSessionFromRequest(request);
    const expenseId = await createExpense(purchasingDeps, toActor(session), {
      category: category ?? null,
      amount,
      expenseDate: expense_date || null,
      description: description || null,
      orderId: order_id ?? null,
    });
    const { rows } = await pool.query("SELECT * FROM expenses WHERE expense_id = $1", [expenseId]);
    return NextResponse.json(rows[0], { status: 201 });
  } catch (error) {
    return errorResponse(error, "Error al registrar gasto");
  }
}
