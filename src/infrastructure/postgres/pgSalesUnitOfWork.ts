import type { PoolClient } from "pg";
import { pool } from "@/config/db";
import type { SalesTransaction, SalesUnitOfWork } from "@/core/sales/application/ports";

function salesTransaction(client: PoolClient): SalesTransaction {
  return {
    async lockLot(inventoryId) {
      const { rows } = await client.query(
        `SELECT i.inventory_id, i.quantity_available, i.expiry_date, i.purchase_price,
                i.product_id, p.name AS product_name
         FROM inventory i
         JOIN products p ON p.product_id = i.product_id
         WHERE i.inventory_id = $1 FOR UPDATE OF i`,
        [inventoryId]
      );
      if (rows.length === 0) return null;
      const row = rows[0];
      return {
        inventoryId: row.inventory_id,
        productId: row.product_id,
        productName: row.product_name,
        quantityAvailable: row.quantity_available,
        expiryDate: row.expiry_date ? new Date(row.expiry_date) : null,
        purchasePrice: row.purchase_price,
      };
    },

    async findEarlierLot(productId, excludeInventoryIds, expiryDate) {
      const { rows } = await client.query(
        `SELECT i2.batch_number
         FROM inventory i2
         WHERE i2.product_id = $1
           AND i2.inventory_id <> ALL($2::int[])
           AND i2.quantity_available > 0
           AND i2.expiry_date IS NOT NULL
           AND i2.expiry_date >= CURRENT_DATE
           AND ($3::date IS NULL OR i2.expiry_date < $3::date)
         ORDER BY i2.expiry_date
         LIMIT 1`,
        [productId, excludeInventoryIds, expiryDate]
      );
      return rows.length > 0 ? { batchNumber: rows[0].batch_number } : null;
    },

    async findSale(saleId) {
      const { rows } = await client.query(`SELECT closure_id FROM sells WHERE sell_id = $1`, [
        saleId,
      ]);
      return rows.length > 0 ? { closureId: rows[0].closure_id } : null;
    },

    async insertSale(userId, paymentMethod) {
      const { rows } = await client.query(
        `INSERT INTO sells (user_id, payment_method, sell_date)
         VALUES ($1, $2, NOW()) RETURNING sell_id`,
        [userId, paymentMethod]
      );
      return rows[0].sell_id;
    },

    async updatePaymentMethod(saleId, paymentMethod) {
      await client.query(`UPDATE sells SET payment_method = $1 WHERE sell_id = $2`, [
        paymentMethod,
        saleId,
      ]);
    },

    async setTotal(saleId, total) {
      await client.query(`UPDATE sells SET total_amount = $1 WHERE sell_id = $2`, [total, saleId]);
    },

    async deleteSale(saleId) {
      await client.query(`DELETE FROM sells WHERE sell_id = $1`, [saleId]);
    },

    async itemsByLot(saleId) {
      const { rows } = await client.query(
        `SELECT inventory_id, SUM(quantity)::int AS quantity, MAX(unit_cost) AS unit_cost
         FROM sell_items WHERE sell_id = $1
         GROUP BY inventory_id`,
        [saleId]
      );
      return rows.map((row) => ({
        inventoryId: row.inventory_id,
        quantity: row.quantity,
        unitCost: row.unit_cost,
      }));
    },

    async insertItem(saleId, line, unitCost) {
      await client.query(
        `INSERT INTO sell_items (sell_id, inventory_id, quantity, unit_price, subtotal, unit_cost)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [saleId, line.inventoryId, line.quantity, line.unitPrice, line.subtotal, unitCost]
      );
    },

    async deleteItems(saleId) {
      await client.query(`DELETE FROM sell_items WHERE sell_id = $1`, [saleId]);
    },

    async adjustStock(inventoryId, delta) {
      await client.query(
        `UPDATE inventory SET quantity_available = quantity_available + $1
         WHERE inventory_id = $2`,
        [delta, inventoryId]
      );
    },

    // Mantiene al día el snapshot de un cierre cuando un admin edita/elimina
    // una venta que ya pertenece a él.
    async recalculateClosureTotals(closureId) {
      const totals = await client.query(
        `SELECT
           COUNT(*)::int AS sell_count,
           COALESCE(SUM(total_amount), 0) AS total_amount,
           COALESCE(SUM(total_amount) FILTER (WHERE payment_method = 'efectivo'), 0) AS total_efectivo,
           COALESCE(SUM(total_amount) FILTER (WHERE payment_method = 'qr_transferencia'), 0) AS total_qr_transferencia
         FROM sells WHERE closure_id = $1`,
        [closureId]
      );
      const { sell_count, total_amount, total_efectivo, total_qr_transferencia } = totals.rows[0];
      await client.query(
        `UPDATE cash_register_closures
         SET sell_count = $1, total_amount = $2, total_efectivo = $3, total_qr_transferencia = $4,
             cash_difference = counted_cash - $3
         WHERE closure_id = $5`,
        [sell_count, total_amount, total_efectivo, total_qr_transferencia, closureId]
      );
    },

    async lockPendingSales(userId) {
      const { rows } = await client.query(
        `SELECT sell_id, sell_date, total_amount, payment_method
         FROM sells
         WHERE user_id = $1 AND closure_id IS NULL
         FOR UPDATE`,
        [userId]
      );
      return rows.map((row) => ({
        saleId: row.sell_id,
        saleDate: row.sell_date,
        total: Number(row.total_amount),
        paymentMethod: row.payment_method,
      }));
    },

    async insertClosure(userId, summary, notes) {
      const { rows } = await client.query(
        `INSERT INTO cash_register_closures
          (user_id, period_start, period_end, sell_count, total_amount, total_efectivo,
           total_qr_transferencia, counted_cash, cash_difference, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING closure_id`,
        [
          userId,
          summary.periodStart,
          summary.periodEnd,
          summary.sellCount,
          summary.totalAmount,
          summary.totalEfectivo,
          summary.totalQr,
          summary.countedCash,
          summary.cashDifference,
          notes,
        ]
      );
      return rows[0].closure_id;
    },

    async assignSalesToClosure(closureId, saleIds) {
      await client.query(`UPDATE sells SET closure_id = $1 WHERE sell_id = ANY($2::int[])`, [
        closureId,
        saleIds,
      ]);
    },

    async cancelClosure(closureId, cancelledBy) {
      const { rowCount } = await client.query(
        `UPDATE cash_register_closures
         SET status = 'cancelled', cancelled_by = $1, cancelled_at = NOW()
         WHERE closure_id = $2 AND status = 'closed'`,
        [cancelledBy, closureId]
      );
      return rowCount === 1;
    },

    async releaseClosureSales(closureId) {
      await client.query(`UPDATE sells SET closure_id = NULL WHERE closure_id = $1`, [closureId]);
    },
  };
}

export const pgSalesUnitOfWork: SalesUnitOfWork = {
  async run(work) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(salesTransaction(client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
};
