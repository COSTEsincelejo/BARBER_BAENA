const pool = require("../db");

const PRECIO_MIN = 1000;
const PRECIO_MAX = 1000000;

function validarPrecio(valor) {
  const p = Number(valor);
  if (!Number.isInteger(p) || p < PRECIO_MIN || p > PRECIO_MAX) {
    return { error: "El precio debe ser un número entero entre 1.000 y 1.000.000" };
  }
  return { valor: p };
}

function validarDuracion(valor) {
  const d = Number(valor);
  if (!Number.isInteger(d) || d < 5 || d > 240) {
    return { error: "La duración debe estar entre 5 y 240 minutos" };
  }
  return { valor: d };
}

function validarNombre(valor) {
  const n = String(valor || "").trim().replace(/\s+/g, " ");
  if (n.length < 2 || n.length > 60) {
    return { error: "El nombre debe tener entre 2 y 60 caracteres" };
  }
  return { valor: n };
}

function validarCategoria(valor) {
  const c = String(valor || "").toLowerCase();
  if (c !== "principal" && c !== "adicional") {
    return { error: "El tipo debe ser 'principal' o 'adicional'" };
  }
  return { valor: c };
}

async function nombreRepetido(nombre, excluirId = null) {
  const { rows } = await pool.query(
    "SELECT id FROM servicios WHERE lower(nombre) = lower($1) AND ($2::int IS NULL OR id <> $2)",
    [nombre, excluirId]
  );
  return rows.length > 0;
}

// Público: servicios activos (los muestra la página de reservas)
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

// Admin: todos los servicios, incluidos los ocultos
async function listarAdmin(req, res) {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM servicios ORDER BY activo DESC, id"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al listar servicios" });
  }
}

// Admin: crear un servicio nuevo (ej. Cejas, Figuras)
async function crear(req, res) {
  const nombre = validarNombre(req.body?.nombre);
  if (nombre.error) return res.status(400).json({ error: nombre.error });
  const precio = validarPrecio(req.body?.precio);
  if (precio.error) return res.status(400).json({ error: precio.error });
  const duracion = validarDuracion(req.body?.duracion_min ?? 30);
  if (duracion.error) return res.status(400).json({ error: duracion.error });
  const categoria = validarCategoria(req.body?.categoria ?? "adicional");
  if (categoria.error) return res.status(400).json({ error: categoria.error });

  try {
    if (await nombreRepetido(nombre.valor)) {
      return res.status(409).json({ error: `Ya existe un servicio llamado "${nombre.valor}"` });
    }
    const { rows } = await pool.query(
      `INSERT INTO servicios (nombre, precio, duracion_min, categoria, activo)
       VALUES ($1, $2, $3, $4, TRUE) RETURNING *`,
      [nombre.valor, precio.valor, duracion.valor, categoria.valor]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al crear servicio" });
  }
}

// Admin: cambiar nombre, precio, duración o mostrar/ocultar
async function actualizar(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id inválido" });
  }
  const body = req.body || {};
  const campos = [];
  const valores = [];
  const agregar = (columna, valor) => {
    valores.push(valor);
    campos.push(`${columna} = $${valores.length}`);
  };

  if (body.nombre !== undefined) {
    const n = validarNombre(body.nombre);
    if (n.error) return res.status(400).json({ error: n.error });
    if (await nombreRepetido(n.valor, id)) {
      return res.status(409).json({ error: `Ya existe un servicio llamado "${n.valor}"` });
    }
    agregar("nombre", n.valor);
  }
  if (body.precio !== undefined) {
    const p = validarPrecio(body.precio);
    if (p.error) return res.status(400).json({ error: p.error });
    agregar("precio", p.valor);
  }
  if (body.duracion_min !== undefined) {
    const d = validarDuracion(body.duracion_min);
    if (d.error) return res.status(400).json({ error: d.error });
    agregar("duracion_min", d.valor);
  }
  if (body.categoria !== undefined) {
    const c = validarCategoria(body.categoria);
    if (c.error) return res.status(400).json({ error: c.error });
    agregar("categoria", c.valor);
  }
  if (body.activo !== undefined) {
    agregar("activo", Boolean(body.activo));
  }
  if (campos.length === 0) {
    return res.status(400).json({ error: "No hay cambios para guardar" });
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

// Admin: ocultar (no se borra para no dañar el historial de citas)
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

module.exports = { listar, listarAdmin, crear, cotizar, actualizar, eliminar };
