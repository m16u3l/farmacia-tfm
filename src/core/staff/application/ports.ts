import type { EmployeeData, UserData } from "../domain/staff";

export interface StaffTransaction {
  // ¿Otro empleado de la farmacia ya usa ese email?
  employeeEmailInUse(email: string, exceptEmployeeId: number | null): Promise<boolean>;
  insertEmployee(data: EmployeeData): Promise<number>;
  // false si no existe (o es de otra farmacia).
  updateEmployee(employeeId: number, data: EmployeeData): Promise<boolean>;
  deleteEmployee(employeeId: number): Promise<boolean>;
  // Los emails de usuario son únicos en todo el sistema: lanzan DomainError
  // "conflict" si el email ya está registrado.
  insertUser(data: UserData, passwordHash: string): Promise<number>;
  // passwordHash null conserva la contraseña actual.
  updateUser(userId: number, data: UserData, passwordHash: string | null): Promise<boolean>;
  deleteUser(userId: number): Promise<boolean>;
}

export interface StaffUnitOfWork {
  run<T>(work: (tx: StaffTransaction) => Promise<T>): Promise<T>;
}

export type PasswordHasher = (plain: string) => Promise<string>;
