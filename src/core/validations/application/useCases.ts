import { DomainError } from "../../shared/domainError";
import type { Actor, AuditLog } from "../../shared/ports";
import {
  assertInProgress,
  assertNotAddedItem,
  assertValidCount,
  assertValidStart,
  countStatus,
  expiryCorrection,
  itemNotFound,
  planAdjustment,
  validationNotFound,
  type LotAdjustment,
} from "../domain/validation";
import type { ValidationTransaction, ValidationUnitOfWork } from "./ports";

export interface ValidationDeps {
  uow: ValidationUnitOfWork;
  audit: AuditLog;
}

export async function startValidation(
  deps: ValidationDeps,
  actor: Actor,
  cmd: { type: string | null; areaId: number | null; notes: string | null }
): Promise<number> {
  const { type } = cmd;
  assertValidStart(type, cmd.areaId);
  const areaId = type === "area" ? cmd.areaId : null;

  const validationId = await deps.uow.run(async (tx) => {
    const id = await tx.insertValidation(type, areaId, cmd.notes, actor.userId);
    await tx.snapshotItems(id, type, areaId);
    return id;
  });

  await deps.audit(actor.userId, "create", "inventory_validation", validationId, {
    type,
    area_id: cmd.areaId,
  });
  return validationId;
}

export async function finishValidation(
  deps: ValidationDeps,
  actor: Actor,
  validationId: number,
  outcome: "completed" | "cancelled"
): Promise<void> {
  const finished = await deps.uow.run((tx) => tx.finishValidation(validationId, outcome));
  if (!finished) {
    throw new DomainError("conflict", "La validación no existe o ya no está en progreso");
  }
  await deps.audit(actor.userId, "update", "inventory_validation", validationId, {
    action: outcome === "completed" ? "complete" : "cancel",
  });
}

export async function verifyItem(
  deps: ValidationDeps,
  actor: Actor,
  validationId: number,
  itemId: number,
  cmd: {
    actualQuantity: number | null | undefined;
    actualExpiryDate: string | null;
    notes: string | null;
    discrepancyReason: string | null;
  }
): Promise<void> {
  const { actualQuantity } = cmd;
  assertValidCount(actualQuantity);

  const { status, correction } = await deps.uow.run(async (tx) => {
    const item = await tx.lockItem(itemId, validationId);
    if (!item) throw itemNotFound();
    assertNotAddedItem(item);

    const status = countStatus(item.expectedQuantity, actualQuantity);
    const lot = item.inventoryId === null ? null : await tx.lockLot(item.inventoryId);
    const correction = expiryCorrection(cmd.actualExpiryDate, lot?.expiryDate ?? null);
    await tx.recordCount(itemId, {
      actualQuantity,
      actualExpiryDate: correction,
      status,
      notes: cmd.notes,
      discrepancyReason: status === "confirmed" ? null : cmd.discrepancyReason,
      verifiedBy: actor.userId,
    });
    return { status, correction };
  });

  await deps.audit(actor.userId, "update", "inventory_validation_item", itemId, {
    actual_quantity: actualQuantity,
    actual_expiry_date: correction,
    status,
  });
}

// Un lote encontrado físicamente en el área que se cuenta pasa a esa área; el
// movimiento solo se registra si tiene stock (el CHECK exige quantity > 0).
async function relocate(
  tx: ValidationTransaction,
  lot: { inventoryId: number; areaId: number | null; quantityAvailable: number },
  toAreaId: number,
  notes: string,
  movedBy: number | null
): Promise<void> {
  await tx.setLotArea(lot.inventoryId, toAreaId);
  if (lot.quantityAvailable > 0) {
    await tx.insertRelocation({
      inventoryId: lot.inventoryId,
      fromAreaId: lot.areaId,
      toAreaId,
      quantity: lot.quantityAvailable,
      notes,
      movedBy,
    });
  }
}

