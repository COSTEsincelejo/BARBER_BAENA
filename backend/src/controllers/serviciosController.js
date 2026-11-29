const pool = require("../db");

// Listar todos los servicios activos (usados para armar la cotización)
async function listar(req, res) {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM servicios WHERE activo = TRUE ORDER BY nombre"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al listar servicios" });
  }
}

// Crear un nuevo servicio
async function crear(req, res) {
  const { nombre, precio, duracion_min } = req.body;
  if (!nombre || precio == null) {
    return res.status(400).json({ error: "nombre y precio son requeridos" });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO servicios (nombre, precio, duracion_min) VALUES ($1, $2, $3) RETURNING *`,
      [nombre, precio, duracion_min || 30]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al crear servicio" });
  }
}

/** @deprecated Preferir POST /api/cotizaciones/preview o POST /api/cotizaciones */
async function cotizar(req, res) {
  const { servicio_ids } = req.body;
  if (!Array.isArray(servicio_ids) || servicio_ids.length === 0) {
    return res.status(400).json({ error: "servicio_ids debe ser un arreglo no vacío" });
  }
  try {
    const { rows } = await pool.query(
      `SELECT * FROM servicios WHERE id = ANY($1::int[]) AND activo = TRUE`,
      [servicio_ids]
    );
    const total = rows.reduce((acc, s) => acc + Number(s.precio), 0);
    const duracion_total = rows.reduce((acc, s) => acc + Number(s.duracion_min), 0);
    res.json({ servicios: rows, total, duracion_total });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al calcular la cotización" });
  }
}

// Actualizar precio y/o duración de un servicio (solo admin)
async function actualizar(req, res) {
  const id = Number(req.params.id);
  const { precio, duracion_min } = req.body || {};
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id inválido" });
  }

  const campos = [];
  const valores = [];
  if (precio !== undefined) {
    const p = Number(precio);
    if (!Number.isInteger(p) || p < 1000 || p > 1000000) {
      return res.status(400).json({ error: "El precio debe ser un número entero entre 1.000 y 1.000.000" });
    }
    valores.push(p);
    campos.push(`precio = $${valores.length}`);
  }
  if (duracion_min !== undefined) {
    const d = Number(duracion_min);
    if (!Number.isInteger(d) || d < 5 || d > 240) {
      return res.status(400).json({ error: "La duración debe estar entre 5 y 240 minutos" });
    }
    valores.push(d);
    campos.push(`duracion_min = $${valores.length}`);
  }
  if (campos.length === 0) {
    return res.status(400).json({ error: "Envía precio o duracion_min" });
  }

  try {
    valores.push(id);
    const { rows } = await pool.query(
      `UPDATE servicios SET ${campos.join(", ")} WHERE id = $${valores.length} RETURNING *`,
      valores
    );
    if (rows.length === 0) return res.status(404).json({ error: "Servicio no encontrado" });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al actualizar el servicio" });
  }
}

async function eliminar(req, res) {
  const { id } = req.params;
  try {
    await pool.query("UPDATE servicios SET activo = FALSE WHERE id = $1", [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al eliminar servicio" });
  }
}

module.exports = { listar, crear, cotizar, actualizar, eliminar };
