import type { Actor, AuditLog } from "../../shared/ports";
import {
  assertEnoughStock,
  assertNotExpired,
  assertSaleEditable,
  fefoConflict,
  lotNotFound,
  saleNotFound,
  quantityDeltas,
  saleTotal,
  type PaymentMethod,
  type SaleLine,
} from "../domain/sale";
import type { SalesUnitOfWork } from "./ports";

export interface SalesDeps {
  uow: SalesUnitOfWork;
  audit: AuditLog;
  now: () => Date;
}

export async function registerSale(
  deps: SalesDeps,
  actor: Actor,
  cmd: { paymentMethod: PaymentMethod; lines: SaleLine[]; fefoConfirmed: boolean }
): Promise<number> {
  const total = saleTotal(cmd.lines);
  const cartInventoryIds = cmd.lines.map((line) => line.inventoryId);

  const saleId = await deps.uow.run(async (tx) => {
    const id = await tx.insertSale(actor.userId, cmd.paymentMethod);
    for (const line of cmd.lines) {
      const lot = await tx.lockLot(line.inventoryId);
      if (!lot) throw lotNotFound();
      assertNotExpired(lot, deps.now());
      assertEnoughStock(lot.quantityAvailable, line.quantity);
      // Los lotes que ya vienen en el carrito no cuentan como "pendientes de agotar".
      if (!cmd.fefoConfirmed) {
        const earlier = await tx.findEarlierLot(lot.productId, cartInventoryIds, lot.expiryDate);
        if (earlier) throw fefoConflict(lot.productName, earlier.batchNumber);
      }
      await tx.insertItem(id, line, lot.purchasePrice);
      await tx.adjustStock(line.inventoryId, -line.quantity);
    }
    await tx.setTotal(id, total);
    return id;
  });

  await deps.audit(actor.userId, "create", "sell", saleId, {
    total,
    items: cmd.lines.length,
    ...(cmd.fefoConfirmed ? { fefo_override: true } : {}),
  });
  return saleId;
}

// Editar una venta deja el stock igual que si se hubiera registrado así desde
// el principio, y conserva el unit_cost congelado de los lotes que ya tenía.
export async function updateSale(
  deps: SalesDeps,
  actor: Actor,
  saleId: number,
  cmd: { paymentMethod: PaymentMethod; lines: SaleLine[] }
): Promise<void> {
  const total = saleTotal(cmd.lines);

  await deps.uow.run(async (tx) => {
    const sale = await tx.findSale(saleId);
    if (!sale) throw saleNotFound();
    const { closureId } = sale;
    assertSaleEditable(closureId, actor.role, "modificarse");
    await tx.updatePaymentMethod(saleId, cmd.paymentMethod);

    const oldItems = await tx.itemsByLot(saleId);
    const unitCost = new Map(oldItems.map((item) => [item.inventoryId, item.unitCost]));
    for (const [inventoryId, delta] of quantityDeltas(oldItems, cmd.lines)) {
      if (delta > 0) {
        const lot = await tx.lockLot(inventoryId);
        if (!lot) throw lotNotFound();
        assertEnoughStock(lot.quantityAvailable, delta);
        if (!unitCost.has(inventoryId)) unitCost.set(inventoryId, lot.purchasePrice);
      }
      if (delta !== 0) await tx.adjustStock(inventoryId, -delta);
    }

    await tx.deleteItems(saleId);
    for (const line of cmd.lines) {
      await tx.insertItem(saleId, line, unitCost.get(line.inventoryId) ?? null);
    }
    await tx.setTotal(saleId, total);
    if (closureId !== null) await tx.recalculateClosureTotals(closureId);
  });

  await deps.audit(actor.userId, "update", "sell", saleId, { total });
}

// Anular una venta repone el stock a sus lotes originales.
export async function cancelSale(deps: SalesDeps, actor: Actor, saleId: number): Promise<void> {
  await deps.uow.run(async (tx) => {
    const sale = await tx.findSale(saleId);
    if (!sale) throw saleNotFound();
    const { closureId } = sale;
    assertSaleEditable(closureId, actor.role, "eliminarse");
    for (const item of await tx.itemsByLot(saleId)) {
      await tx.adjustStock(item.inventoryId, item.quantity);
    }
    await tx.deleteItems(saleId);
    await tx.deleteSale(saleId);
    if (closureId !== null) await tx.recalculateClosureTotals(closureId);
  });

  await deps.audit(actor.userId, "delete", "sell", saleId);
}
