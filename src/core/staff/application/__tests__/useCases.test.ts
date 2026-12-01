import { DomainError } from "../../../shared/domainError";
import type { EmployeeData, UserData } from "../../domain/staff";
import type { StaffTransaction } from "../ports";
import {
  createEmployee,
  createUser,
  deleteUser,
  updateEmployee,
  updateUser,
  type StaffDeps,
  type UserCommand,
} from "../useCases";

function setup() {
  const employees = new Map<number, EmployeeData>();
  const users = new Map<number, UserData & { passwordHash: string }>();
  const audit = jest.fn().mockResolvedValue(undefined);
  let nextId = 1;
  const tx: StaffTransaction = {
    async employeeEmailInUse(email, exceptId) {
      return [...employees].some(([id, e]) => e.email === email && id !== exceptId);
    },
    async insertEmployee(data) {
      const id = nextId++;
      employees.set(id, data);
      return id;
    },
    async updateEmployee(id, data) {
      if (!employees.has(id)) return false;
      employees.set(id, data);
      return true;
    },
    async deleteEmployee(id) {
      return employees.delete(id);
    },
    async insertUser(data, passwordHash) {
      if ([...users.values()].some((u) => u.email === data.email)) {
        throw new DomainError("conflict", "Ese correo ya está registrado");
      }
      const id = nextId++;
      users.set(id, { ...data, passwordHash });
      return id;
    },
    async updateUser(id, data, passwordHash) {
      const user = users.get(id);
      if (!user) return false;
      users.set(id, { ...data, passwordHash: passwordHash ?? user.passwordHash });
      return true;
    },
    async deleteUser(id) {
      return users.delete(id);
    },
  };
  const deps: StaffDeps = {
    uow: { run: (work) => work(tx) },
    audit,
    hashPassword: async (plain) => `hash(${plain})`,
  };
  return { deps, employees, users, audit };
}

const actor = { userId: 1, role: "admin" };
const user = (overrides: Partial<UserCommand> = {}): UserCommand => ({
  firstName: "Ana",
  lastName: "Paz",
  email: "  Ana@Farmacia.BO ",
  password: "secreta123",
  role: null,
  isActive: true,
  employeeId: null,
  ...overrides,
});

async function domainError(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    return error as DomainError;
  }
  throw new Error("se esperaba un DomainError");
}

describe("empleados", () => {
  it("no repite email dentro de la farmacia", async () => {
    const { deps } = setup();
    const data = { firstName: "A", lastName: "B", email: "a@b.bo", phone: null, role: null };
    const id = await createEmployee(deps, data);
    expect((await domainError(createEmployee(deps, data))).message).toBe(
      "El correo electrónico ya está registrado"
    );
    await updateEmployee(deps, id, { ...data, phone: "777" });
    expect((await domainError(updateEmployee(deps, 99, { ...data, email: null }))).kind).toBe("not_found");
  });
});

describe("usuarios", () => {
  it("crea con email normalizado, rol por defecto y contraseña hasheada", async () => {
    const { deps, users, audit } = setup();
    const id = await createUser(deps, actor, user());
    expect(users.get(id)).toMatchObject({ email: "ana@farmacia.bo", role: "cajero", passwordHash: "hash(secreta123)" });
    expect(audit).toHaveBeenCalledWith(1, "create", "user", id, { email: "ana@farmacia.bo", role: "cajero" });
  });

  it("valida campos obligatorios y largo de contraseña", async () => {
    const { deps } = setup();
    expect((await domainError(createUser(deps, actor, user({ password: null })))).kind).toBe("invalid");
    expect((await domainError(createUser(deps, actor, user({ password: "corta" })))).message).toBe(
      "La contraseña debe tener al menos 8 caracteres"
    );
  });

  it("al editar normaliza el email (si no, el usuario no podría entrar) y conserva la contraseña", async () => {
    const { deps, users, audit } = setup();
    const id = await createUser(deps, actor, user());
    await updateUser(deps, actor, id, user({ email: "ANA@farmacia.bo", password: null, role: "admin" }));
    expect(users.get(id)).toMatchObject({ email: "ana@farmacia.bo", role: "admin", passwordHash: "hash(secreta123)" });
    expect(audit).toHaveBeenLastCalledWith(1, "update", "user", id, {
      email: "ana@farmacia.bo",
      role: "admin",
      is_active: true,
      password_changed: false,
    });
  });

  it("rechaza emails repetidos y usuarios inexistentes", async () => {
    const { deps } = setup();
    await createUser(deps, actor, user());
    expect((await domainError(createUser(deps, actor, user()))).kind).toBe("conflict");
    expect((await domainError(updateUser(deps, actor, 99, user({ password: null })))).kind).toBe("not_found");
    expect((await domainError(deleteUser(deps, actor, 99))).kind).toBe("not_found");
  });
});
