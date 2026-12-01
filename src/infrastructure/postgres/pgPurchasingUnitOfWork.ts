import type { PoolClient } from "pg";
import type {
  PurchasingTransaction,
  PurchasingUnitOfWork,
} from "@/core/purchasing/application/ports";
import { withTransaction } from "./transaction";

function purchasingTransaction(client: PoolClient): PurchasingTransaction {
  return {
    async insertOrder(note, createdBy) {
      const { rows } = await client.query(
        `INSERT INTO orders (status, note, created_by)
         VALUES ('pendiente', $1, $2)
         RETURNING order_id`,
        [note, createdBy]
      );
      return rows[0].order_id;
    },

    async updateOrder(orderId, status, note) {
      const { rowCount } = await client.query(
        `UPDATE orders
         SET status = COALESCE($1, status), note = COALESCE($2, note)
         WHERE order_id = $3`,
        [status, note, orderId]
      );
      return rowCount === 1;
    },

    async setOrderProducts(orderId, productIds) {
      await client.query("DELETE FROM order_items WHERE order_id = $1", [orderId]);
      for (const productId of productIds) {
        await client.query(`INSERT INTO order_items (order_id, product_id) VALUES ($1, $2)`, [
          orderId,
          productId,
        ]);
      }
    },

    async deleteOrder(orderId) {
      await client.query("DELETE FROM order_items WHERE order_id = $1", [orderId]);
      const { rowCount } = await client.query("DELETE FROM orders WHERE order_id = $1", [orderId]);
      return rowCount === 1;
    },

    async insertExpense(expense, createdBy) {
      const { rows } = await client.query(
        `INSERT INTO expenses (category, amount, expense_date, description, order_id, created_by)
         VALUES ($1, $2, COALESCE($3, CURRENT_DATE), $4, $5, $6)
         RETURNING expense_id`,
        [
          expense.category,
          expense.amount,
          expense.expenseDate,
          expense.description,
          expense.orderId,
          createdBy,
        ]
      );
      return rows[0].expense_id;
    },

    async updateExpense(expenseId, patch) {
      const { rowCount } = await client.query(
        `UPDATE expenses
         SET category = COALESCE($1, category),
             amount = COALESCE($2, amount),
             expense_date = COALESCE($3, expense_date),
             description = COALESCE($4, description)
         WHERE expense_id = $5`,
        [patch.category, patch.amount, patch.expenseDate, patch.description, expenseId]
      );
      return rowCount === 1;
    },

    async deleteExpense(expenseId) {
      const { rowCount } = await client.query("DELETE FROM expenses WHERE expense_id = $1", [
        expenseId,
      ]);
      return rowCount === 1;
    },

    async supplierEmailInUse(email, exceptSupplierId) {
      const { rows } = await client.query(
        "SELECT 1 FROM suppliers WHERE email = $1 AND supplier_id IS DISTINCT FROM $2",
        [email, exceptSupplierId]
      );
      return rows.length > 0;
    },

    async insertSupplier(data) {
      const { rows } = await client.query(
        `INSERT INTO suppliers (name, contact_name, phone, email, address)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING supplier_id`,
        [data.name, data.contactName, data.phone, data.email, data.address]
      );
      return rows[0].supplier_id;
    },

    async updateSupplier(supplierId, data) {
      const { rowCount } = await client.query(
        `UPDATE suppliers
         SET name = $1, contact_name = $2, phone = $3, email = $4, address = $5
         WHERE supplier_id = $6`,
        [data.name, data.contactName, data.phone, data.email, data.address, supplierId]
      );
      return rowCount === 1;
    },

    async deleteSupplier(supplierId) {
      const { rowCount } = await client.query("DELETE FROM suppliers WHERE supplier_id = $1", [
        supplierId,
      ]);
      return rowCount === 1;
    },
  };
}

export const pgPurchasingUnitOfWork: PurchasingUnitOfWork = {
  run: (work) => withTransaction((client) => work(purchasingTransaction(client))),
};
