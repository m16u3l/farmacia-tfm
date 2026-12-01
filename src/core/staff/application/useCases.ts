import type { Actor, AuditLog } from "../../shared/ports";
import {
  assertNewUserFields,
  assertValidPassword,
  DEFAULT_USER_ROLE,
  emailAlreadyRegistered,
  employeeNotFound,
  normalizeEmail,
  userNotFound,
  type EmployeeData,
} from "../domain/staff";
import type { PasswordHasher, StaffTransaction, StaffUnitOfWork } from "./ports";

export interface StaffDeps {
  uow: StaffUnitOfWork;
  audit: AuditLog;
  hashPassword: PasswordHasher;
}

async function assertEmployeeEmailFree(
  tx: StaffTransaction,
  email: string | null,
  exceptEmployeeId: number | null
) {
  if (email && (await tx.employeeEmailInUse(email, exceptEmployeeId))) throw emailAlreadyRegistered();
}

export async function createEmployee(deps: StaffDeps, data: EmployeeData): Promise<number> {
  return deps.uow.run(async (tx) => {
    await assertEmployeeEmailFree(tx, data.email, null);
    return tx.insertEmployee(data);
  });
}

export async function updateEmployee(deps: StaffDeps, employeeId: number, data: EmployeeData): Promise<void> {
  await deps.uow.run(async (tx) => {
    await assertEmployeeEmailFree(tx, data.email, employeeId);
    if (!(await tx.updateEmployee(employeeId, data))) throw employeeNotFound();
  });
}

export async function deleteEmployee(deps: StaffDeps, employeeId: number): Promise<void> {
  if (!(await deps.uow.run((tx) => tx.deleteEmployee(employeeId)))) throw employeeNotFound();
}

export interface UserCommand {
  firstName: string;
  lastName: string;
  email: string;
  password: string | null;
  role: string | null;
  isActive: boolean;
  employeeId: number | null;
}

export async function createUser(deps: StaffDeps, actor: Actor, cmd: UserCommand): Promise<number> {
  assertNewUserFields(cmd);
  const password = cmd.password as string;
  assertValidPassword(password);
  const data = {
    firstName: cmd.firstName,
    lastName: cmd.lastName,
    email: normalizeEmail(cmd.email),
    role: cmd.role || DEFAULT_USER_ROLE,
    isActive: true,
    employeeId: cmd.employeeId || null,
  };

  const passwordHash = await deps.hashPassword(password);
  const userId = await deps.uow.run((tx) => tx.insertUser(data, passwordHash));
  await deps.audit(actor.userId, "create", "user", userId, { email: data.email, role: data.role });
  return userId;
}

// La contraseña es opcional: si no llega se conserva la actual.
export async function updateUser(
  deps: StaffDeps,
  actor: Actor,
  userId: number,
  cmd: UserCommand
): Promise<void> {
  if (cmd.password) assertValidPassword(cmd.password);
  const data = {
    firstName: cmd.firstName,
    lastName: cmd.lastName,
    email: normalizeEmail(cmd.email),
    // Sin default al editar: un rol ausente no debe degradar al usuario.
    role: cmd.role as string,
    isActive: cmd.isActive,
    employeeId: cmd.employeeId || null,
  };

  const passwordHash = cmd.password ? await deps.hashPassword(cmd.password) : null;
  if (!(await deps.uow.run((tx) => tx.updateUser(userId, data, passwordHash)))) throw userNotFound();
  await deps.audit(actor.userId, "update", "user", userId, {
    email: data.email,
    role: data.role,
    is_active: data.isActive,
    password_changed: passwordHash !== null,
  });
}

export async function deleteUser(deps: StaffDeps, actor: Actor, userId: number): Promise<void> {
  if (!(await deps.uow.run((tx) => tx.deleteUser(userId)))) throw userNotFound();
  await deps.audit(actor.userId, "delete", "user", userId);
}
