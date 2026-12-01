import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/config/db";
import { getSessionFromRequest } from "@/lib/auth";
import { createProduct } from "@/core/catalog/application/useCases";
import { catalogDeps } from "@/infrastructure/container";
import { errorResponse, toActor, toProductData } from "@/infrastructure/http/apiAdapter";

export async function GET() {
  try {
    const { rows } = await pool.query("SELECT * FROM products ORDER BY product_id DESC");
    return NextResponse.json(rows);
  } catch (error) {
    return errorResponse(error, "Error al obtener los productos");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const session = await getSessionFromRequest(request);
    const productId = await createProduct(catalogDeps, toActor(session), toProductData(body));
    const { rows } = await pool.query("SELECT * FROM products WHERE product_id = $1", [productId]);
    return NextResponse.json(rows[0]);
  } catch (error) {
    return errorResponse(error, "Error al crear el producto");
  }
}
