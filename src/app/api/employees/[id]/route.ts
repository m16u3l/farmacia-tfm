import { NextResponse } from "next/server";
import { pool } from "@/config/db";
import { deleteEmployee, updateEmployee } from "@/core/staff/application/useCases";
import { staffDeps } from "@/infrastructure/container";
import { errorResponse, toEmployeeData } from "@/infrastructure/http/apiAdapter";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const client = await pool.connect();
    try {
      const result = await client.query(
        "SELECT * FROM employees WHERE employee_id = $1",
        [params.id]
      );
      
      if (result.rows.length === 0) {
        return NextResponse.json(
          { error: "Empleado no encontrado" },
          { status: 404 }
        );
      }

      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching employee:", error);
    return NextResponse.json(
      { error: "Error al obtener el empleado" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    await updateEmployee(staffDeps, Number(params.id), toEmployeeData(await request.json()));
    const { rows } = await pool.query("SELECT * FROM employees WHERE employee_id = $1", [params.id]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al actualizar el empleado");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    await deleteEmployee(staffDeps, Number(params.id));
    return NextResponse.json({ message: "Empleado eliminado correctamente" });
  } catch (error) {
    return errorResponse(error, "Error al eliminar el empleado");
  }
}
