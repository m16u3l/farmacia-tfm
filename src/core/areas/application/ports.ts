import type { AreaData, LayoutItem, MapSlot } from "../domain/area";

// Persistencia del árbol de áreas, dentro de una misma transacción.
export interface AreasTransaction {
  // undefined si el área no existe; null si es raíz.
  parentOf(areaId: number): Promise<number | null | undefined>;
  // Primera fila libre debajo de los hijos de `parentAreaId` en el mapa.
  nextFreeRow(parentAreaId: number | null): Promise<number>;
  insertArea(data: AreaData, slot: MapSlot, createdBy: number | null): Promise<number>;
  // slot null conserva la posición actual. false si no existe.
  updateArea(areaId: number, data: AreaData, slot: MapSlot | null): Promise<boolean>;
  stockIn(areaId: number): Promise<{ lots: number; units: number; emptyLots: number }>;
  // Área raíz "Por clasificar", destino de los lotes sin ubicación.
  findUnclassifiedArea(): Promise<number | null>;
  moveAllLots(fromAreaId: number, toAreaId: number): Promise<void>;
  // Devuelve el nombre del área borrada, o null si no existía.
  // Lanza DomainError "conflict" si todavía tiene sub-áreas.
  deleteArea(areaId: number): Promise<string | null>;
  // Bloquea el árbol completo mientras se valida y guarda el mapa.
  lockTree(): Promise<Map<number, number | null>>;
  applyLayout(items: LayoutItem[]): Promise<number>;
}

export interface AreasUnitOfWork {
  run<T>(work: (tx: AreasTransaction) => Promise<T>): Promise<T>;
}
