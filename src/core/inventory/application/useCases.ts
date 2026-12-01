import { DomainError } from "../../shared/domainError";
import type { Actor, AuditLog } from "../../shared/ports";
import {
  assertAreaAssigned,
  assertTransferable,
  assertValidTransferRequest,
  lotNotFound,
  type LotData,
} from "../domain/lot";
import type { InventoryUnitOfWork } from "./ports";

export interface InventoryDeps {
  uow: InventoryUnitOfWork;
  audit: AuditLog;
}

export async function registerLot(deps: InventoryDeps, actor: Actor, data: LotData): Promise<number> {
  assertAreaAssigned(data.areaId);
  const inventoryId = await deps.uow.run((tx) => tx.insertLot(data, actor.userId));
  await deps.audit(actor.userId, "create", "inventory", inventoryId, {
    product_id: data.productId,
    quantity_available: data.quantityAvailable,
  });
  return inventoryId;
}

export async function updateLot(
  deps: InventoryDeps,
  actor: Actor,
  inventoryId: number,
  data: LotData
): Promise<void> {
  assertAreaAssigned(data.areaId);
  const updated = await deps.uow.run((tx) => tx.updateLot(inventoryId, data));
  if (!updated) throw lotNotFound();
  await deps.audit(actor.userId, "update", "inventory", inventoryId, {
    product_id: data.productId,
    quantity_available: data.quantityAvailable,
  });
}

export async function deleteLot(deps: InventoryDeps, actor: Actor, inventoryId: number): Promise<void> {
  const deleted = await deps.uow.run((tx) => tx.deleteLot(inventoryId));
  if (!deleted) throw lotNotFound();
  await deps.audit(actor.userId, "delete", "inventory", inventoryId);
}

// Mueve unidades de un lote a otra área. Si allí ya está el mismo lote
// (producto, número de lote y vencimiento) se suman; si no, se crea uno nuevo.
export async function transferLot(
  deps: InventoryDeps,
  actor: Actor,
  sourceId: number,
  cmd: { destinationAreaId: number; quantity: number; reason: string | null; notes: string | null }
): Promise<number> {
  const { destinationAreaId, quantity, reason } = cmd;
  assertValidTransferRequest(destinationAreaId, quantity, reason);

  const movementId = await deps.uow.run(async (tx) => {
    const source = await tx.lockLot(sourceId);
    if (!source) throw lotNotFound();
    assertTransferable(source, destinationAreaId, quantity);
    if (!(await tx.isActiveArea(destinationAreaId))) {
      throw new DomainError("invalid", "El área destino no existe o no está activa");
    }

    await tx.adjustQuantity(sourceId, -quantity);
    const sameBatch = await tx.findSameBatchInArea(sourceId, destinationAreaId);
    let destinationId: number;
    if (sameBatch !== null) {
      destinationId = sameBatch;
      await tx.adjustQuantity(destinationId, quantity);
    } else {
      destinationId = await tx.splitLot(sourceId, destinationAreaId, quantity);
    }

    return tx.insertMovement({
      sourceInventoryId: sourceId,
      destinationInventoryId: destinationId,
      sourceAreaId: source.areaId,
      destinationAreaId,
      quantity,
      reason,
      notes: cmd.notes,
      movedBy: actor.userId,
    });
  });

  await deps.audit(actor.userId, "update", "inventory", sourceId, {
    action: "transfer",
    destination_area_id: destinationAreaId,
    quantity,
  });
  return movementId;
}
