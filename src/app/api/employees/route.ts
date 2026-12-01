import { NextResponse } from "next/server";
import { pool } from "@/config/db";
import { createEmployee } from "@/core/staff/application/useCases";
import { staffDeps } from "@/infrastructure/container";
import { errorResponse, toEmployeeData } from "@/infrastructure/http/apiAdapter";

export async function GET() {
  try {
    const client = await pool.connect();
    try {
      const result = await client.query(`
        SELECT * FROM employees 
        ORDER BY employee_id DESC
      `);
      if (!result.rows) {
        return NextResponse.json([]);
      }
      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching employees:", error);
    return NextResponse.json(
      { error: "Error al obtener los empleados" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const employeeId = await createEmployee(staffDeps, toEmployeeData(await request.json()));
    const { rows } = await pool.query("SELECT * FROM employees WHERE employee_id = $1", [employeeId]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al crear el empleado");
  }
}
