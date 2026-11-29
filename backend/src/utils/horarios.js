/** Horario laboral Baena Barber: 9:30 a.m. – 6:00 p.m., cada 30 min */

const APERTURA_MIN = 9 * 60 + 30; // 09:30
const CIERRE_MIN = 18 * 60; // 18:00
const INTERVALO = 30;

function minutosAHora(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function generarSlotsLaborales() {
  const slots = [];
  for (let t = APERTURA_MIN; t <= CIERRE_MIN; t += INTERVALO) {
    slots.push(minutosAHora(t));
  }
  return slots;
}

function normalizarHora(hora) {
  const s = String(hora || "").slice(0, 5);
  if (!/^\d{2}:\d{2}$/.test(s)) return null;
  return s;
}

function esHorarioLaboral(hora) {
  const h = normalizarHora(hora);
  if (!h) return false;
  return generarSlotsLaborales().includes(h);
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
  const [hh, mm] = String(hora).slice(0, 5).split(":").map(Number);
  return hh * 60 + mm <= ahora.minutos;
}

module.exports = {
  generarSlotsLaborales,
  normalizarHora,
  esHorarioLaboral,
  esFechaPasada,
  esHoraPasada,
  ahoraColombia,
  APERTURA_MIN,
  CIERRE_MIN,
  INTERVALO,
};
