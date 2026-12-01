import { DomainError } from "../../shared/domainError";

export interface EmployeeData {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  role: string | null;
}

export interface UserData {
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  isActive: boolean;
  employeeId: number | null;
}

export const DEFAULT_USER_ROLE = "cajero";
const MIN_PASSWORD_LENGTH = 8;

export function employeeNotFound(): DomainError {
  return new DomainError("not_found", "Empleado no encontrado");
}

export function userNotFound(): DomainError {
  return new DomainError("not_found", "Usuario no encontrado");
}

export function emailAlreadyRegistered(): DomainError {
  return new DomainError("invalid", "El correo electrónico ya está registrado");
}

// El login busca el email normalizado: guardarlo de otra forma deja al usuario
// sin poder entrar.
export function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

export function assertNewUserFields(fields: {
  firstName: unknown;
  lastName: unknown;
  email: unknown;
  password: unknown;
}): void {
  if (!fields.firstName || !fields.lastName || !fields.email || !fields.password) {
    throw new DomainError("invalid", "Nombre, apellido, correo y contraseña son obligatorios");
  }
}

export function assertValidPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new DomainError(
      "invalid",
      `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`
    );
  }
}