export type AddItemCommand =
  | { mode: "link"; inventoryId: number | null; notes: string | null }
  | {
      mode: "create";
      productId: number | null;
      batchNumber: string | null;
      expiryDate: string | null;
      quantity: number;
      purchasePrice: number;
      salePrice: number;
      notes: string | null;
    };

// Agrega a una validación de área en progreso un producto encontrado que no
// estaba en el snapshot: 'link' un lote existente (se reubica al área y entra
// como 'pending'), o 'create' un lote nuevo con la cantidad contada ('added').
export async function addItem(
  deps: ValidationDeps,
  actor: Actor,
  validationId: number,
  cmd: AddItemCommand | { mode: string }
): Promise<number> {
  if (cmd.mode !== "link" && cmd.mode !== "create") {
    throw new DomainError("invalid", "Modo inválido: debe ser 'link' o 'create'");
  }
  const command = cmd as AddItemCommand;

  const { itemId, inventoryId } = await deps.uow.run(async (tx) => {
    const validation = await tx.lockValidation(validationId);
    if (!validation) throw validationNotFound();
    assertInProgress(validation, "Solo se pueden agregar ítems a una validación en progreso");
    if (validation.type !== "area" || !validation.areaId) {
      throw new DomainError("conflict", "Solo se pueden agregar ítems a una validación por área");
    }
    const areaId = validation.areaId;

    if (command.mode === "link") {
      if (!command.inventoryId) {
        throw new DomainError("invalid", "El lote de inventario es obligatorio");
      }
      const lot = await tx.lockLot(command.inventoryId);
      if (!lot) throw new DomainError("not_found", "Lote de inventario no encontrado");
      if (await tx.hasItemForLot(validationId, lot.inventoryId)) {
        throw new DomainError("conflict", "Ese lote ya forma parte de esta validación");
      }
      if (lot.areaId !== areaId) {
        await relocate(tx, lot, areaId, `Encontrado durante la validación #${validationId}`, actor.userId);
      }
      const itemId = await tx.insertPendingItem(
        validationId,
        lot.inventoryId,
        lot.quantityAvailable,
        command.notes
      );
      return { itemId, inventoryId: lot.inventoryId };
    }

    if (!command.productId) throw new DomainError("invalid", "El producto es obligatorio");
    if (!Number.isInteger(command.quantity) || command.quantity <= 0) {
      throw new DomainError("invalid", "La cantidad contada debe ser un entero mayor a 0");
    }
    if (!(await tx.productExists(command.productId))) {
      throw new DomainError("not_found", "Producto no encontrado");
    }
    const inventoryId = await tx.createLot(
      {
        productId: command.productId,
        batchNumber: command.batchNumber,
        expiryDate: command.expiryDate,
        quantity: command.quantity,
        purchasePrice: command.purchasePrice,
        salePrice: command.salePrice,
      },
      areaId,
      actor.userId
    );
    const itemId = await tx.insertAddedItem(
      validationId,
      inventoryId,
      command.quantity,
      command.notes,
      actor.userId
    );
    return { itemId, inventoryId };
  });

  await deps.audit(actor.userId, "update", "inventory_validation", validationId, {
    action: "add_item",
    mode: command.mode,
    inventory_id: inventoryId,
    validation_item_id: itemId,
  });
  return itemId;
}

