const pool = require("../db");
const { minutosAHora, horaAMinutos } = require("../utils/horarios");
const { NOMBRES_DIA } = require("./bloqueosController");

function filaAJson(r) {
  return {
    dia_semana: Number(r.dia_semana),
    dia_nombre: NOMBRES_DIA[r.dia_semana],
    abierto: r.abierto,
    primer_turno: minutosAHora(r.primer_turno_min),
    ultimo_turno: minutosAHora(r.ultimo_turno_min),
  };
}

function esTurnoValido(min) {
  return min != null && min >= 0 && min <= 1410 && min % 30 === 0;
}

// GET /api/admin/horario
async function obtener(_req, res) {
  try {
    const { rows } = await pool.query("SELECT * FROM horario_atencion ORDER BY dia_semana");
    // Lunes primero, domingo al final
    const orden = [1, 2, 3, 4, 5, 6, 0];
    res.json(orden.map((d) => rows.find((r) => Number(r.dia_semana) === d)).filter(Boolean).map(filaAJson));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al leer el horario" });
  }
}

// PUT /api/admin/horario  body: [{ dia_semana, abierto, primer_turno: "HH:MM", ultimo_turno: "HH:MM" }]
async function guardar(req, res) {
  const dias = Array.isArray(req.body) ? req.body : req.body?.dias;
  if (!Array.isArray(dias) || dias.length === 0) {
    return res.status(400).json({ error: "Envía la lista de días" });
  }
  const valores = [];
  for (const d of dias) {
    const dow = Number(d.dia_semana);
    const primer = horaAMinutos(d.primer_turno);
    const ultimo = horaAMinutos(d.ultimo_turno);
    const nombre = NOMBRES_DIA[dow] || "Día";
    if (!Number.isInteger(dow) || dow < 0 || dow > 6) {
      return res.status(400).json({ error: "dia_semana inválido" });
    }
    if (!esTurnoValido(primer) || !esTurnoValido(ultimo)) {
      return res.status(400).json({ error: `${nombre}: las horas deben ir en pasos de 30 minutos` });
    }
    if (primer > ultimo) {
      return res.status(400).json({
        error: `${nombre}: el primer turno debe ser antes del último turno`,
      });
    }
    valores.push([dow, Boolean(d.abierto), primer, ultimo]);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const [dow, abierto, primer, ultimo] of valores) {
      await client.query(
        `INSERT INTO horario_atencion (dia_semana, abierto, primer_turno_min, ultimo_turno_min)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (dia_semana) DO UPDATE
         SET abierto = EXCLUDED.abierto,
             primer_turno_min = EXCLUDED.primer_turno_min,
             ultimo_turno_min = EXCLUDED.ultimo_turno_min`,
        [dow, abierto, primer, ultimo]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return res.status(500).json({ error: "Error al guardar el horario" });
  } finally {
    client.release();
  }
  return obtener(req, res);
}

// --- Bloqueos por rango de horas ---

function bloqueoAJson(r) {
  return {
    id: r.id,
    tipo: r.tipo,
    fecha: r.fecha ? String(r.fecha).slice(0, 10) : null,
    dia_semana: r.dia_semana == null ? null : Number(r.dia_semana),
    dia_nombre: r.dia_semana == null ? null : NOMBRES_DIA[r.dia_semana],
    desde: minutosAHora(r.desde_min),
    hasta: r.hasta_min >= 1440 ? "24:00" : minutosAHora(r.hasta_min),
    motivo: r.motivo,
  };
}

// GET /api/admin/bloqueos-horas
async function listarBloqueosHoras(_req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM bloqueos_horas
       ORDER BY CASE tipo WHEN 'diario' THEN 0 WHEN 'dia_semana' THEN 1 ELSE 2 END,
                fecha NULLS FIRST, dia_semana NULLS FIRST, desde_min`
    );
    res.json(rows.map(bloqueoAJson));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al listar los bloqueos de horas" });
  }
}

// POST /api/admin/bloqueos-horas  body: { tipo, fecha?, dia_semana?, desde: "HH:MM", hasta: "HH:MM", motivo? }
async function crearBloqueoHoras(req, res) {
  const { tipo, fecha, dia_semana, desde, hasta, motivo } = req.body || {};
  if (!["diario", "dia_semana", "fecha"].includes(tipo)) {
    return res.status(400).json({ error: "tipo debe ser diario, dia_semana o fecha" });
  }
  const desdeMin = horaAMinutos(desde);
  const hastaMin = horaAMinutos(hasta);
  if (desdeMin == null || hastaMin == null) {
    return res.status(400).json({ error: "Indica la hora de inicio y de fin" });
  }
  if (desdeMin >= hastaMin) {
    return res.status(400).json({ error: "La hora de fin debe ser después de la de inicio" });
  }
  let f = null;
  let d = null;
  if (tipo === "fecha") {
    f = String(fecha || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) {
      return res.status(400).json({ error: "Elige la fecha" });
    }
  }
  if (tipo === "dia_semana") {
    d = Number(dia_semana);
    if (!Number.isInteger(d) || d < 0 || d > 6) {
      return res.status(400).json({ error: "Elige el día de la semana" });
    }
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO bloqueos_horas (tipo, fecha, dia_semana, desde_min, hasta_min, motivo)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [tipo, f, d, desdeMin, hastaMin, String(motivo || "").trim().slice(0, 200) || null]
    );
    res.status(201).json(bloqueoAJson(rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al crear el bloqueo de horas" });
  }
}

// DELETE /api/admin/bloqueos-horas/:id
async function eliminarBloqueoHoras(req, res) {
  try {
    await pool.query("DELETE FROM bloqueos_horas WHERE id = $1", [req.params.id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al eliminar el bloqueo de horas" });
  }
}

module.exports = {
  obtener,
  guardar,
  listarBloqueosHoras,
  crearBloqueoHoras,
  eliminarBloqueoHoras,
};
