import { DomainError } from "../../../shared/domainError";
import { deletedAreaMessage, type AreaData, type MapSlot } from "../../domain/area";
import type { AreasTransaction } from "../ports";
import { createArea, deleteArea, saveLayout, updateArea, type AreasDeps } from "../useCases";

interface FakeArea {
  name: string;
  parentId: number | null;
  slot: MapSlot;
  data?: AreaData;
}

// Árbol: 1 "Por clasificar" (raíz) · 2 Almacén (raíz) › 3 Estante › 4 Apartado.
function setup(lotsByArea: Record<number, number[]> = {}) {
  const slot = (y: number): MapSlot => ({ map_x: 0, map_y: y, map_w: 3, map_h: 3 });
  const areas = new Map<number, FakeArea>([
    [1, { name: "Por clasificar", parentId: null, slot: slot(0) }],
    [2, { name: "Almacén", parentId: null, slot: slot(3) }],
    [3, { name: "Estante", parentId: 2, slot: slot(0) }],
    [4, { name: "Apartado", parentId: 3, slot: slot(0) }],
  ]);
  // cantidades de los lotes de cada área
  const lots = new Map(Object.entries(lotsByArea).map(([id, q]) => [Number(id), [...q]]));
  const audit = jest.fn().mockResolvedValue(undefined);
  let nextId = 10;

  const tx: AreasTransaction = {
    async parentOf(id) {
      return areas.has(id) ? areas.get(id)!.parentId : undefined;
    },
    async nextFreeRow(parentId) {
      const rows = [...areas.values()]
        .filter((a) => a.parentId === parentId)
        .map((a) => a.slot.map_y + a.slot.map_h);
      return rows.length ? Math.max(...rows) : 0;
    },
    async insertArea(data, s) {
      const id = nextId++;
      areas.set(id, { name: data.name, parentId: data.parentAreaId, slot: s, data });
      return id;
    },
    async updateArea(id, data, s) {
      const area = areas.get(id);
      if (!area) return false;
      areas.set(id, { name: data.name, parentId: data.parentAreaId, slot: s ?? area.slot, data });
      return true;
    },
    async stockIn(id) {
      const q = lots.get(id) ?? [];
      return {
        lots: q.filter((n) => n > 0).length,
        units: q.reduce((a, b) => a + b, 0),
        emptyLots: q.filter((n) => n === 0).length,
      };
    },
    async findUnclassifiedArea() {
      return areas.has(1) ? 1 : null;
    },
    async moveAllLots(from, to) {
      lots.set(to, [...(lots.get(to) ?? []), ...(lots.get(from) ?? [])]);
      lots.delete(from);
    },
    async deleteArea(id) {
      if ([...areas.values()].some((a) => a.parentId === id)) {
        throw new DomainError("conflict", "No se puede eliminar: el área todavía tiene sub-áreas");
      }
      const area = areas.get(id);
      areas.delete(id);
      return area?.name ?? null;
    },
    async lockTree() {
      return new Map([...areas].map(([id, a]) => [id, a.parentId]));
    },
    async applyLayout(items) {
      for (const item of items) {
        const area = areas.get(item.area_id)!;
        area.parentId = item.parent_area_id;
        area.slot = { map_x: item.x, map_y: item.y, map_w: item.w, map_h: item.h };
      }
      return items.length;
    },
  };

  const deps: AreasDeps = { uow: { run: (work) => work(tx) }, audit };
  return { deps, areas, lots, audit };
}

const actor = { userId: 1, role: "admin" };
const cmd = (overrides = {}) => ({ name: "Vitrina", type: null, parentAreaId: null, isActive: null, ...overrides });

async function domainError(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    return error as DomainError;
  }
  throw new Error("se esperaba un DomainError");
}

