import type { PoolClient } from "pg";
import { DomainError } from "@/core/shared/domainError";
import type {
  ValidationTransaction,
  ValidationUnitOfWork,
} from "@/core/validations/application/ports";
import type { ValidationType } from "@/core/validations/domain/validation";
import { getConfiguracionThresholds, type ConfiguracionThresholds } from "@/lib/configuracion";
import { withTransaction } from "./transaction";

// Qué lotes entran en cada tipo de validación. area/expired no dependen de la
// configuración; expiring/low_stock sí, y su umbral se interpola (no como $N)
// porque ya viene validado como entero desde getConfiguracionThresholds.
//
// Las tres validaciones por alerta exigen quantity_available > 0: un lote
// agotado ya no está en el estante (y sin ese filtro "bajo stock" arrastraría
// TODOS los agotados). La validación por área sí los conserva: sirven para
// detectar unidades físicas de un lote que el sistema daba por agotado.
const ITEM_FILTERS: Record<ValidationType, (thresholds: ConfiguracionThresholds) => string> = {
  area: () => "i.area_id = $2",
  expiring: ({ expiry_alert_days }) =>
    `i.quantity_available > 0
     AND i.expiry_date IS NOT NULL AND i.expiry_date >= CURRENT_DATE
     AND i.expiry_date <= CURRENT_DATE + (COALESCE(
       i.expiry_alert_days,
       (SELECT p.expiry_alert_days FROM products p WHERE p.product_id = i.product_id),
       ${expiry_alert_days}
     ) || ' days')::interval`,
  expired: () =>
    "i.quantity_available > 0 AND i.expiry_date IS NOT NULL AND i.expiry_date < CURRENT_DATE",
  low_stock: ({ low_stock_threshold }) =>
    `i.quantity_available > 0
     AND i.quantity_available <= COALESCE(
       (SELECT p.low_stock_threshold FROM products p WHERE p.product_id = i.product_id),
       ${low_stock_threshold}
     )`,
};

