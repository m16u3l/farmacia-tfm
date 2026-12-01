import { DomainError } from "../../shared/domainError";
import type { Actor, AuditLog } from "../../shared/ports";
import { assertValidSettings, type Settings } from "../domain/settings";

export interface SettingsDeps {
  // Guarda la configuración de la farmacia; devuelve su id, o null si no hay fila.
  saveSettings: (settings: Settings) => Promise<number | null>;
  audit: AuditLog;
}

export async function updateSettings(deps: SettingsDeps, actor: Actor, settings: Settings): Promise<number> {
  assertValidSettings(settings);
  const id = await deps.saveSettings(settings);
  if (id === null) throw new DomainError("not_found", "No hay configuración registrada");
  await deps.audit(actor.userId, "update", "configuracion", id, {
    low_stock_threshold: settings.lowStockThreshold,
    expiry_alert_days: settings.expiryAlertDays,
    validation_due_day: settings.validationDueDay,
  });
  return id;
}
