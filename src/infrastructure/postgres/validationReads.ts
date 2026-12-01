import { pool } from "@/config/db";

// Lecturas que las rutas de validación devuelven tras un comando (misma forma
// que los ítems del GET de una validación).
const ITEM_SELECT = `SELECT
    vi.*,
    p.name as product_name,
    i.batch_number,
    i.expiry_date
  FROM inventory_validation_items vi
  LEFT JOIN inventory i ON vi.inventory_id = i.inventory_id
  LEFT JOIN products p ON i.product_id = p.product_id`;

export async function readValidation(validationId: number) {
  const { rows } = await pool.query(
    "SELECT * FROM inventory_validations WHERE validation_id = $1",
    [validationId]
  );
  return rows[0];
}

export async function readValidationItems(validationId: number) {
  const { rows } = await pool.query(
    `${ITEM_SELECT} WHERE vi.validation_id = $1 ORDER BY vi.validation_item_id`,
    [validationId]
  );
  return rows;
}

export async function readValidationItem(itemId: number) {
  const { rows } = await pool.query(`${ITEM_SELECT} WHERE vi.validation_item_id = $1`, [itemId]);
  return rows[0];
}