function validationTransaction(client: PoolClient): ValidationTransaction {
  return {
    async insertValidation(type, areaId, notes, startedBy) {
      try {
        const { rows } = await client.query(
          `INSERT INTO inventory_validations (type, area_id, notes, started_by)
           VALUES ($1, $2, $3, $4)
           RETURNING validation_id`,
          [type, areaId, notes, startedBy]
        );
        return rows[0].validation_id;
      } catch (error) {
        // uq_inventory_validations_in_progress_{area,global}
        if ((error as { code?: string }).code === "23505") {
          throw new DomainError(
            "conflict",
            "Ya existe una validación en progreso de este tipo/área. Finalícela o cancélela antes de iniciar una nueva."
          );
        }
        throw error;
      }
    },

    async snapshotItems(validationId, type, areaId) {
      const thresholds = await getConfiguracionThresholds(client);
      await client.query(
        `INSERT INTO inventory_validation_items (validation_id, inventory_id, expected_quantity)
         SELECT $1, i.inventory_id, i.quantity_available
         FROM inventory i
         WHERE ${ITEM_FILTERS[type](thresholds)}`,
        type === "area" ? [validationId, areaId] : [validationId]
      );
    },

    async finishValidation(validationId, status) {
      const { rowCount } = await client.query(
        `UPDATE inventory_validations
         SET status = $1, completed_at = NOW()
         WHERE validation_id = $2 AND status = 'in_progress'`,
        [status, validationId]
      );
      return rowCount === 1;
    },

    async lockValidation(validationId) {
      const { rows } = await client.query(
        `SELECT validation_id, type, status, area_id, inventory_adjusted_at
         FROM inventory_validations WHERE validation_id = $1 FOR UPDATE`,
        [validationId]
      );
      if (rows.length === 0) return null;
      return {
        validationId: rows[0].validation_id,
        type: rows[0].type,
        status: rows[0].status,
        areaId: rows[0].area_id,
        adjustedAt: rows[0].inventory_adjusted_at,
      };
    },

    async lockItem(itemId, validationId) {
      const { rows } = await client.query(
        `SELECT validation_item_id, inventory_id, expected_quantity, status
         FROM inventory_validation_items
         WHERE validation_item_id = $1 AND validation_id = $2
         FOR UPDATE`,
        [itemId, validationId]
      );
      if (rows.length === 0) return null;
      return {
        itemId: rows[0].validation_item_id,
        inventoryId: rows[0].inventory_id,
        expectedQuantity: rows[0].expected_quantity,
        status: rows[0].status,
      };
    },

    async hasItemForLot(validationId, inventoryId) {
      const { rows } = await client.query(
        `SELECT 1 FROM inventory_validation_items WHERE validation_id = $1 AND inventory_id = $2`,
        [validationId, inventoryId]
      );
      return rows.length > 0;
    },

    async insertPendingItem(validationId, inventoryId, expectedQuantity, notes) {
      const { rows } = await client.query(
        `INSERT INTO inventory_validation_items (validation_id, inventory_id, expected_quantity, notes)
         VALUES ($1, $2, $3, $4)
         RETURNING validation_item_id`,
        [validationId, inventoryId, expectedQuantity, notes]
      );
      return rows[0].validation_item_id;
    },

    async insertAddedItem(validationId, inventoryId, quantity, notes, verifiedBy) {
      const { rows } = await client.query(
        `INSERT INTO inventory_validation_items (
          validation_id, inventory_id, expected_quantity, actual_quantity,
          status, notes, verified_by, verified_at
        ) VALUES ($1, $2, 0, $3, 'added', $4, $5, NOW())
        RETURNING validation_item_id`,
        [validationId, inventoryId, quantity, notes, verifiedBy]
      );
      return rows[0].validation_item_id;
    },

    async recordCount(itemId, count) {
      await client.query(
        `UPDATE inventory_validation_items
         SET actual_quantity = $1, actual_expiry_date = $2, status = $3, notes = $4,
             discrepancy_reason = $5, verified_by = $6, verified_at = NOW()
         WHERE validation_item_id = $7`,
        [
          count.actualQuantity,
          count.actualExpiryDate,
          count.status,
          count.notes,
          count.discrepancyReason,
          count.verifiedBy,
          itemId,
        ]
      );
    },

    async markItemMoved(itemId, notes, verifiedBy) {
      await client.query(
        `UPDATE inventory_validation_items
         SET actual_quantity = NULL, actual_expiry_date = NULL, status = 'moved',
             notes = $1, discrepancy_reason = NULL, verified_by = $2, verified_at = NOW()
         WHERE validation_item_id = $3`,
        [notes, verifiedBy, itemId]
      );
    },

    async markItemGone(itemId, notes, discrepancyReason, verifiedBy) {
      await client.query(
        `UPDATE inventory_validation_items
         SET actual_quantity = 0, status = 'not_found', notes = $1,
             discrepancy_reason = $2, verified_by = $3, verified_at = NOW()
         WHERE validation_item_id = $4`,
        [notes, discrepancyReason, verifiedBy, itemId]
      );
    },

    async lockLot(inventoryId) {
      const { rows } = await client.query(
        `SELECT inventory_id, area_id, quantity_available, expiry_date
         FROM inventory WHERE inventory_id = $1 FOR UPDATE`,
        [inventoryId]
      );
      if (rows.length === 0) return null;
      return {
        inventoryId: rows[0].inventory_id,
        areaId: rows[0].area_id,
        quantityAvailable: rows[0].quantity_available,
        expiryDate: rows[0].expiry_date,
      };
    },

    async productExists(productId) {
      const { rows } = await client.query(`SELECT 1 FROM products WHERE product_id = $1`, [
        productId,
      ]);
      return rows.length > 0;
    },

    async createLot(lot, areaId, createdBy) {
      const { rows } = await client.query(
        `INSERT INTO inventory (
          product_id, batch_number, expiry_date, quantity_available,
          area_id, purchase_price, sale_price, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING inventory_id`,
        [
          lot.productId,
          lot.batchNumber,
          lot.expiryDate,
          lot.quantity,
          areaId,
          lot.purchasePrice,
          lot.salePrice,
          createdBy,
        ]
      );
      return rows[0].inventory_id;
    },

    async findAreaName(areaId) {
      const { rows } = await client.query(`SELECT name FROM inventory_areas WHERE area_id = $1`, [
        areaId,
      ]);
      return rows[0]?.name ?? null;
    },

    async setLotArea(inventoryId, areaId) {
      await client.query(`UPDATE inventory SET area_id = $1 WHERE inventory_id = $2`, [
        areaId,
        inventoryId,
      ]);
    },

    async insertRelocation(movement) {
      await client.query(
        `INSERT INTO inventory_movements (
          source_inventory_id, destination_inventory_id, source_area_id,
          destination_area_id, quantity, reason, notes, moved_by
        ) VALUES ($1, $1, $2, $3, $4, 'reubicacion', $5, $6)`,
        [
          movement.inventoryId,
          movement.fromAreaId,
          movement.toAreaId,
          movement.quantity,
          movement.notes,
          movement.movedBy,
        ]
      );
    },

    // Los 'pending' quedan fuera: sin evidencia física no se ajusta nada.
    async itemsToAdjust(validationId) {
      const { rows } = await client.query(
        `SELECT vi.validation_item_id, vi.inventory_id, vi.actual_quantity,
                vi.actual_expiry_date, vi.status
         FROM inventory_validation_items vi
         LEFT JOIN inventory i ON i.inventory_id = vi.inventory_id
         WHERE vi.validation_id = $1
           AND vi.inventory_id IS NOT NULL
           AND (vi.status IN ('inconsistent', 'not_found')
                OR (vi.actual_expiry_date IS NOT NULL AND vi.actual_expiry_date IS DISTINCT FROM i.expiry_date))
         ORDER BY vi.validation_item_id
         FOR UPDATE OF vi`,
        [validationId]
      );
      return rows.map((row) => ({
        itemId: row.validation_item_id,
        inventoryId: row.inventory_id,
        status: row.status,
        actualQuantity: row.actual_quantity,
        actualExpiryDate: row.actual_expiry_date,
      }));
    },

    async applyLotAdjustment(inventoryId, change) {
      const sets: string[] = [];
      const values: unknown[] = [];
      if (change.quantity !== undefined) {
        values.push(change.quantity);
        sets.push(`quantity_available = $${values.length}`);
      }
      if (change.expiryDate !== undefined) {
        values.push(change.expiryDate);
        sets.push(`expiry_date = $${values.length}`, "expiry_is_approximate = FALSE");
      }
      values.push(inventoryId);
      await client.query(
        `UPDATE inventory SET ${sets.join(", ")} WHERE inventory_id = $${values.length}`,
        values
      );
    },

    async markAdjusted(validationId, adjustedBy) {
      await client.query(
        `UPDATE inventory_validations
         SET inventory_adjusted_at = NOW(), inventory_adjusted_by = $1
         WHERE validation_id = $2`,
        [adjustedBy, validationId]
      );
    },
  };
}

export const pgValidationUnitOfWork: ValidationUnitOfWork = {
  run: (work) => withTransaction((client) => work(validationTransaction(client))),
};
