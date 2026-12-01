// Quién ejecuta un caso de uso. La farmacia (tenant) no aparece aquí a propósito:
// el aislamiento lo garantiza la infraestructura (RLS, ver src/config/db.ts).
export interface Actor {
  userId: number | null;
  role: string | null;
}

export type AuditAction = "create" | "update" | "delete" | "login";

// Nunca debe lanzar: un fallo al auditar no rompe la operación auditada.
export type AuditLog = (
  userId: number | null,
  action: AuditAction,
  entityType: string,
  entityId: number | string | null,
  details?: Record<string, unknown>
) => Promise<void>;
