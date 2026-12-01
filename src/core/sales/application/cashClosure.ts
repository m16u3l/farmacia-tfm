import { DomainError } from "../../shared/domainError";
import type { Actor } from "../../shared/ports";
import {
  assertCanCancelClosure,
  assertValidCountedCash,
  summarizeClosure,
} from "../domain/cashClosure";
import type { SalesDeps } from "./useCases";

export async function closeCashRegister(
  deps: SalesDeps,
  actor: Actor,
  cmd: { countedCash: number; notes: string | null }
): Promise<number> {
  assertValidCountedCash(cmd.countedCash);

  const { closureId, summary } = await deps.uow.run(async (tx) => {
    // Bloquea las ventas pendientes: dos cierres concurrentes no toman las mismas.
    const pending = await tx.lockPendingSales(actor.userId);
    const summary = summarizeClosure(pending, cmd.countedCash);
    const closureId = await tx.insertClosure(actor.userId, summary, cmd.notes);
    await tx.assignSalesToClosure(closureId, summary.saleIds);
    return { closureId, summary };
  });

  await deps.audit(actor.userId, "create", "cash_register_closure", closureId, {
    sell_count: summary.sellCount,
    total_amount: summary.totalAmount,
    cash_difference: summary.cashDifference,
  });
  return closureId;
}

// Anular un cierre libera sus ventas: vuelven a poder editarse y a entrar en
// un próximo cierre.
export async function cancelCashClosure(
  deps: SalesDeps,
  actor: Actor,
  closureId: number
): Promise<void> {
  assertCanCancelClosure(actor.role);

  await deps.uow.run(async (tx) => {
    if (!(await tx.cancelClosure(closureId, actor.userId))) {
      throw new DomainError("conflict", "El cierre no existe o ya fue anulado");
    }
    await tx.releaseClosureSales(closureId);
  });

  await deps.audit(actor.userId, "update", "cash_register_closure", closureId, {
    action: "cancel",
  });
}
