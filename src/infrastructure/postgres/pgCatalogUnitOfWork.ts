import type { PoolClient } from "pg";
import type { CatalogTransaction, CatalogUnitOfWork } from "@/core/catalog/application/ports";
import { productInUse, type ProductData } from "@/core/catalog/domain/product";
import { withTransaction } from "./transaction";

function productValues(data: ProductData) {
  return [
    data.name,
    data.description,
    data.possibleUses,
    data.additionalInfo,
    data.laboratory,
    data.activeIngredient,
    data.concentration,
    data.healthRegistry,
    data.category,
    data.type,
    data.dosageForm,
    data.unit,
    data.dosageInstructions,
    data.barcode,
    data.saleControl,
    data.lowStockThreshold,
    data.expiryAlertDays,
    data.status,
  ];
}

function catalogTransaction(client: PoolClient): CatalogTransaction {
  return {
    async insertProduct(data, createdBy) {
      const { rows } = await client.query(
        `INSERT INTO products (name, description, possible_uses, additional_info, laboratory,
           active_ingredient, concentration, health_registry, category, type, dosage_form, unit,
           dosage_instructions, barcode, sale_control, low_stock_threshold, expiry_alert_days,
           status, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
         RETURNING product_id`,
        [...productValues(data), createdBy]
      );
      return rows[0].product_id;
    },

    async updateProduct(productId, data) {
      const { rowCount } = await client.query(
        `UPDATE products
         SET name = $1, description = $2, possible_uses = $3, additional_info = $4, laboratory = $5,
             active_ingredient = $6, concentration = $7, health_registry = $8, category = $9,
             type = $10, dosage_form = $11, unit = $12, dosage_instructions = $13, barcode = $14,
             sale_control = $15, low_stock_threshold = $16, expiry_alert_days = $17, status = $18
         WHERE product_id = $19`,
        [...productValues(data), productId]
      );
      return rowCount === 1;
    },

    async setThresholds(productId, thresholds) {
      const { rowCount } = await client.query(
        `UPDATE products SET low_stock_threshold = $1, expiry_alert_days = $2 WHERE product_id = $3`,
        [thresholds.lowStockThreshold, thresholds.expiryAlertDays, productId]
      );
      return rowCount === 1;
    },

    async deleteProduct(productId) {
      try {
        const { rowCount } = await client.query("DELETE FROM products WHERE product_id = $1", [
          productId,
        ]);
        return rowCount === 1;
      } catch (error) {
        // FK RESTRICT desde inventory / order_items
        if ((error as { code?: string }).code === "23503") throw productInUse();
        throw error;
      }
    },
  };
}

export const pgCatalogUnitOfWork: CatalogUnitOfWork = {
  run: (work) => withTransaction((client) => work(catalogTransaction(client))),
};
