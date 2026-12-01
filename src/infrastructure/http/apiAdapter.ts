import { NextResponse } from "next/server";
import { DomainError, type DomainErrorKind } from "@/core/shared/domainError";
import type { Actor } from "@/core/shared/ports";
import type { SaleLine } from "@/core/sales/domain/sale";
import type { SessionPayload } from "@/lib/auth";

const STATUS_BY_KIND: Record<DomainErrorKind, number> = {
  invalid: 400,
  not_found: 404,
  conflict: 409,
  forbidden: 403,
};

export function toActor(session: SessionPayload | null): Actor {
  return { userId: session?.userId ?? null, role: session?.role ?? null };
}

// Reglas de negocio → 4xx con su mensaje; cualquier otro error → 500 genérico.
export function errorResponse(error: unknown, fallbackMessage: string): NextResponse {
  if (error instanceof DomainError) {
    return NextResponse.json(
      { error: error.message, ...(error.code ? { [error.code]: true } : {}) },
      { status: STATUS_BY_KIND[error.kind] }
    );
  }
  console.error(fallbackMessage, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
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
