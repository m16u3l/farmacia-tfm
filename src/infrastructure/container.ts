// Raíz de composición: el único lugar que conecta los puertos del núcleo con
// sus adaptadores concretos.
import type { SalesDeps } from "@/core/sales/application/useCases";
import { logAudit } from "@/lib/audit";
import { pgSalesUnitOfWork } from "./postgres/pgSalesUnitOfWork";

export const salesDeps: SalesDeps = {
  uow: pgSalesUnitOfWork,
  audit: logAudit,
  now: () => new Date(),
};
