import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { updateSettings } from "@/core/settings/application/useCases";
import { settingsDeps } from "@/infrastructure/container";
import { errorResponse, toActor } from "@/infrastructure/http/apiAdapter";

export async function GET() {
  try {
    const result = await pool.query(
      "SELECT * FROM configuracion ORDER BY id LIMIT 1"
    );
    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "No hay configuración registrada" },
        { status: 404 }
      );
    }
    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error("Error al obtener la configuración:", error);
    return NextResponse.json(
      { error: "Error al obtener la configuración" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { low_stock_threshold, expiry_alert_days, validation_due_day } = await request.json();
    const session = await getSessionFromRequest(request);
    const id = await updateSettings(settingsDeps, toActor(session), {
      lowStockThreshold: low_stock_threshold,
      expiryAlertDays: expiry_alert_days,
      validationDueDay: validation_due_day,
    });
    const { rows } = await pool.query("SELECT * FROM configuracion WHERE id = $1", [id]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al guardar la configuración");
  }
}
