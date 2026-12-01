// Raíz de composición: el único lugar que conecta los puertos del núcleo con
// sus adaptadores concretos.
import type { InventoryDeps } from "@/core/inventory/application/useCases";
import type { SalesDeps } from "@/core/sales/application/useCases";
import { logAudit } from "@/lib/audit";
import { pgInventoryUnitOfWork } from "./postgres/pgInventoryUnitOfWork";
import { pgSalesUnitOfWork } from "./postgres/pgSalesUnitOfWork";

export const salesDeps: SalesDeps = {
  uow: pgSalesUnitOfWork,
  audit: logAudit,
  now: () => new Date(),
};

export const inventoryDeps: InventoryDeps = {
  uow: pgInventoryUnitOfWork,
  audit: logAudit,
};
