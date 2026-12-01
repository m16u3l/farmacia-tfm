import { NextResponse } from "next/server";
import { DomainError, type DomainErrorKind } from "@/core/shared/domainError";
import type { Actor } from "@/core/shared/ports";
import type { AreaCommand } from "@/core/areas/application/useCases";
import type { LotData } from "@/core/inventory/domain/lot";
import type { SaleLine } from "@/core/sales/domain/sale";
import type { SessionPayload } from "@/lib/auth";
import { foreignKeyError } from "@/infrastructure/postgres/pgErrors";

const STATUS_BY_KIND: Record<DomainErrorKind, number> = {
  invalid: 400,
  not_found: 404,
  conflict: 409,
  forbidden: 403,
};

export function toActor(session: SessionPayload | null): Actor {
  return { userId: session?.userId ?? null, role: session?.role ?? null };
}

// Reglas de negocio (y violaciones de FK) → 4xx con su mensaje; cualquier
// otro error → 500 genérico.
export function errorResponse(
  error: unknown,
  fallbackMessage: string,
  headers?: HeadersInit
): NextResponse {
  const domainError = error instanceof DomainError ? error : foreignKeyError(error);
  if (domainError) {
    return NextResponse.json(
      { error: domainError.message, ...(domainError.code ? { [domainError.code]: true } : {}) },
      { status: STATUS_BY_KIND[domainError.kind], headers }
    );
  }
  console.error(fallbackMessage, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500, headers });
}

export function toSaleLines(
  items: { inventory_id: number; quantity: number; unit_price: number; subtotal: number }[]
): SaleLine[] {
  return items.map((item) => ({
    inventoryId: item.inventory_id,
    quantity: item.quantity,
    unitPrice: item.unit_price,
    subtotal: item.subtotal,
  }));
}

export function toLotData(body: {
  product_id: number;
  batch_number: string | null;
  expiry_date: string | null;
  expiry_alert_days?: number | null;
  quantity_available: number;
  area_id: number | null;
  purchase_price: number;
  sale_price: number;
}): LotData {
  return {
    productId: body.product_id,
    batchNumber: body.batch_number,
    expiryDate: body.expiry_date,
    expiryAlertDays: body.expiry_alert_days ?? null,
    quantityAvailable: body.quantity_available,
    areaId: body.area_id,
    purchasePrice: body.purchase_price,
    salePrice: body.sale_price,
  };
}

export function toAreaCommand(body: {
  name?: unknown;
  type?: AreaCommand["type"];
  parent_area_id?: number | null;
  is_active?: boolean | null;
}): AreaCommand {
  return {
    name: body.name,
    type: body.type ?? null,
    parentAreaId: body.parent_area_id ?? null,
    isActive: body.is_active ?? null,
  };
}
