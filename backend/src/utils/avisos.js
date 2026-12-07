/**
 * Avisos push al administrador: "💈 En 5 min: Juan — Corte con Andrés".
 *
 * - Las claves VAPID se crean solas la primera vez y se guardan en la base de datos
 *   (o se toman de VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY si existen).
 * - Cada 30 s se revisan las citas que empiezan en los próximos 5 minutos.
 * - /api/health también revisa, para que un "ping" externo despierte el servidor
 *   (el plan gratis de Render se duerme si nadie entra).
 */
const webpush = require("web-push");
const pool = require("../db");

const MINUTOS_ANTES = 5;
const CONTACTO = process.env.VAPID_SUBJECT || "mailto:avisos@baenabarber.app";

let clavesListas = null;

async function claves() {
  if (clavesListas) return clavesListas;

  let publica = process.env.VAPID_PUBLIC_KEY;
  let privada = process.env.VAPID_PRIVATE_KEY;

  if (!publica || !privada) {
    const nuevas = webpush.generateVAPIDKeys();
    await pool.query(
      `INSERT INTO app_config (clave, valor) VALUES ('vapid_public', $1), ('vapid_private', $2)
       ON CONFLICT (clave) DO NOTHING`,
      [nuevas.publicKey, nuevas.privateKey]
    );
    const { rows } = await pool.query(
      "SELECT clave, valor FROM app_config WHERE clave IN ('vapid_public', 'vapid_private')"
    );
    const mapa = Object.fromEntries(rows.map((r) => [r.clave, r.valor]));
    publica = mapa.vapid_public;
    privada = mapa.vapid_private;
  }

  webpush.setVapidDetails(CONTACTO, publica, privada);
  clavesListas = { publica, privada };
  return clavesListas;
}

/** Envía la notificación a todos los dispositivos activados. Borra los que ya no existen. */
async function enviarATodos(payload) {
  await claves();
  const { rows } = await pool.query("SELECT id, endpoint, p256dh, auth FROM push_suscripciones");
  let enviados = 0;
  for (const s of rows) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 600, urgency: "high" }
      );
      enviados += 1;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) {
        await pool.query("DELETE FROM push_suscripciones WHERE id = $1", [s.id]);
      } else {
        console.error("Aviso push falló:", err.statusCode || "", err.body || err.message);
      }
    }
  }
  return { enviados, dispositivos: rows.length };
}

function horaBonita(hora) {
  const [h, m] = String(hora).split(":").map(Number);
  const sufijo = h % 24 >= 12 ? "p.m." : "a.m.";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${sufijo}`;
}

let revisando = false;

/** Busca citas que empiezan pronto y avisa una sola vez por cita. */
async function revisarCitasProximas() {
  if (revisando) return { enviados: 0 };
  revisando = true;
  try {
    const subs = await pool.query("SELECT COUNT(*)::int AS n FROM push_suscripciones");
    if (subs.rows[0].n === 0) return { enviados: 0 };

    // Se marcan y se leen en un solo paso: aunque dos revisiones coincidan, no se repite el aviso.
    // Ventana: desde 3 min de atraso (por si el servidor estaba dormido) hasta 5 min antes.
    const { rows } = await pool.query(
      `WITH marcadas AS (
         UPDATE turnos SET aviso_enviado_en = NOW()
         WHERE aviso_enviado_en IS NULL
           AND estado IN ('pendiente', 'confirmado')
           AND ((fecha + hora) AT TIME ZONE 'America/Bogota')
               BETWEEN NOW() - INTERVAL '3 minutes' AND NOW() + ($1 || ' minutes')::interval
         RETURNING *
       )
       SELECT m.id, m.cliente_nombre, m.hora, m.barbero,
              COALESCE(m.servicio_detalle, s.nombre) AS servicio,
              GREATEST(0, CEIL(EXTRACT(EPOCH FROM
                ((m.fecha + m.hora) AT TIME ZONE 'America/Bogota') - NOW()) / 60))::int AS faltan
       FROM marcadas m
       LEFT JOIN servicios s ON s.id = m.servicio_id
       ORDER BY m.hora`,
      [String(MINUTOS_ANTES)]
    );

    let enviados = 0;
    for (const c of rows) {
      const cuando = c.faltan > 0 ? `En ${c.faltan} min` : "Ya empieza";
      const r = await enviarATodos({
        title: `💈 ${cuando}: ${c.cliente_nombre}`,
        body:
          `${c.servicio || "Cita"} · ${horaBonita(c.hora)}` +
          (c.barbero ? ` · con ${c.barbero}` : ""),
        tag: `cita-${c.id}`,
        url: "/admin",
      });
      enviados += r.enviados;
    }
    return { enviados, citas: rows.length };
  } finally {
    revisando = false;
  }
}

function iniciarProgramador() {
  const tick = () =>
    revisarCitasProximas().catch((err) => console.error("Revisión de avisos:", err.message));
  setTimeout(tick, 5000);
  setInterval(tick, 30 * 1000);
}

module.exports = {
  MINUTOS_ANTES,
  claves,
  enviarATodos,
  revisarCitasProximas,
  iniciarProgramador,
};
