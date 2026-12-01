import type { PoolClient } from "pg";
import { DomainError } from "@/core/shared/domainError";
import type { StaffTransaction, StaffUnitOfWork } from "@/core/staff/application/ports";
import { withTransaction } from "./transaction";

// users_email_key: el email de usuario es único en todo el sistema (identifica
// la farmacia en el login).
async function uniqueUserEmail<T>(query: Promise<T>): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw new DomainError("conflict", "Ese correo ya está registrado");
    }
    throw error;
  }
}

function staffTransaction(client: PoolClient): StaffTransaction {
  return {
    async employeeEmailInUse(email, exceptEmployeeId) {
      const { rows } = await client.query(
        "SELECT 1 FROM employees WHERE email = $1 AND employee_id IS DISTINCT FROM $2",
        [email, exceptEmployeeId]
      );
      return rows.length > 0;
    },

    async insertEmployee(data) {
      const { rows } = await client.query(
        `INSERT INTO employees (first_name, last_name, email, phone, role)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING employee_id`,
        [data.firstName, data.lastName, data.email, data.phone, data.role]
      );
      return rows[0].employee_id;
    },

    async updateEmployee(employeeId, data) {
      const { rowCount } = await client.query(
        `UPDATE employees
         SET first_name = $1, last_name = $2, email = $3, phone = $4, role = $5
         WHERE employee_id = $6`,
        [data.firstName, data.lastName, data.email, data.phone, data.role, employeeId]
      );
      return rowCount === 1;
    },

    async deleteEmployee(employeeId) {
      const { rowCount } = await client.query("DELETE FROM employees WHERE employee_id = $1", [
        employeeId,
      ]);
      return rowCount === 1;
    },

    async insertUser(data, passwordHash) {
      const { rows } = await uniqueUserEmail(
        client.query(
          `INSERT INTO users (first_name, last_name, email, password_hash, role, employee_id)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id`,
          [data.firstName, data.lastName, data.email, passwordHash, data.role, data.employeeId]
        )
      );
      return rows[0].id;
    },

    async updateUser(userId, data, passwordHash) {
      const { rowCount } = await uniqueUserEmail(
        client.query(
          `UPDATE users SET first_name = $1, last_name = $2, email = $3, role = $4,
             is_active = $5, employee_id = $6, password_hash = COALESCE($7, password_hash)
           WHERE id = $8`,
          [
            data.firstName,
            data.lastName,
            data.email,
            data.role,
            data.isActive,
            data.employeeId,
            passwordHash,
            userId,
          ]
        )
      );
      return rowCount === 1;
    },

    async deleteUser(userId) {
      const { rowCount } = await client.query("DELETE FROM users WHERE id = $1", [userId]);
      return rowCount === 1;
    },
  };
}

export const pgStaffUnitOfWork: StaffUnitOfWork = {
  run: (work) => withTransaction((client) => work(staffTransaction(client))),
};
