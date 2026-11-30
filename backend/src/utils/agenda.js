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

/**
 * Devuelve { cerrado, motivo_cierre, primer_turno, ultimo_turno, slots: [{hora, disponible, motivo}] }
 * motivo de cada hora: null | "bloqueado" | "ocupado" | "pasado"
 */
async function agendaDelDia(fecha, db = pool) {
  const dow = diaSemana(fecha);
  const horario = await horarioDelDia(dow, db);
  const base = {
    fecha,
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
  const { rows } = await db.query(
    `SELECT to_char(hora, 'HH24:MI') AS hora FROM turnos
     WHERE fecha = $1 AND estado NOT IN ('cancelado', 'no_asistio')`,
    [fecha]
  );
  const ocupados = new Set(rows.map((r) => r.hora));
  const diaPasado = esFechaPasada(fecha);

  const slots = slotsEntre(horario.primer_turno_min, horario.ultimo_turno_min)
    .map((hora) => {
      const min = horaAMinutos(hora);
      if (rangos.some(([desde, hasta]) => min >= desde && min < hasta)) {
        return { hora, disponible: false, motivo: "bloqueado" };
      }
      if (ocupados.has(hora)) return { hora, disponible: false, motivo: "ocupado" };
      if (diaPasado || esHoraPasada(fecha, hora)) {
        return { hora, disponible: false, motivo: "pasado" };
      }
      return { hora, disponible: true, motivo: null };
    })
    // Las horas bloqueadas no se le muestran al cliente
    .filter((s) => s.motivo !== "bloqueado");

  return { ...base, cerrado: false, motivo_cierre: null, slots };
}

/** Días de la semana marcados como cerrados (para el calendario del cliente) */
async function diasCerrados(db = pool) {
  const { rows } = await db.query(
    "SELECT dia_semana FROM horario_atencion WHERE abierto = FALSE"
  );
  return rows.map((r) => Number(r.dia_semana));
}

module.exports = { agendaDelDia, diasCerrados };
