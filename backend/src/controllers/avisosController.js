const pool = require("../db");
const avisos = require("../utils/avisos");

async function clavePublica(_req, res) {
  try {
    const { publica } = await avisos.claves();
    const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM push_suscripciones");
    res.json({ clave: publica, dispositivos: rows[0].n, minutos_antes: avisos.MINUTOS_ANTES });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudieron preparar los avisos" });
  }
}

async function suscribir(req, res) {
  const sub = req.body?.subscription;
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!endpoint || !p256dh || !auth) {
    return res.status(400).json({ error: "Suscripción inválida" });
  }
  const dispositivo = String(req.body?.dispositivo || "").slice(0, 160) || null;
  try {
    await pool.query(
      `INSERT INTO push_suscripciones (endpoint, p256dh, auth, dispositivo)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
         dispositivo = EXCLUDED.dispositivo`,
      [endpoint, p256dh, auth, dispositivo]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudo activar el aviso" });
  }
}

async function desuscribir(req, res) {
  const endpoint = req.body?.endpoint;
  if (!endpoint) return res.status(400).json({ error: "endpoint requerido" });
  await pool.query("DELETE FROM push_suscripciones WHERE endpoint = $1", [endpoint]);
  res.json({ ok: true });
}

async function prueba(_req, res) {
  try {
    const r = await avisos.enviarATodos({
      title: "💈 Aviso de prueba",
      body: `Así te llegará el aviso ${avisos.MINUTOS_ANTES} minutos antes de cada cita.`,
      tag: "prueba",
      url: "/admin",
    });
    res.json(r);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudo enviar la prueba" });
  }
}

module.exports = { clavePublica, suscribir, desuscribir, prueba };
