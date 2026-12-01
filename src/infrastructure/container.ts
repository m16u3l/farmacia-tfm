// Raíz de composición: el único lugar que conecta los puertos del núcleo con
// sus adaptadores concretos.
import type { AreasDeps } from "@/core/areas/application/useCases";
import type { InventoryDeps } from "@/core/inventory/application/useCases";
import type { PurchasingDeps } from "@/core/purchasing/application/useCases";
import type { SalesDeps } from "@/core/sales/application/useCases";
import type { ValidationDeps } from "@/core/validations/application/useCases";
import { logAudit } from "@/lib/audit";
import { pgAreasUnitOfWork } from "./postgres/pgAreasUnitOfWork";
import { pgInventoryUnitOfWork } from "./postgres/pgInventoryUnitOfWork";
import { pgPurchasingUnitOfWork } from "./postgres/pgPurchasingUnitOfWork";
import { pgSalesUnitOfWork } from "./postgres/pgSalesUnitOfWork";
import { pgValidationUnitOfWork } from "./postgres/pgValidationUnitOfWork";

export const salesDeps: SalesDeps = {
  uow: pgSalesUnitOfWork,
  audit: logAudit,
  now: () => new Date(),
};

export const inventoryDeps: InventoryDeps = {
  uow: pgInventoryUnitOfWork,
  audit: logAudit,
};

export const validationDeps: ValidationDeps = {
  uow: pgValidationUnitOfWork,
  audit: logAudit,
};

export const areasDeps: AreasDeps = {
  uow: pgAreasUnitOfWork,
  audit: logAudit,
};

export const purchasingDeps: PurchasingDeps = {
  uow: pgPurchasingUnitOfWork,
  audit: logAudit,
};
