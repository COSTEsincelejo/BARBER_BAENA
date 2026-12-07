import { useEffect, useState } from "react";
import {
  getAvisosClave,
  suscribirAvisos,
  desuscribirAvisos,
  probarAvisos,
} from "../api";

/** Convierte la clave pública (base64url) al formato que pide el navegador */
function claveABytes(base64) {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + relleno).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  return Uint8Array.from([...bin].map((c) => c.charCodeAt(0)));
}

function nombreDispositivo() {
  const ua = navigator.userAgent;
  const so = /iPhone|iPad/.test(ua)
    ? "iPhone"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac/.test(ua)
          ? "Mac"
          : "Otro";
  const nav = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Navegador";
  return `${so} · ${nav}`;
}

const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const esAppInstalada = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

export default function AvisosCelular() {
  const soportado =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  // estado: cargando | inactivo | activo | bloqueado | no-soportado
  const [estado, setEstado] = useState(soportado ? "cargando" : "no-soportado");
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [minutos, setMinutos] = useState(5);

  useEffect(() => {
    if (!soportado) return;
    let vivo = true;
    (async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const sub = await reg.pushManager.getSubscription();
        const info = await getAvisosClave().catch(() => null);
        if (info?.minutos_antes) setMinutos(info.minutos_antes);
        if (!vivo) return;
        if (Notification.permission === "denied") setEstado("bloqueado");
        else if (sub) {
          // Se vuelve a registrar por si el servidor la borró
          await suscribirAvisos(sub.toJSON(), nombreDispositivo()).catch(() => {});
          setEstado("activo");
        } else setEstado("inactivo");
      } catch {
        if (vivo) setEstado("inactivo");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [soportado]);

  async function activar() {
    setOcupado(true);
    setMensaje("");
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setEstado(permiso === "denied" ? "bloqueado" : "inactivo");
        setMensaje("No se dio permiso para mostrar notificaciones.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { clave } = await getAvisosClave();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: claveABytes(clave),
        });
      }
      await suscribirAvisos(sub.toJSON(), nombreDispositivo());
      setEstado("activo");
      const r = await probarAvisos().catch(() => null);
      setMensaje(
        r?.enviados
          ? "¡Listo! Te enviamos un aviso de prueba."
          : "Avisos activados en este dispositivo."
      );
    } catch (err) {
      setMensaje(
        err?.name === "NotAllowedError"
          ? "El navegador no dejó activar los avisos. Revisa que las notificaciones estén permitidas para esta página y vuelve a intentar."
          : err?.name === "AbortError"
            ? "No se pudo conectar con el servicio de notificaciones del celular. Revisa el internet e intenta de nuevo."
            : `No se pudo activar: ${err.message}`
      );
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setOcupado(true);
    setMensaje("");
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await desuscribirAvisos(sub.endpoint).catch(() => {});
        await sub.unsubscribe();
      }
      setEstado("inactivo");
      setMensaje("Avisos desactivados en este dispositivo.");
    } finally {
      setOcupado(false);
    }
  }

  async function probar() {
    setOcupado(true);
    setMensaje("");
    try {
      const r = await probarAvisos();
      setMensaje(
        r.enviados
          ? `Aviso de prueba enviado a ${r.enviados} dispositivo(s).`
          : "No hay dispositivos activos. Vuelve a activar los avisos."
      );
    } catch (err) {
      setMensaje(err.message);
    } finally {
      setOcupado(false);
    }
  }

  if (estado === "cargando") return null;

  return (
    <section className={`avisos-card avisos-${estado}`} aria-live="polite">
      <div className="avisos-icono" aria-hidden="true">
        {estado === "activo" ? "🔔" : "🔕"}
      </div>
      <div className="avisos-texto">
        {estado === "activo" && (
          <>
            <strong>Avisos activos en este dispositivo</strong>
            <span>
              Te llegará una notificación {minutos} minutos antes de cada cita, aunque
              tengas la página cerrada.
            </span>
          </>
        )}
        {estado === "inactivo" && (
          <>
            <strong>Recibe un aviso {minutos} minutos antes de cada cita</strong>
            <span>
              Actívalo en cada celular o PC donde quieras que suene. Ejemplo: “💈 En 5 min:
              Juan — Corte con Andrés”.
            </span>
          </>
        )}
        {estado === "bloqueado" && (
          <>
            <strong>Las notificaciones están bloqueadas</strong>
            <span>
              Toca el candado 🔒 junto a la dirección de la página → Notificaciones →
              Permitir, y recarga.
            </span>
          </>
        )}
        {estado === "no-soportado" && (
          <>
            <strong>Este navegador no permite avisos</strong>
            <span>
              {esIOS() && !esAppInstalada()
                ? "En iPhone: abre esta página en Safari → botón Compartir → “Agregar a pantalla de inicio”, y entra al panel desde ese ícono."
                : "Abre el panel en Chrome (Android o PC) para activar los avisos."}
            </span>
          </>
        )}
        {mensaje && <em className="avisos-msg">{mensaje}</em>}
      </div>
      <div className="avisos-acciones">
        {estado === "inactivo" && (
          <button type="button" className="btn btn-primary" onClick={activar} disabled={ocupado}>
            {ocupado ? "Activando…" : "Activar avisos"}
          </button>
        )}
        {estado === "activo" && (
          <>
            <button type="button" className="btn btn-secondary" onClick={probar} disabled={ocupado}>
              Probar
            </button>
            <button type="button" className="btn btn-call" onClick={desactivar} disabled={ocupado}>
              Desactivar
            </button>
          </>
        )}
      </div>
    </section>
  );
}
