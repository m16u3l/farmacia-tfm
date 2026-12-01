import { pool } from "@/config/db";
import type { Settings } from "@/core/settings/domain/settings";

// Una sola fila de configuración por farmacia (RLS la limita a la de la sesión).
export async function saveSettings(settings: Settings): Promise<number | null> {
  const { rows } = await pool.query(
    `UPDATE configuracion
     SET low_stock_threshold = $1, expiry_alert_days = $2, validation_due_day = $3, updated_at = NOW()
     WHERE id = (SELECT id FROM configuracion ORDER BY id LIMIT 1)
     RETURNING id`,
    [settings.lowStockThreshold, settings.expiryAlertDays, settings.validationDueDay]
  );
  return rows[0]?.id ?? null;
}
