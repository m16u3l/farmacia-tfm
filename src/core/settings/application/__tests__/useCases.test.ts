import { DomainError } from "../../../shared/domainError";
import { updateSettings, type SettingsDeps } from "../useCases";

const actor = { userId: 1, role: "admin" };
const valid = { lowStockThreshold: 10, expiryAlertDays: 40, validationDueDay: 10 };

function deps(saved: number | null = 7): SettingsDeps {
  return { saveSettings: jest.fn().mockResolvedValue(saved), audit: jest.fn().mockResolvedValue(undefined) };
}

async function domainError(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    return error as DomainError;
  }
  throw new Error("se esperaba un DomainError");
}

describe("updateSettings", () => {
  it("guarda y audita", async () => {
    const d = deps();
    expect(await updateSettings(d, actor, valid)).toBe(7);
    expect(d.audit).toHaveBeenCalledWith(1, "update", "configuracion", 7, {
      low_stock_threshold: 10,
      expiry_alert_days: 40,
      validation_due_day: 10,
    });
  });

  it("valida umbrales y día límite (1–28), y que exista la fila", async () => {
    for (const bad of [{ lowStockThreshold: -1 }, { expiryAlertDays: 1.5 }]) {
      expect((await domainError(updateSettings(deps(), actor, { ...valid, ...bad }))).kind).toBe("invalid");
    }
    for (const validationDueDay of [0, 29]) {
      expect((await domainError(updateSettings(deps(), actor, { ...valid, validationDueDay }))).message).toMatch(
        /entre 1 y 28/
      );
    }
    expect((await domainError(updateSettings(deps(null), actor, valid))).kind).toBe("not_found");
  });
});
