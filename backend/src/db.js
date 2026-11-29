const { Pool, types } = require("pg");

// Devolver las columnas DATE como texto "YYYY-MM-DD" (sin convertirlas a Date con zona horaria)
types.setTypeParser(1082, (valor) => valor);

// En producción (Neon, Render, etc.) se usa DATABASE_URL.
// En local o Docker se usan las variables DB_HOST, DB_USER, etc.
const config = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
    }
  : {
      host: process.env.DB_HOST || "localhost",
      port: process.env.DB_PORT || 5432,
      user: process.env.DB_USER || "barberia",
      password: process.env.DB_PASSWORD || "barberia123",
      database: process.env.DB_NAME || "barberia_db",
    };

const pool = new Pool(config);

module.exports = pool;
