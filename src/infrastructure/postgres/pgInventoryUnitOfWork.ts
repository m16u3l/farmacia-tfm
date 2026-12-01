import type { PoolClient } from "pg";
import type { InventoryTransaction, InventoryUnitOfWork } from "@/core/inventory/application/ports";
import { withTransaction } from "./transaction";

function inventoryTransaction(client: PoolClient): InventoryTransaction {
  return {
    async insertLot(data, createdBy) {
      const { rows } = await client.query(
        `INSERT INTO inventory (
          product_id, batch_number, expiry_date, expiry_alert_days, quantity_available,
          area_id, purchase_price, sale_price, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING inventory_id`,
        [
          data.productId,
          data.batchNumber,
          data.expiryDate,
          data.expiryAlertDays,
          data.quantityAvailable,
          data.areaId,
          data.purchasePrice,
          data.salePrice,
          createdBy,
        ]
      );
      return rows[0].inventory_id;
    },

    async updateLot(inventoryId, data) {
      const { rowCount } = await client.query(
        `UPDATE inventory
         SET product_id = $1, batch_number = $2, expiry_date = $3,
             expiry_alert_days = $4, quantity_available = $5, area_id = $6,
             purchase_price = $7, sale_price = $8, expiry_is_approximate = FALSE
         WHERE inventory_id = $9`,
        [
          data.productId,
          data.batchNumber,
          data.expiryDate,
          data.expiryAlertDays,
          data.quantityAvailable,
          data.areaId,
          data.purchasePrice,
          data.salePrice,
          inventoryId,
        ]
      );
      return rowCount === 1;
    },

    async deleteLot(inventoryId) {
      const { rowCount } = await client.query("DELETE FROM inventory WHERE inventory_id = $1", [
        inventoryId,
      ]);
      return rowCount === 1;
    },

    async lockLot(inventoryId) {
      const { rows } = await client.query(
        `SELECT inventory_id, area_id, quantity_available
         FROM inventory WHERE inventory_id = $1 FOR UPDATE`,
        [inventoryId]
      );
      if (rows.length === 0) return null;
      return {
        inventoryId: rows[0].inventory_id,
        areaId: rows[0].area_id,
        quantityAvailable: rows[0].quantity_available,
      };
    },

    async isActiveArea(areaId) {
      const { rows } = await client.query(
        `SELECT 1 FROM inventory_areas WHERE area_id = $1 AND is_active = TRUE`,
        [areaId]
      );
      return rows.length > 0;
    },

    async findSameBatchInArea(sourceId, areaId) {
      const { rows } = await client.query(
        `SELECT d.inventory_id
         FROM inventory d
         JOIN inventory s ON s.inventory_id = $1
         WHERE d.product_id = s.product_id AND d.area_id = $2
           AND d.batch_number IS NOT DISTINCT FROM s.batch_number
           AND d.expiry_date IS NOT DISTINCT FROM s.expiry_date
           AND d.inventory_id <> s.inventory_id`,
        [sourceId, areaId]
      );
      return rows[0]?.inventory_id ?? null;
    },

    async splitLot(sourceId, areaId, quantity) {
      const { rows } = await client.query(
        `INSERT INTO inventory (
          product_id, batch_number, expiry_date, expiry_is_approximate,
          quantity_available, area_id, purchase_price, sale_price, created_by
        )
        SELECT product_id, batch_number, expiry_date, expiry_is_approximate,
               $2, $3, purchase_price, sale_price, created_by
        FROM inventory WHERE inventory_id = $1
        RETURNING inventory_id`,
        [sourceId, quantity, areaId]
      );
      return rows[0].inventory_id;
    },

    async adjustQuantity(inventoryId, delta) {
      await client.query(
        `UPDATE inventory SET quantity_available = quantity_available + $1 WHERE inventory_id = $2`,
        [delta, inventoryId]
      );
    },

    async insertMovement(movement) {
      const { rows } = await client.query(
        `INSERT INTO inventory_movements (
          source_inventory_id, destination_inventory_id, source_area_id,
          destination_area_id, quantity, reason, notes, moved_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING movement_id`,
        [
          movement.sourceInventoryId,
          movement.destinationInventoryId,
          movement.sourceAreaId,
          movement.destinationAreaId,
          movement.quantity,
          movement.reason,
          movement.notes,
          movement.movedBy,
        ]
      );
      return rows[0].movement_id;
    },
  };
}

export const pgInventoryUnitOfWork: InventoryUnitOfWork = {
  run: (work) => withTransaction((client) => work(inventoryTransaction(client))),
};
