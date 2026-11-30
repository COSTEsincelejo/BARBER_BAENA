/** Utilidades de horas y fechas (zona horaria de Colombia). Turnos cada 30 minutos. */

const INTERVALO = 30;

function minutosAHora(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "13:30" → 810. Acepta "24:00" (1440) para marcar el final del día. null si no es válida. */
function horaAMinutos(hora) {
  const s = String(hora || "").slice(0, 5);
  if (!/^\d{2}:\d{2}$/.test(s)) return null;
  const [h, m] = s.split(":").map(Number);
  if (m > 59 || h > 24 || (h === 24 && m !== 0)) return null;
  return h * 60 + m;
}

function normalizarHora(hora) {
  const min = horaAMinutos(hora);
  return min == null || min >= 1440 ? null : minutosAHora(min);
}

/** Horas de inicio de turno entre el primer y el último turno (ambos incluidos) */
function slotsEntre(primerMin, ultimoMin) {
  const slots = [];
  for (let t = primerMin; t <= ultimoMin && t < 1440; t += INTERVALO) {
    slots.push(minutosAHora(t));
  }
  return slots;
}

/** Fecha (YYYY-MM-DD) y minutos del día actuales en Colombia, sin importar la zona del servidor */
function ahoraColombia() {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Bogota",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value])
  );
  return {
    fecha: `${partes.year}-${partes.month}-${partes.day}`,
    minutos: Number(partes.hour) * 60 + Number(partes.minute),
  };
}

function esFechaPasada(fechaStr) {
  const fecha = String(fechaStr).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return true;
  return fecha < ahoraColombia().fecha;
}

/** true si la fecha es hoy (en Colombia) y la hora ya pasó */
function esHoraPasada(fechaStr, hora) {
  const ahora = ahoraColombia();
  if (String(fechaStr).slice(0, 10) !== ahora.fecha) return false;
  return horaAMinutos(hora) <= ahora.minutos;
}

/** Día de la semana (0 = domingo) de una fecha "YYYY-MM-DD", sin depender de la zona horaria */
function diaSemana(fechaStr) {
  const [y, m, d] = String(fechaStr).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

module.exports = {
  INTERVALO,
  minutosAHora,
  horaAMinutos,
  normalizarHora,
  slotsEntre,
  ahoraColombia,
  esFechaPasada,
  esHoraPasada,
  diaSemana,
};
