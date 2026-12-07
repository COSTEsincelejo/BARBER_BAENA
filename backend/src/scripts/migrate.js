// Crea/actualiza las tablas en orden. Se puede correr varias veces sin duplicar datos.
// Uso: npm run migrate
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pool = require("../db");

const ARCHIVOS = [
  "schema.sql",
  "migrate_admin.sql",
  "migrate_agendamiento.sql",
  "migrate_clientes_reportes_nequi.sql",
  "migrate_horarios.sql",
  "seed_corte_barba.sql",
  "migrate_barberos.sql",
  "migrate_servicios_multiples.sql",
  "migrate_avisos.sql",
];

async function migrar() {
  for (const nombre of ARCHIVOS) {
    const sql = fs.readFileSync(path.join(__dirname, "..", "..", "db", nombre), "utf8");
    await pool.query(sql);
    console.log(`Aplicado: ${nombre}`);
  }
}

migrar()
  .catch((err) => {
    console.error("Error al aplicar migraciones:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
