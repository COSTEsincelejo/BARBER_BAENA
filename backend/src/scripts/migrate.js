// Aplica schema.sql y las migraciones en orden. Se puede correr varias veces sin duplicar datos.
// Uso: npm run migrate
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pool = require("../db");

const DB_DIR = path.join(__dirname, "..", "..", "db");

function archivosEnOrden() {
  const migraciones = fs
    .readdirSync(path.join(DB_DIR, "migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => path.join(DB_DIR, "migrations", f));
  return [path.join(DB_DIR, "schema.sql"), ...migraciones];
}

async function migrar() {
  for (const archivo of archivosEnOrden()) {
    const sql = fs.readFileSync(archivo, "utf8");
    await pool.query(sql);
    console.log(`Aplicado: ${path.basename(archivo)}`);
  }
}

migrar()
  .catch((err) => {
    console.error("Error al aplicar migraciones:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
