import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { closeCashRegister } from "@/core/sales/application/cashClosure";
import { salesDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";

export async function GET(request: NextRequest) {
  try {
    const session = await getSessionFromRequest(request);
    const isAdmin = session?.role === "admin";
    const { searchParams } = new URL(request.url);
    const requestedUserId = searchParams.get("user_id");

    // admin puede ver todos los cierres (opcionalmente filtrando por usuario);
    // los demás roles solo ven los propios
    const userId = isAdmin ? requestedUserId : String(session?.userId ?? "");

    const client = await pool.connect();
    try {
      const result = await client.query(
        `SELECT
          c.*,
          u.first_name || ' ' || u.last_name as user_name
        FROM cash_register_closures c
        LEFT JOIN users u ON c.user_id = u.id
        ${userId ? "WHERE c.user_id = $1" : ""}
        ORDER BY c.closed_at DESC`,
        userId ? [userId] : []
      );
      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching cash register closures:", error);
    return NextResponse.json(
      { error: "Error al obtener los cierres de caja" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const session = await getSessionFromRequest(request);
    const closureId = await closeCashRegister(salesDeps, toActor(session), {
      countedCash: Number(data.counted_cash),
      notes: data.notes || null,
    });
    const { rows } = await pool.query(
      `SELECT * FROM cash_register_closures WHERE closure_id = $1`,
      [closureId]
    );
    return NextResponse.json(rows[0], { status: 201 });
  } catch (error) {
    return errorResponse(error, "Error al crear el cierre de caja");
  }
}
