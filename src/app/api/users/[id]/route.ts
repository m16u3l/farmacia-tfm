import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { deleteUser, updateUser } from "@/core/staff/application/useCases";
import { staffDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toUserCommand } from "@/infrastructure/http/apiAdapter";

const SAFE_COLUMNS =
  "id, first_name, last_name, email, role, is_active, employee_id, created_at";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const client = await pool.connect();
    try {
      const result = await client.query(
        `SELECT ${SAFE_COLUMNS} FROM users WHERE id = $1`,
        [id]
      );
      if (result.rows.length === 0) {
        return NextResponse.json(
          { message: "Usuario no encontrado" },
          { status: 404 }
        );
      }
      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    const session = await getSessionFromRequest(request);
    await updateUser(staffDeps, toActor(session), Number(id), toUserCommand(body));
    const { rows } = await pool.query(`SELECT ${SAFE_COLUMNS} FROM users WHERE id = $1`, [id]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar el usuario");
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const session = await getSessionFromRequest(request);
    await deleteUser(staffDeps, toActor(session), Number(id));
    return NextResponse.json({ message: "Usuario eliminado" });
  } catch (error) {
    return errorResponse(error, "Error al eliminar el usuario");
  }
}
