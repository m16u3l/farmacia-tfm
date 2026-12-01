import type { PoolClient } from "pg";
import type { AreasTransaction, AreasUnitOfWork } from "@/core/areas/application/ports";
import { DomainError } from "@/core/shared/domainError";
import { withTransaction } from "./transaction";

function areasTransaction(client: PoolClient): AreasTransaction {
  return {
    async parentOf(areaId) {
      const { rows } = await client.query(
        "SELECT parent_area_id FROM inventory_areas WHERE area_id = $1",
        [areaId]
      );
      return rows.length === 0 ? undefined : rows[0].parent_area_id;
    },

    async nextFreeRow(parentAreaId) {
      const { rows } = await client.query(
        `SELECT COALESCE(MAX(map_y + map_h), 0)::int AS next_y
         FROM inventory_areas
         WHERE parent_area_id IS NOT DISTINCT FROM $1`,
        [parentAreaId]
      );
      return rows[0].next_y;
    },

    async insertArea(data, slot, createdBy) {
      const { rows } = await client.query(
        `INSERT INTO inventory_areas
           (name, type, parent_area_id, is_active, created_by, map_x, map_y, map_w, map_h)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING area_id`,
        [
          data.name,
          data.type,
          data.parentAreaId,
          data.isActive,
          createdBy,
          slot.map_x,
          slot.map_y,
          slot.map_w,
          slot.map_h,
        ]
      );
      return rows[0].area_id;
    },

    async updateArea(areaId, data, slot) {
      const { rowCount } = await client.query(
        `UPDATE inventory_areas
         SET name = $1, type = $2, parent_area_id = $3, is_active = $4,
             map_x = COALESCE($6, map_x), map_y = COALESCE($7, map_y),
             map_w = COALESCE($8, map_w), map_h = COALESCE($9, map_h)
         WHERE area_id = $5`,
        [
          data.name,
          data.type,
          data.parentAreaId,
          data.isActive,
          areaId,
          slot?.map_x ?? null,
          slot?.map_y ?? null,
          slot?.map_w ?? null,
          slot?.map_h ?? null,
        ]
      );
      return rowCount === 1;
    },

    async stockIn(areaId) {
      const { rows } = await client.query(
        `SELECT
           count(*) FILTER (WHERE quantity_available > 0)::int AS lots,
           COALESCE(sum(quantity_available), 0)::int AS units,
           count(*) FILTER (WHERE quantity_available = 0)::int AS empty_lots
         FROM inventory WHERE area_id = $1`,
        [areaId]
      );
      return { lots: rows[0].lots, units: rows[0].units, emptyLots: rows[0].empty_lots };
    },

    async findUnclassifiedArea() {
      const { rows } = await client.query(
        `SELECT area_id FROM inventory_areas
         WHERE name = 'Por clasificar' AND parent_area_id IS NULL
         LIMIT 1`
      );
      return rows[0]?.area_id ?? null;
    },

    async moveAllLots(fromAreaId, toAreaId) {
      await client.query("UPDATE inventory SET area_id = $1 WHERE area_id = $2", [
        toAreaId,
        fromAreaId,
      ]);
    },

    async deleteArea(areaId) {
      try {
        const { rows } = await client.query(
          "DELETE FROM inventory_areas WHERE area_id = $1 RETURNING name",
          [areaId]
        );
        return rows[0]?.name ?? null;
      } catch (error) {
        // FK parent_area_id de las sub-áreas
        if ((error as { code?: string }).code === "23503") {
          throw new DomainError("conflict", "No se puede eliminar: el área todavía tiene sub-áreas");
        }
        throw error;
      }
    },

    async lockTree() {
      const { rows } = await client.query(
        "SELECT area_id, parent_area_id FROM inventory_areas FOR UPDATE"
      );
      return new Map(rows.map((row) => [row.area_id, row.parent_area_id]));
    },

    async applyLayout(items) {
      const { rowCount } = await client.query(
        `UPDATE inventory_areas a
         SET map_x = v.x, map_y = v.y, map_w = v.w, map_h = v.h,
             parent_area_id = v.parent_area_id
         FROM (
           SELECT * FROM unnest(
             $1::int[], $2::int[], $3::int[], $4::int[], $5::int[], $6::int[]
           ) AS t(area_id, x, y, w, h, parent_area_id)
         ) v
         WHERE a.area_id = v.area_id
           AND (a.map_x, a.map_y, a.map_w, a.map_h, a.parent_area_id)
               IS DISTINCT FROM (v.x, v.y, v.w, v.h, v.parent_area_id)`,
        [
          items.map((i) => i.area_id),
          items.map((i) => i.x),
          items.map((i) => i.y),
          items.map((i) => i.w),
          items.map((i) => i.h),
          items.map((i) => i.parent_area_id),
        ]
      );
      return rowCount ?? 0;
    },
  };
}

export const pgAreasUnitOfWork: AreasUnitOfWork = {
  run: (work) => withTransaction((client) => work(areasTransaction(client))),
};
