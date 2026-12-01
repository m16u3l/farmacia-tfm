import { DomainError } from "../../shared/domainError";
import type { Actor, AuditLog } from "../../shared/ports";
import {
  areaNotFound,
  assertAreaWithoutStock,
  assertNoCycleBatch,
  assertValidAreaName,
  MAX_MAP_DEPTH,
  MAX_TREE_WALK,
  noFallbackForEmptyLots,
  parseLayout,
  slotBelow,
  type AreaType,
} from "../domain/area";
import type { AreasTransaction, AreasUnitOfWork } from "./ports";

export interface AreasDeps {
  uow: AreasUnitOfWork;
  audit: AuditLog;
}

export interface AreaCommand {
  name: unknown;
  type: AreaType | null;
  parentAreaId: number | null;
  isActive: boolean | null;
}

// Un área no puede ser su propio ancestro: se recorre el árbol hacia arriba
// desde el padre propuesto (Postgres no puede verificarlo con una FK/CHECK).
async function assertNoCycle(tx: AreasTransaction, areaId: number | null, parentAreaId: number) {
  if (areaId !== null && parentAreaId === areaId) {
    throw new DomainError("invalid", "Un área no puede ser su propia área padre");
  }
  let current: number | null = parentAreaId;
  for (let depth = 0; current !== null && depth < MAX_TREE_WALK; depth++) {
    if (areaId !== null && current === areaId) {
      throw new DomainError("invalid", "No se puede asignar como padre a una de sus propias sub-áreas");
    }
    const parent = await tx.parentOf(current);
    if (parent === undefined) break;
    current = parent;
  }
}

function toData(cmd: AreaCommand & { name: string }) {
  return {
    name: cmd.name.trim(),
    type: cmd.type || "otro",
    parentAreaId: cmd.parentAreaId || null,
    isActive: cmd.isActive ?? true,
  };
}

export async function createArea(deps: AreasDeps, actor: Actor, cmd: AreaCommand): Promise<number> {
  const { name } = cmd;
  assertValidAreaName(name);
  const data = toData({ ...cmd, name });

  const areaId = await deps.uow.run(async (tx) => {
    if (data.parentAreaId) await assertNoCycle(tx, null, data.parentAreaId);
    const slot = slotBelow(await tx.nextFreeRow(data.parentAreaId), data.type);
    return tx.insertArea(data, slot, actor.userId);
  });

  await deps.audit(actor.userId, "create", "inventory_area", areaId, {
    name,
    type: cmd.type,
    parent_area_id: cmd.parentAreaId,
  });
  return areaId;
}

export async function updateArea(
  deps: AreasDeps,
  actor: Actor,
  areaId: number,
  cmd: AreaCommand
): Promise<void> {
  const { name } = cmd;
  assertValidAreaName(name);
  const data = toData({ ...cmd, name });

  await deps.uow.run(async (tx) => {
    if (data.parentAreaId) await assertNoCycle(tx, areaId, data.parentAreaId);
    // Al cambiar de nivel, las coordenadas (relativas al padre) ya no
    // significan nada en el destino: se recoloca en una fila libre.
    const currentParent = await tx.parentOf(areaId);
    const changedParent = currentParent !== undefined && currentParent !== data.parentAreaId;
    const slot = changedParent ? slotBelow(await tx.nextFreeRow(data.parentAreaId), data.type) : null;
    if (!(await tx.updateArea(areaId, data, slot))) throw areaNotFound();
  });

  await deps.audit(actor.userId, "update", "inventory_area", areaId, {
    name,
    type: cmd.type,
    parent_area_id: cmd.parentAreaId,
  });
}

// Solo el stock real impide borrar. Los lotes agotados no se ven en la UI, así
// que se reubican en "Por clasificar" (con la FK en SET NULL quedarían sin
// área e invisibles para las validaciones). Devuelve cuántos se reubicaron.
export async function deleteArea(deps: AreasDeps, actor: Actor, areaId: number): Promise<number> {
  const { name, emptyLots } = await deps.uow.run(async (tx) => {
    const { lots, units, emptyLots } = await tx.stockIn(areaId);
    assertAreaWithoutStock(lots, units);
    if (emptyLots > 0) {
      const fallbackId = await tx.findUnclassifiedArea();
      if (!fallbackId || fallbackId === areaId) throw noFallbackForEmptyLots(emptyLots);
      await tx.moveAllLots(areaId, fallbackId);
    }
    const name = await tx.deleteArea(areaId);
    if (name === null) throw areaNotFound();
    return { name, emptyLots };
  });

  await deps.audit(actor.userId, "delete", "inventory_area", areaId, {
    name,
    lotes_agotados_reubicados: emptyLots,
  });
  return emptyLots;
}

/**
 * Guarda en lote la geometría del mapa y los cambios de área padre hechos
 * arrastrando. Mover varias tarjetas es una sola acción para el usuario, y los
 * ciclos se validan sobre el árbol resultante completo. Devuelve cuántas áreas
 * cambiaron.
 */
export async function saveLayout(deps: AreasDeps, actor: Actor, body: unknown): Promise<number> {
  const items = parseLayout(body);

  const { updated, reparented } = await deps.uow.run(async (tx) => {
    const tree = await tx.lockTree();
    for (const item of items) {
      if (!tree.has(item.area_id)) {
        throw new DomainError("not_found", "Una de las áreas del mapa ya no existe");
      }
      if (item.parent_area_id !== null && !tree.has(item.parent_area_id)) {
        throw new DomainError("invalid", "El área padre indicada no existe");
      }
    }
    const cycleError = assertNoCycleBatch(
      tree,
      new Map(items.map((item) => [item.area_id, item.parent_area_id])),
      MAX_MAP_DEPTH
    );
    if (cycleError) throw new DomainError("invalid", cycleError);

    const reparented = items
      .filter((item) => tree.get(item.area_id) !== item.parent_area_id)
      .map((item) => ({ areaId: item.area_id, from: tree.get(item.area_id) ?? null, to: item.parent_area_id }));
    return { updated: await tx.applyLayout(items), reparented };
  });

  // Solo se audita el cambio de jerarquía: mover una tarjeta unos píxeles no
  // vale una fila en audit_log.
  for (const change of reparented) {
    await deps.audit(actor.userId, "update", "inventory_area", change.areaId, {
      action: "reparent",
      from: change.from,
      to: change.to,
    });
  }
  return updated;
}
