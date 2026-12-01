const pool = require("../db");
const { elegirBarberoLibre } = require("../utils/agenda");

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
              )::int AS citas_proximas,
              COUNT(t.id)::int AS citas_totales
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
    res.status(201).json({ ...rows[0], citas_proximas: 0, citas_totales: 0 });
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

// Eliminar: solo si nunca ha tenido citas (si tiene, se desactiva para no perder el historial)
async function eliminar(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const { rows } = await pool.query(
      `SELECT b.nombre, b.activo, (SELECT COUNT(*)::int FROM turnos WHERE barbero_id = b.id) AS citas,
              (SELECT COUNT(*)::int FROM barberos WHERE activo = TRUE AND id <> b.id) AS otros_activos
       FROM barberos b WHERE b.id = $1`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Barbero no encontrado" });
    const b = rows[0];
    if (b.citas > 0) {
      return res.status(409).json({
        error: `${b.nombre} tiene citas registradas; desactívalo en lugar de eliminarlo.`,
      });
    }
    if (b.activo && b.otros_activos === 0) {
      return res.status(400).json({ error: "Debe quedar al menos un barbero activo" });
    }
    await pool.query("DELETE FROM barberos WHERE id = $1", [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al eliminar barbero" });
  }
}

/**
 * POST /admin/barberos/:id/reasignar  body: { destino_id?: number }
 * Pasa las citas próximas (pendientes o confirmadas) de este barbero a otro.
 * Sin destino_id, las reparte entre los demás barberos activos que estén libres.
 * Las que no tengan a nadie libre a esa hora se quedan donde están.
 */
async function reasignar(req, res) {
  const origen = Number(req.params.id);
  const destinoId =
    req.body?.destino_id === undefined || req.body?.destino_id === null || req.body?.destino_id === ""
      ? null
      : Number(req.body.destino_id);
  if (!Number.isInteger(origen) || origen <= 0) return res.status(400).json({ error: "id inválido" });
  if (destinoId !== null && (!Number.isInteger(destinoId) || destinoId === origen)) {
    return res.status(400).json({ error: "Elige otro barbero de destino" });
  }

  try {
    let destino = null;
    if (destinoId !== null) {
      const d = await pool.query("SELECT id, nombre FROM barberos WHERE id = $1 AND activo = TRUE", [destinoId]);
      if (d.rows.length === 0) {
        return res.status(400).json({ error: "El barbero de destino no está activo" });
      }
      destino = { id: Number(d.rows[0].id), nombre: d.rows[0].nombre };
    }

    const { rows: citas } = await pool.query(
      `SELECT id, cliente_nombre, to_char(fecha, 'YYYY-MM-DD') AS fecha, to_char(hora, 'HH24:MI') AS hora
       FROM turnos
       WHERE barbero_id = $1 AND estado IN ('pendiente', 'confirmado')
         AND fecha >= (NOW() AT TIME ZONE 'America/Bogota')::date
       ORDER BY fecha, hora`,
      [origen]
    );

    const movidas = [];
    const sinCupo = [];
    for (const c of citas) {
      let elegido = null;
      if (destino) {
        const ocupado = await pool.query(
          `SELECT 1 FROM turnos
           WHERE barbero_id = $1 AND fecha = $2 AND to_char(hora, 'HH24:MI') = $3
             AND estado NOT IN ('cancelado', 'no_asistio') LIMIT 1`,
          [destino.id, c.fecha, c.hora]
        );
        if (ocupado.rows.length === 0) elegido = destino;
      } else {
        elegido = await elegirBarberoLibre(c.fecha, c.hora, pool, origen);
      }
      if (!elegido) {
        sinCupo.push(c);
        continue;
      }
      try {
        await pool.query("UPDATE turnos SET barbero_id = $1, barbero = $2 WHERE id = $3", [
          elegido.id,
          elegido.nombre,
          c.id,
        ]);
        movidas.push({ ...c, barbero_nombre: elegido.nombre });
      } catch (err) {
        if (err.code === "23505") sinCupo.push(c);
        else throw err;
      }
    }
    res.json({ movidas, sin_cupo: sinCupo });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al pasar las citas" });
  }
}

module.exports = { listarPublico, listarAdmin, crear, actualizar, eliminar, reasignar };
