/** Lista de horas cada 30 min: "00:00" … "23:30" (y "24:00" si incluirFin) */
export function horasDelDia({ incluirFin = false, desde = 0 } = {}) {
  const lista = [];
  for (let t = desde; t < 1440 || (incluirFin && t === 1440); t += 30) {
    const h = Math.floor(t / 60);
    const m = t % 60;
    lista.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    if (t === 1440) break;
  }
  return lista;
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
  if (hh === 24) return "12:00 a.m. (medianoche)";
  const suf = hh >= 12 ? "p.m." : "a.m.";
  const h12 = ((hh + 11) % 12) + 1;
  return `${h12}:${String(mm).padStart(2, "0")} ${suf}`;
}
