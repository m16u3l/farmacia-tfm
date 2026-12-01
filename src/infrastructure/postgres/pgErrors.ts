import { DomainError } from "@/core/shared/domainError";

// Traduce una violación de FK de Postgres (23503) a un error de dominio. Con
// las FKs compuestas (tenant_id, col), referenciar un registro de otra farmacia
// también cae aquí: para quien lo intenta, ese registro "no existe".
export function foreignKeyError(error: unknown): DomainError | null {
  const { code, detail } = (error ?? {}) as { code?: string; detail?: string };
  if (code !== "23503") return null;
  if (detail?.includes("is still referenced")) {
    return new DomainError("conflict", "No se puede eliminar: el registro está en uso por otros registros");
  }
  return new DomainError("invalid", "Uno de los registros relacionados no existe");
}