// El producto de un ítem ya no está en el área que se cuenta: 'moved' lo
// reubica de inmediato (no requiere ajuste); 'gone' lo deja en not_found con
// conteo 0 y el lote se lleva a 0 recién al aplicar los ajustes.
export async function removeItemFromArea(
  deps: ValidationDeps,
  actor: Actor,
  validationId: number,
  itemId: number,
  cmd: {
    outcome: string;
    destinationAreaId: number;
    notes: string | null;
    discrepancyReason: string | null;
  }
): Promise<void> {
  const { outcome, destinationAreaId } = cmd;
  if (outcome !== "moved" && outcome !== "gone") {
    throw new DomainError("invalid", "Resultado inválido: debe ser 'moved' o 'gone'");
  }

  const inventoryId = await deps.uow.run(async (tx) => {
    const validation = await tx.lockValidation(validationId);
    if (!validation) throw validationNotFound();
    assertInProgress(validation, "Solo se pueden modificar ítems de una validación en progreso");
    const item = await tx.lockItem(itemId, validationId);
    if (!item) throw itemNotFound();
    assertNotAddedItem(item);

    if (outcome === "gone") {
      await tx.markItemGone(itemId, cmd.notes, cmd.discrepancyReason, actor.userId);
      return item.inventoryId;
    }

    const lotGone = () =>
      new DomainError(
        "conflict",
        "El lote de inventario del ítem ya no existe; márcalo como 'ya no existe'"
      );
    if (!destinationAreaId) throw new DomainError("invalid", "El área de destino es obligatoria");
    if (item.inventoryId === null) throw lotGone();
    const areaName = await tx.findAreaName(destinationAreaId);
    if (areaName === null) throw new DomainError("not_found", "Área de destino no encontrada");
    const lot = await tx.lockLot(item.inventoryId);
    if (!lot) throw lotGone();
    if (lot.areaId === destinationAreaId) {
      throw new DomainError("conflict", "El lote ya se encuentra en esa área");
    }

    await relocate(
      tx,
      lot,
      destinationAreaId,
      `No encontrado en su área durante la validación #${validationId}`,
      actor.userId
    );
    await tx.markItemMoved(itemId, cmd.notes || `Reubicado al área "${areaName}"`, actor.userId);
    return item.inventoryId;
  });

  await deps.audit(actor.userId, "update", "inventory_validation_item", itemId, {
    action: "remove_from_area",
    outcome,
    inventory_id: inventoryId,
    destination_area_id: outcome === "moved" ? destinationAreaId : undefined,
  });
}

export interface AdjustmentReport {
  applied: LotAdjustment[];
  skipped: { validation_item_id: number; inventory_id: number | null; reason: string }[];
}

// Lleva al inventario las discrepancias de una validación completada. Solo una
// vez por validación: se revalida dentro de la transacción, con la sesión
// bloqueada, así que dos intentos concurrentes no aplican dos veces.
export async function applyAdjustments(
  deps: ValidationDeps,
  actor: Actor,
  validationId: number
): Promise<AdjustmentReport> {
  const report = await deps.uow.run(async (tx) => {
    const validation = await tx.lockValidation(validationId);
    if (!validation) throw validationNotFound();
    if (validation.status !== "completed") {
      throw new DomainError("conflict", "Solo se pueden aplicar ajustes de una validación completada");
    }
    if (validation.adjustedAt) {
      throw new DomainError("conflict", "Los ajustes de esta validación ya fueron aplicados");
    }

    const report: AdjustmentReport = { applied: [], skipped: [] };
    for (const item of await tx.itemsToAdjust(validationId)) {
      const current = await tx.lockLot(item.inventoryId);
      if (!current) {
        report.skipped.push({
          validation_item_id: item.itemId,
          inventory_id: item.inventoryId,
          reason: "inventory_row_deleted",
        });
        continue;
      }
      const adjustment = planAdjustment(item, current);
      if (!adjustment) continue;
      await tx.applyLotAdjustment(item.inventoryId, {
        quantity: adjustment.quantity?.to,
        expiryDate: adjustment.expiry_date?.to,
      });
      report.applied.push(adjustment);
    }
    await tx.markAdjusted(validationId, actor.userId);
    return report;
  });

  await deps.audit(actor.userId, "update", "inventory_validation", validationId, {
    action: "apply_adjustments",
    applied_count: report.applied.length,
    skipped_count: report.skipped.length,
    applied: report.applied,
    skipped: report.skipped,
  });
  return report;
}
