import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { createUser } from "@/core/staff/application/useCases";
import { staffDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toUserCommand } from "@/infrastructure/http/apiAdapter";

const SAFE_COLUMNS =
  "id, first_name, last_name, email, role, is_active, employee_id, created_at";

export async function GET() {
  try {
    const client = await pool.connect();
    try {
      const result = await client.query(
        `SELECT ${SAFE_COLUMNS} FROM users ORDER BY id DESC`
      );
      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Database error:", error);
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const session = await getSessionFromRequest(request);
    const userId = await createUser(staffDeps, toActor(session), toUserCommand(body));
    const { rows } = await pool.query(`SELECT ${SAFE_COLUMNS} FROM users WHERE id = $1`, [userId]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al crear el usuario");
  }
}
