const { Pool, types } = require("pg");

// Las columnas DATE se devuelven como texto "YYYY-MM-DD", sin convertirlas a
// fecha con hora y zona horaria (eso corría el día al mostrarlo en Colombia).
types.setTypeParser(1082, (valor) => valor);

// Neon / Render / Railway suelen dar DATABASE_URL
const connectionString = process.env.DATABASE_URL;

const pool = connectionString
  ? new Pool({
      connectionString,
      ssl:
        process.env.DB_SSL === "false"
          ? false
          : { rejectUnauthorized: false },
    })
  : new Pool({
      host: process.env.DB_HOST || "localhost",
      port: process.env.DB_PORT || 5432,
      user: process.env.DB_USER || "barberia",
      password: process.env.DB_PASSWORD || "barberia123",
      database: process.env.DB_NAME || "barberia_db",
    });

module.exports = pool;
