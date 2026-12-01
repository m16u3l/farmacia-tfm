export type DomainErrorKind = "invalid" | "not_found" | "conflict" | "forbidden";

// Error de regla de negocio. El adaptador HTTP traduce `kind` a un status y
// expone `code` como flag para el cliente (p. ej. fefo_conflict).
export class DomainError extends Error {
  constructor(
    readonly kind: DomainErrorKind,
    message: string,
    readonly code?: string
  ) {
    super(message);
    this.name = "DomainError";
  }
}
