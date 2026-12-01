const pool = require("../db");

function validarNombre(valor) {
  const n = String(valor || "").trim().replace(/\s+/g, " ");
  if (n.length < 2 || n.length > 60) {
    return { error: "El nombre debe tener entre 2 y 60 caracteres" };
  }
  return { valor: n };
}

async function nombreRepetido(nombre, excluirId = null) {
  const { rows } = await pool.query(
    "SELECT id FROM barberos WHERE lower(nombre) = lower($1) AND ($2::int IS NULL OR id <> $2)",
    [nombre, excluirId]
  );
  return rows.length > 0;
}

// Público: barberos activos (para elegir al agendar)
async function listarPublico(_req, res) {
  try {
    const { rows } = await pool.query(
      "SELECT id, nombre FROM barberos WHERE activo = TRUE ORDER BY id"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al listar barberos" });
  }
}

// Admin: todos, con cuántas citas próximas tiene cada uno
async function listarAdmin(_req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT b.id, b.nombre, b.activo,
              COUNT(t.id) FILTER (
                WHERE t.fecha >= (NOW() AT TIME ZONE 'America/Bogota')::date
                  AND t.estado IN ('pendiente', 'confirmado')
              )::int AS citas_proximas
       FROM barberos b
       LEFT JOIN turnos t ON t.barbero_id = b.id
       GROUP BY b.id
       ORDER BY b.activo DESC, b.id`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al listar barberos" });
  }
}

async function crear(req, res) {
  const nombre = validarNombre(req.body?.nombre);
  if (nombre.error) return res.status(400).json({ error: nombre.error });
  try {
    if (await nombreRepetido(nombre.valor)) {
      return res.status(409).json({ error: `Ya existe un barbero llamado "${nombre.valor}"` });
    }
    const { rows } = await pool.query(
      "INSERT INTO barberos (nombre, activo) VALUES ($1, TRUE) RETURNING id, nombre, activo",
      [nombre.valor]
    );
    res.status(201).json({ ...rows[0], citas_proximas: 0 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al crear barbero" });
  }
}

// Cambiar nombre o activar / desactivar
async function actualizar(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  const body = req.body || {};
  const campos = [];
  const valores = [];

  if (body.nombre !== undefined) {
    const n = validarNombre(body.nombre);
    if (n.error) return res.status(400).json({ error: n.error });
    if (await nombreRepetido(n.valor, id)) {
      return res.status(409).json({ error: `Ya existe un barbero llamado "${n.valor}"` });
    }
    valores.push(n.valor);
    campos.push(`nombre = $${valores.length}`);
  }
  if (body.activo !== undefined) {
    if (!body.activo) {
      const { rows } = await pool.query(
        "SELECT COUNT(*)::int AS n FROM barberos WHERE activo = TRUE AND id <> $1",
        [id]
      );
      if (rows[0].n === 0) {
        return res.status(400).json({ error: "Debe quedar al menos un barbero activo" });
      }
    }
    valores.push(Boolean(body.activo));
    campos.push(`activo = $${valores.length}`);
  }
  if (campos.length === 0) return res.status(400).json({ error: "No hay cambios para guardar" });

  try {
    valores.push(id);
    const { rows } = await pool.query(
      `UPDATE barberos SET ${campos.join(", ")} WHERE id = $${valores.length}
       RETURNING id, nombre, activo`,
      valores
    );
    if (rows.length === 0) return res.status(404).json({ error: "Barbero no encontrado" });
    // Mantener el nombre guardado en sus citas
    if (body.nombre !== undefined) {
      await pool.query("UPDATE turnos SET barbero = $1 WHERE barbero_id = $2", [rows[0].nombre, id]);
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al actualizar barbero" });
  }
}

module.exports = { listarPublico, listarAdmin, crear, actualizar };