describe("createArea / updateArea", () => {
  it("crea con defaults y debajo de sus hermanas en el mapa", async () => {
    const { deps, areas } = setup();
    const id = await createArea(deps, actor, cmd({ name: "  Vitrina  ", type: "estante", parentAreaId: 2 }));
    expect(areas.get(id)).toMatchObject({
      name: "Vitrina",
      parentId: 2,
      slot: { map_x: 0, map_y: 3, map_w: 3, map_h: 4 },
      data: { type: "estante", isActive: true },
    });
  });

  it("exige nombre", async () => {
    const { deps } = setup();
    expect((await domainError(createArea(deps, actor, cmd({ name: "  " })))).message).toBe(
      "El nombre del área es obligatorio"
    );
  });

  it("impide ciclos", async () => {
    const { deps } = setup();
    expect((await domainError(updateArea(deps, actor, 2, cmd({ parentAreaId: 2 })))).message).toBe(
      "Un área no puede ser su propia área padre"
    );
    expect((await domainError(updateArea(deps, actor, 2, cmd({ parentAreaId: 4 })))).message).toBe(
      "No se puede asignar como padre a una de sus propias sub-áreas"
    );
  });

  it("solo recoloca en el mapa cuando cambia de nivel", async () => {
    const { deps, areas } = setup();
    await updateArea(deps, actor, 3, cmd({ name: "Estante A", parentAreaId: 2 }));
    expect(areas.get(3)!.slot.map_y).toBe(0);
    await updateArea(deps, actor, 3, cmd({ name: "Estante A", parentAreaId: null }));
    expect(areas.get(3)).toMatchObject({ parentId: null, slot: { map_y: 6 } });
    expect((await domainError(updateArea(deps, actor, 99, cmd()))).kind).toBe("not_found");
  });
});

describe("deleteArea", () => {
  it("bloquea si hay stock real", async () => {
    const { deps } = setup({ 4: [3, 2, 0] });
    expect((await domainError(deleteArea(deps, actor, 4))).message).toBe(
      "No se puede eliminar: el área todavía tiene 2 lotes con 5 unidades. Transfiérelos a otra área desde Inventario antes de eliminarla."
    );
  });

  it("reubica los lotes agotados en 'Por clasificar'", async () => {
    const { deps, areas, lots, audit } = setup({ 4: [0, 0] });
    expect(await deleteArea(deps, actor, 4)).toBe(2);
    expect(areas.has(4)).toBe(false);
    expect(lots.get(1)).toEqual([0, 0]);
    expect(audit).toHaveBeenCalledWith(1, "delete", "inventory_area", 4, {
      name: "Apartado",
      lotes_agotados_reubicados: 2,
    });
    expect(deletedAreaMessage(2)).toBe('Área eliminada. 2 lotes agotados se movió a "Por clasificar".');
  });

  it("no reubica en sí misma, ni borra áreas con hijos o inexistentes", async () => {
    expect((await domainError(deleteArea(setup({ 1: [0] }).deps, actor, 1))).kind).toBe("conflict");
    expect((await domainError(deleteArea(setup().deps, actor, 3))).message).toMatch(/sub-áreas/);
    expect((await domainError(deleteArea(setup().deps, actor, 99))).kind).toBe("not_found");
  });
});

describe("saveLayout", () => {
  const item = (area_id: number, parent_area_id: number | null) => ({ area_id, x: 0, y: 0, w: 2, h: 2, parent_area_id });

  it("guarda la geometría y audita solo los cambios de padre", async () => {
    const { deps, areas, audit } = setup();
    expect(await saveLayout(deps, actor, { items: [item(3, 2), item(4, 2)] })).toBe(2);
    expect(areas.get(4)!.parentId).toBe(2);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(1, "update", "inventory_area", 4, { action: "reparent", from: 3, to: 2 });
  });

  it("rechaza mapas inválidos, áreas inexistentes y ciclos del lote", async () => {
    const { deps } = setup();
    const cases: [unknown, string][] = [
      [{ items: [] }, "El mapa enviado no es válido"],
      [{ items: [item(3, 2), item(3, 2)] }, "Hay áreas repetidas en el mapa"],
      [{ items: [{ ...item(3, 2), x: 11 }] }, "Posición o tamaño fuera de los límites del mapa"],
      [{ items: [item(99, null)] }, "Una de las áreas del mapa ya no existe"],
      [{ items: [item(3, 98)] }, "El área padre indicada no existe"],
      [{ items: [item(2, 3)] }, "No se puede asignar como padre a una de sus propias sub-áreas"],
    ];
    for (const [body, message] of cases) {
      expect((await domainError(saveLayout(deps, actor, body))).message).toBe(message);
    }
  });
});
