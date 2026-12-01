// Da de alta una farmacia (tenant) con su configuración, el área obligatoria
// "Por clasificar" y su primer usuario admin, todo en una transacción.
//
// Uso:
//   pnpm tenant:create "<nombre farmacia>" <email admin> <contraseña> "<nombre>" "<apellido>"
//
// Usa DB_CONNECTION (.env.local): revisa que apunte a la base correcta.
import bcrypt from "bcryptjs";
import pg from "pg";

const [name, rawEmail, password, firstName, lastName] = process.argv.slice(2);
if (!name || !rawEmail || !password || !firstName || !lastName) {
  console.error(
    'Uso: pnpm tenant:create "<nombre farmacia>" <email admin> <contraseña> "<nombre>" "<apellido>"'
  );
  process.exit(1);
}
if (password.length < 8) {
  console.error("La contraseña debe tener al menos 8 caracteres.");
  process.exit(1);
}
const email = rawEmail.toLowerCase().trim();

const connectionString = process.env.DB_CONNECTION;
if (!connectionString) {
  console.error("DB_CONNECTION no está definido.");
  process.exit(1);
}
const { hostname } = new URL(connectionString);
const isLocal = ["localhost", "127.0.0.1", "::1"].includes(hostname);
console.log(`Base de datos destino: ${hostname}`);

const client = new pg.Client({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});
await client.connect();
try {
  await client.query("BEGIN");
  const {
    rows: [{ tenant_id }],
  } = await client.query("INSERT INTO tenants (name) VALUES ($1) RETURNING tenant_id", [name]);
  // tenant_id explícito: no depende del default de la columna.
  await client.query("INSERT INTO configuracion (tenant_id) VALUES ($1)", [tenant_id]);
  await client.query(
    `INSERT INTO inventory_areas (tenant_id, name, type, parent_area_id)
     VALUES ($1, 'Por clasificar', 'otro', NULL)`,
    [tenant_id]
  );
  await client.query(
    `INSERT INTO users (tenant_id, first_name, last_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, $5, 'admin')`,
    [tenant_id, firstName, lastName, email, await bcrypt.hash(password, 10)]
  );
  await client.query("COMMIT");
  console.log(`Farmacia "${name}" creada (tenant_id ${tenant_id}). Admin: ${email}`);
} catch (error) {
  await client.query("ROLLBACK");
  console.error(
    error.code === "23505" ? `Ya existe un usuario con el email ${email}.` : error.message
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
