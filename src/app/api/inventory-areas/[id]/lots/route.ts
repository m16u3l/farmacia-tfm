import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";

/**
 * Lotes con existencias de un área y de todo su subárbol. El diálogo del mapa
 * alterna "solo aquí / incluir sub-áreas" en cliente sobre esta misma
 * respuesta, así que la consulta trae el subárbol completo de una vez.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  const areaId = Number(params.id);

  if (!Number.isInteger(areaId)) {
    return NextResponse.json({ error: "Área inválida" }, { status: 400 });
  }

  try {
    const client = await pool.connect();
    try {
      const area = await client.query(
        `SELECT 1 FROM inventory_areas WHERE area_id = $1`,
        [areaId]
      );

      if (area.rows.length === 0) {
        return NextResponse.json(
          { error: "Área de inventario no encontrada" },
          { status: 404 }
        );
      }

      // full_path arranca en el área consultada, no en la raíz del almacén:
      // dentro del diálogo interesa la ruta relativa ("Estante A › Apartado 1").
      const result = await client.query(
        `WITH RECURSIVE subtree AS (
          SELECT area_id, name::text AS full_path
          FROM inventory_areas
          WHERE area_id = $1
          UNION ALL
          SELECT a.area_id, s.full_path || ' › ' || a.name
          FROM inventory_areas a
          JOIN subtree s ON a.parent_area_id = s.area_id
        )
        SELECT
          i.inventory_id,
          i.product_id,
          i.batch_number,
          i.expiry_date,
          i.expiry_alert_days,
          i.quantity_available,
          i.area_id,
          i.purchase_price,
          i.sale_price,
          p.name AS product_name,
          p.low_stock_threshold AS product_low_stock_threshold,
          p.expiry_alert_days AS product_expiry_alert_days,
          a.name AS area_name,
          s.full_path AS area_full_path
        FROM inventory i
        JOIN subtree s ON s.area_id = i.area_id
        JOIN inventory_areas a ON a.area_id = i.area_id
        JOIN products p ON p.product_id = i.product_id
        WHERE i.quantity_available > 0
        ORDER BY p.name, i.expiry_date NULLS LAST`,
        [areaId]
      );

      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error fetching area lots:", error);
    return NextResponse.json(
      { error: "Error al obtener los lotes del área" },
      { status: 500 }
    );
  }
}
