/** Horario laboral: 9:30 a.m. – 6:00 p.m., cada 30 min */

export function generarSlotsLaborales() {
  const slots = [];
  for (let t = 9 * 60 + 30; t <= 18 * 60; t += 30) {
    const h = Math.floor(t / 60);
    const m = t % 60;
    slots.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  }
  return slots;
}

export function slotsConEstadoLocal(fecha, ocupados = []) {
  const ocupadoSet = new Set(
    (ocupados || []).map((h) => String(h).slice(0, 5))
  );
  const hoy = new Date();
  const hoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  const ahoraMin = hoy.getHours() * 60 + hoy.getMinutes();

  return generarSlotsLaborales().map((hora) => {
    if (ocupadoSet.has(hora)) {
      return { hora, disponible: false, motivo: "ocupado" };
    }
    if (fecha === hoyStr) {
      const [hh, mm] = hora.split(":").map(Number);
      if (hh * 60 + mm <= ahoraMin) {
        return { hora, disponible: false, motivo: "pasado" };
      }
    }
    return { hora, disponible: true, motivo: null };
  });
}

/** "2026-12-01" → "martes 1 de diciembre de 2026" (sin depender de la zona horaria) */
export function formatFechaLarga(fecha) {
  const [y, m, d] = String(fecha || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return String(fecha || "");
  return new Date(y, m - 1, d).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** "2026-12-01" → "mar 01/12/2026" */
export function formatFechaCorta(fecha) {
  const texto = String(fecha || "").slice(0, 10);
  const [y, m, d] = texto.split("-").map(Number);
  if (!y || !m || !d) return texto;
  const dia = new Date(y, m - 1, d)
    .toLocaleDateString("es-CO", { weekday: "short" })
    .replace(".", "");
  return `${dia} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

export function formatHoraAmPm(hora) {
  const [hh, mm] = String(hora).split(":").map(Number);
  const suf = hh >= 12 ? "p.m." : "a.m.";
  const h12 = ((hh + 11) % 12) + 1;
  return `${h12}:${String(mm).padStart(2, "0")} ${suf}`;
}
