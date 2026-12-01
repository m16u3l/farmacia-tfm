import { NextResponse } from "next/server";
import { DomainError, type DomainErrorKind } from "@/core/shared/domainError";
import type { Actor } from "@/core/shared/ports";
import type { AreaCommand } from "@/core/areas/application/useCases";
import type { ProductData } from "@/core/catalog/domain/product";
import type { LotData } from "@/core/inventory/domain/lot";
import type { SupplierData } from "@/core/purchasing/domain/purchasing";
import type { SaleLine } from "@/core/sales/domain/sale";
import type { UserCommand } from "@/core/staff/application/useCases";
import type { EmployeeData } from "@/core/staff/domain/staff";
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
export function errorResponse(error: unknown, fallbackMessage: string): NextResponse {
  const domainError = error instanceof DomainError ? error : foreignKeyError(error);
  if (domainError) {
    return NextResponse.json(
      { error: domainError.message, ...(domainError.code ? { [domainError.code]: true } : {}) },
      { status: STATUS_BY_KIND[domainError.kind] }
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

type Body = Record<string, unknown>;

export function toProductData(b: Body): ProductData {
  return {
    name: b.name as string,
    description: (b.description as string) ?? null,
    possibleUses: (b.possible_uses as string) ?? null,
    additionalInfo: (b.additional_info as string) ?? null,
    laboratory: (b.laboratory as string) ?? null,
    activeIngredient: (b.active_ingredient as string) ?? null,
    concentration: (b.concentration as string) ?? null,
    healthRegistry: (b.health_registry as string) ?? null,
    category: (b.category as string) ?? null,
    type: (b.type as string) ?? null,
    dosageForm: (b.dosage_form as string) ?? null,
    unit: (b.unit as string) ?? null,
    dosageInstructions: (b.dosage_instructions as string) ?? null,
    barcode: (b.barcode as string) ?? null,
    saleControl: (b.sale_control as string) ?? null,
    lowStockThreshold: (b.low_stock_threshold as number) ?? null,
    expiryAlertDays: (b.expiry_alert_days as number) ?? null,
    status: b.status as boolean,
  };
}

export function toSupplierData(b: Body): SupplierData {
  return {
    name: b.name as string,
    contactName: (b.contact_name as string) ?? null,
    phone: (b.phone as string) ?? null,
    email: (b.email as string) || null,
    address: (b.address as string) ?? null,
  };
}

export function toEmployeeData(b: Body): EmployeeData {
  return {
    firstName: b.first_name as string,
    lastName: b.last_name as string,
    email: (b.email as string) || null,
    phone: (b.phone as string) ?? null,
    role: (b.role as string) ?? null,
  };
}

export function toUserCommand(b: Body): UserCommand {
  return {
    firstName: b.first_name as string,
    lastName: b.last_name as string,
    email: b.email as string,
    password: (b.password as string) || null,
    role: (b.role as string) ?? null,
    isActive: b.is_active as boolean,
    employeeId: (b.employee_id as number) || null,
  };
}
