import { DomainError } from "../../shared/domainError";

export const AREA_TYPES = ["sucursal", "almacen", "estante", "apartado", "otro"] as const;
export type AreaType = (typeof AREA_TYPES)[number];

/** Ancho de la cuadrícula del mapa de almacén, en columnas. */
export const MAP_COLS = 12;

/** Niveles de anidamiento permitidos (sucursal › almacén › estante › apartado). */
export const MAX_MAP_DEPTH = 4;

/** Tamaño inicial de la tarjeta según el tipo de área, en celdas. */
export const DEFAULT_MAP_SIZE: Record<AreaType, { w: number; h: number }> = {
  sucursal: { w: 6, h: 5 },
  almacen: { w: 6, h: 5 },
  estante: { w: 3, h: 4 },
  apartado: { w: 2, h: 2 },
  otro: { w: 3, h: 3 },
};

// Tope de seguridad al recorrer el árbol hacia arriba.
export const MAX_TREE_WALK = 50;

const MAX_LAYOUT_ITEMS = 500;
const MAX_ROWS = 200;
const MAX_ITEM_HEIGHT = 48;

export interface AreaData {
  name: string;
  type: AreaType;
  parentAreaId: number | null;
  isActive: boolean;
}

export interface MapSlot {
  map_x: number;
  map_y: number;
  map_w: number;
  map_h: number;
}

export interface LayoutItem {
  area_id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  parent_area_id: number | null;
}

export function areaNotFound(): DomainError {
  return new DomainError("not_found", "Área de inventario no encontrada");
}

export function assertValidAreaName(name: unknown): asserts name is string {
  if (!name || typeof name !== "string" || !name.trim()) {
    throw new DomainError("invalid", "El nombre del área es obligatorio");
  }
}

// Una fila propia por debajo de todos sus hermanos: un área nueva (o que cambia
// de nivel) nunca queda encima de otra en el mapa.
export function slotBelow(nextFreeY: number, type: AreaType): MapSlot {
  const size = DEFAULT_MAP_SIZE[type] ?? DEFAULT_MAP_SIZE.otro;
  return { map_x: 0, map_y: nextFreeY, map_w: size.w, map_h: size.h };
}

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

// Solo el stock real impide borrar un área; los lotes agotados se reubican.
export function assertAreaWithoutStock(lots: number, units: number): void {
  if (lots > 0) {
    throw new DomainError(
      "conflict",
      `No se puede eliminar: el área todavía tiene ${lots} ${plural(lots, "lote", "lotes")} ` +
        `con ${units} ${plural(units, "unidad", "unidades")}. ` +
        `Transfiérelos a otra área desde Inventario antes de eliminarla.`
    );
  }
}

export function noFallbackForEmptyLots(emptyLots: number): DomainError {
  return new DomainError(
    "conflict",
    `No se puede eliminar: el área tiene ${emptyLots} ${plural(emptyLots, "lote", "lotes")} ` +
      `${plural(emptyLots, "agotado", "agotados")} y no hay un área "Por clasificar" a donde reubicarlos.`
  );
}

export function deletedAreaMessage(relocatedEmptyLots: number): string {
  const n = relocatedEmptyLots;
  return n > 0
    ? `Área eliminada. ${n} ${plural(n, "lote", "lotes")} ${plural(n, "agotado", "agotados")} se movió a "Por clasificar".`
    : "Área de inventario eliminada correctamente";
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Valida la geometría enviada desde el mapa: forma, repetidos y límites. */
export function parseLayout(body: unknown): LayoutItem[] {
  const invalid = (message: string) => new DomainError("invalid", message);
  const rawItems = (body as { items?: unknown })?.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > MAX_LAYOUT_ITEMS) {
    throw invalid("El mapa enviado no es válido");
  }

  const items: LayoutItem[] = [];
  const seen = new Set<number>();
  for (const raw of rawItems) {
    const item = raw as Record<string, unknown>;
    if (!isPositiveInt(item.area_id)) throw invalid("El mapa enviado no es válido");
    if (seen.has(item.area_id)) throw invalid("Hay áreas repetidas en el mapa");
    seen.add(item.area_id);

    if (
      !isNonNegativeInt(item.x) ||
      !isNonNegativeInt(item.y) ||
      !isPositiveInt(item.w) ||
      !isPositiveInt(item.h) ||
      item.x + item.w > MAP_COLS ||
      item.h > MAX_ITEM_HEIGHT ||
      item.y + item.h > MAX_ROWS
    ) {
      throw invalid("Posición o tamaño fuera de los límites del mapa");
    }

    const parentAreaId = item.parent_area_id ?? null;
    if (parentAreaId !== null && !isPositiveInt(parentAreaId)) {
      throw invalid("El área padre indicada no existe");
    }
    items.push({
      area_id: item.area_id,
      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h,
      parent_area_id: parentAreaId as number | null,
    });
  }
  return items;
}

/**
 * Valida ciclos y profundidad sobre el árbol RESULTANTE de aplicar un lote de
 * cambios de padre. Recorrer la BD hacia arriba no vería un ciclo formado por
 * dos reparentados del mismo lote (A→B y B→A).
 * Devuelve un mensaje de error si el árbol resultante no es válido, o null.
 */
export function assertNoCycleBatch(
  currentParents: Map<number, number | null>,
  changes: Map<number, number | null>,
  maxDepth = MAX_MAP_DEPTH
): string | null {
  const parents = new Map(currentParents);
  for (const [areaId, parentId] of changes) {
    parents.set(areaId, parentId);
  }

  for (const areaId of parents.keys()) {
    if (parents.get(areaId) === areaId) {
      return "Un área no puede ser su propia área padre";
    }

    const seen = new Set<number>([areaId]);
    let current = parents.get(areaId) ?? null;
    let depth = 1;

    while (current !== null) {
      // Volver a pisar un área ya visitada solo puede significar que el árbol
      // se cierra sobre sí mismo a través de un descendiente.
      if (seen.has(current)) {
        return "No se puede asignar como padre a una de sus propias sub-áreas";
      }
      seen.add(current);
      depth++;
      if (depth > maxDepth) {
        return `No se pueden anidar más de ${maxDepth} niveles de áreas`;
      }
      current = parents.get(current) ?? null;
    }
  }

  return null;
}
