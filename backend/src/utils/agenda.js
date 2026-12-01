/**
 * Arma la agenda de un día: qué horas existen según el horario de atención
 * y cuáles están bloqueadas, ocupadas o ya pasaron.
 */
const pool = require("../db");
const {
  minutosAHora,
  horaAMinutos,
  slotsEntre,
  esFechaPasada,
  esHoraPasada,
  diaSemana,
} = require("./horarios");

const HORARIO_POR_DEFECTO = { abierto: true, primer_turno_min: 570, ultimo_turno_min: 1080 };

async function horarioDelDia(dow, db = pool) {
  const { rows } = await db.query(
    "SELECT abierto, primer_turno_min, ultimo_turno_min FROM horario_atencion WHERE dia_semana = $1",
    [dow]
  );
  return rows[0] || HORARIO_POR_DEFECTO;
}

async function diaBloqueadoCompleto(fecha, dow, db = pool) {
  const { rows } = await db.query(
    `SELECT motivo FROM dias_bloqueados
     WHERE (tipo = 'fecha' AND fecha = $1::date) OR (tipo = 'dia_semana' AND dia_semana = $2)
     LIMIT 1`,
    [fecha, dow]
  );
  return rows.length > 0;
}

async function rangosBloqueados(fecha, dow, db = pool) {
  const { rows } = await db.query(
    `SELECT desde_min, hasta_min FROM bloqueos_horas
     WHERE tipo = 'diario'
        OR (tipo = 'dia_semana' AND dia_semana = $2)
        OR (tipo = 'fecha' AND fecha = $1::date)`,
    [fecha, dow]
  );
  return rows.map((r) => [Number(r.desde_min), Number(r.hasta_min)]);
}

async function barberosActivos(db = pool) {
  const { rows } = await db.query(
    "SELECT id, nombre FROM barberos WHERE activo = TRUE ORDER BY id"
  );
  return rows.map((r) => ({ id: Number(r.id), nombre: r.nombre }));
}

/** hora "HH:MM" → Set de barbero_id con cita activa ese día */
async function ocupacionDelDia(fecha, db = pool) {
  const { rows } = await db.query(
    `SELECT to_char(hora, 'HH24:MI') AS hora, barbero_id FROM turnos
     WHERE fecha = $1 AND estado NOT IN ('cancelado', 'no_asistio')`,
    [fecha]
  );
  const mapa = new Map();
  for (const r of rows) {
    if (!mapa.has(r.hora)) mapa.set(r.hora, new Set());
    mapa.get(r.hora).add(r.barbero_id == null ? null : Number(r.barbero_id));
  }
  return mapa;
}

/**
 * Agenda de un día. Con barberoId: la agenda de ese barbero. Sin barberoId
 * ("cualquiera"): una hora está libre si al menos un barbero activo la tiene libre.
 * Devuelve { cerrado, motivo_cierre, primer_turno, ultimo_turno, slots: [{hora, disponible, motivo}] }
 * motivo de cada hora: null | "ocupado" | "pasado"   (las bloqueadas no se incluyen)
 */
async function agendaDelDia(fecha, { barberoId = null } = {}, db = pool) {
  const dow = diaSemana(fecha);
  const horario = await horarioDelDia(dow, db);
  const base = {
    fecha,
    barbero_id: barberoId,
    primer_turno: minutosAHora(horario.primer_turno_min),
    ultimo_turno: minutosAHora(horario.ultimo_turno_min),
    intervalo_min: 30,
  };

  if (!horario.abierto) {
    return { ...base, cerrado: true, motivo_cierre: "cerrado", slots: [] };
  }
  if (await diaBloqueadoCompleto(fecha, dow, db)) {
    return { ...base, cerrado: true, motivo_cierre: "bloqueado", slots: [] };
  }

  const rangos = await rangosBloqueados(fecha, dow, db);
  const activos = await barberosActivos(db);
  const ocupacion = await ocupacionDelDia(fecha, db);
  const diaPasado = esFechaPasada(fecha);

  const estaLibre = (hora) => {
    const ocupados = ocupacion.get(hora) || new Set();
    if (barberoId != null) return !ocupados.has(Number(barberoId));
    return activos.some((b) => !ocupados.has(b.id));
  };

  const slots = slotsEntre(horario.primer_turno_min, horario.ultimo_turno_min)
    // Las horas bloqueadas no se le muestran al cliente
    .filter((hora) => {
      const min = horaAMinutos(hora);
      return !rangos.some(([desde, hasta]) => min >= desde && min < hasta);
    })
    .map((hora) => {
      if (!estaLibre(hora)) return { hora, disponible: false, motivo: "ocupado" };
      if (diaPasado || esHoraPasada(fecha, hora)) {
        return { hora, disponible: false, motivo: "pasado" };
      }
      return { hora, disponible: true, motivo: null };
    });

  return { ...base, cerrado: false, motivo_cierre: null, slots };
}

/**
 * Elige un barbero activo libre a esa hora (el que tenga menos citas ese día).
 * Devuelve { id, nombre } o null si todos están ocupados.
 */
async function elegirBarberoLibre(fecha, hora, db = pool, excluirId = null) {
  const { rows } = await db.query(
    `SELECT b.id, b.nombre
     FROM barberos b
     WHERE b.activo = TRUE
       AND ($3::int IS NULL OR b.id <> $3)
       AND NOT EXISTS (
         SELECT 1 FROM turnos t
         WHERE t.barbero_id = b.id AND t.fecha = $1 AND to_char(t.hora, 'HH24:MI') = $2
           AND t.estado NOT IN ('cancelado', 'no_asistio')
       )
     ORDER BY (
       SELECT COUNT(*) FROM turnos t2
       WHERE t2.barbero_id = b.id AND t2.fecha = $1 AND t2.estado NOT IN ('cancelado', 'no_asistio')
     ), b.id
     LIMIT 1`,
    [fecha, hora, excluirId]
  );
  return rows[0] ? { id: Number(rows[0].id), nombre: rows[0].nombre } : null;
}

/** Días de la semana marcados como cerrados (para el calendario del cliente) */
async function diasCerrados(db = pool) {
  const { rows } = await db.query(
    "SELECT dia_semana FROM horario_atencion WHERE abierto = FALSE"
  );
  return rows.map((r) => Number(r.dia_semana));
}

module.exports = { agendaDelDia, diasCerrados, barberosActivos, elegirBarberoLibre };
