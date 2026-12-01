import React, { useEffect, useState } from "react";
import {
  getContacto,
  getServicios,
  crearTurno,
  getDisponibilidad,
  getBarberos,
  getBloqueosPublico,
} from "../api.js";
import Calendario from "../components/Calendario.jsx";
import SelectorHora from "../components/SelectorHora.jsx";
import BrandMark from "../components/BrandMark.jsx";
import { formatHoraAmPm, formatFechaLarga } from "../utils/horarios.js";

const emptyForm = {
  cliente_nombre: "",
  barbero_id: "", // "" = cualquiera
  servicio_ids: [], // uno o varios servicios
  fecha: "",
  hora: "",
};

const SERVICIO_ORDER = ["corte", "barba", "corte + barba"];
const ADMIN_WA = import.meta.env.VITE_WHATSAPP || "573114001414";

function waLink(numero, mensaje) {
  const n = String(numero || ADMIN_WA).replace(/\D/g, "");
  return `https://wa.me/${n}?text=${encodeURIComponent(mensaje)}`;
}

function mensajeCitaAdmin(turno, servicioNombre, precio) {
  return (
    `✂️ *Nueva cita — Baena Barber*\n\n` +
    `👤 Cliente: ${turno.cliente_nombre}\n` +
    `💇 Servicio: ${servicioNombre}\n` +
    (turno.barbero_nombre ? `💈 Barbero: ${turno.barbero_nombre}\n` : "") +
    (precio != null
      ? `💰 Precio: $${Number(precio).toLocaleString("es-CO")}\n`
      : "") +
    `📅 Fecha: ${formatFechaLarga(turno.fecha)}\n` +
    `🕐 Hora: ${formatHoraAmPm(turno.hora)}\n` +
    `💳 Pago sugerido: Nequi`
  );
}

const MENSAJE_DUDAS =
  "Hola Baena Barber, tengo una duda / quiero más información.";

export default function Cliente() {
  const [contacto, setContacto] = useState(null);
  const [servicios, setServicios] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [slots, setSlots] = useState([]);
  const [bloqueos, setBloqueos] = useState({ fechas: [], dias_semana: [] });
  const [infoDia, setInfoDia] = useState(null);
  const [barberos, setBarberos] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [msg, setMsg] = useState("");
  const [pagoInfo, setPagoInfo] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);

  const adminNumero = contacto?.numero_whatsapp || ADMIN_WA;
  const nequiNumero = contacto?.nequi_numero || adminNumero;
  const linkDudas = waLink(adminNumero, MENSAJE_DUDAS);
  // El paso de barbero solo aparece si hay más de un barbero activo
  const hayVariosBarberos = barberos.length > 1;
  // Servicios marcados, en el orden en que el cliente los eligió
  const serviciosElegidos = form.servicio_ids
    .map((id) => servicios.find((s) => String(s.id) === id))
    .filter(Boolean);
  const servicioElegido = serviciosElegidos.length
    ? {
        nombre: serviciosElegidos.map((s) => s.nombre).join(" + "),
        precio: serviciosElegidos.reduce((t, s) => t + Number(s.precio || 0), 0),
        duracion_min: serviciosElegidos.reduce((t, s) => t + Number(s.duracion_min || 0), 0),
      }
    : null;
  const estaElegido = (id) => form.servicio_ids.includes(String(id));
  // Principal: se elige uno (Corte, Barba, Corte + Barba). Adicional: extras que se suman.
  const esAdicional = (s) => s?.categoria === "adicional";
  const principales = servicios.filter((s) => !esAdicional(s));
  const adicionales = servicios.filter(esAdicional);
  const barberoElegido = barberos.find(
    (b) => String(b.id) === String(form.barbero_id)
  );
  // Pasos en el orden en que el cliente los llena
  const pasos = [
    { id: "servicio", titulo: "Servicio", listo: form.servicio_ids.length > 0, falta: "el servicio" },
    ...(hayVariosBarberos
      ? [{ id: "barbero", titulo: "Barbero", listo: form.servicio_ids.length > 0, falta: null }]
      : []),
    { id: "dia", titulo: "Día", listo: !!form.fecha, falta: "el día" },
    { id: "hora", titulo: "Hora", listo: !!form.hora, falta: "la hora" },
    { id: "datos", titulo: "Tu nombre", listo: !!form.cliente_nombre.trim(), falta: "tu nombre" },
  ];
  const paso = (id) => pasos.findIndex((p) => p.id === id) + 1;
  const pasoActual = pasos.find((p) => p.falta && !p.listo)?.id;
  const faltantes = pasos.filter((p) => p.falta && !p.listo).map((p) => p.falta);

  // Desplazamiento suave a una sección (botón "Agendar cita", tarjetas, etc.)
  const irA = (id) => (e) => {
    e?.preventDefault?.();
    requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
  };
  const esCelular = () => window.matchMedia?.("(max-width: 900px)").matches;

  useEffect(() => {
    const t = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(t);
  }, []);

  useEffect(() => {
    Promise.all([
      getContacto().catch(() => null),
      getServicios().catch(() => []),
      getBloqueosPublico().catch(() => ({ fechas: [], dias_semana: [] })),
      getBarberos().catch(() => []),
    ]).then(([c, s, b, br]) => {
      setBarberos(Array.isArray(br) ? br : []);
      if (c) setContacto(c);
      else {
        const phone = import.meta.env.VITE_PHONE || "+573114001414";
        setContacto({
          whatsapp: waLink(ADMIN_WA, MENSAJE_DUDAS),
          telefono: `tel:${phone}`,
          numero_whatsapp: ADMIN_WA,
        });
      }
      setBloqueos({
        fechas: b?.fechas || [],
        dias_semana: b?.dias_semana || [],
      });
      const defaults = [
        { id: "local-corte", nombre: "Corte", precio: 17000, duracion_min: 30 },
        { id: "local-barba", nombre: "Barba", precio: 10000, duracion_min: 20 },
        {
          id: "local-combo",
          nombre: "Corte + Barba",
          precio: 27000,
          duracion_min: 45,
        },
      ];
      // Todos los servicios activos: primero Corte, Barba y el combo; luego los demás por nombre
      const posicion = (x) => {
        const i = SERVICIO_ORDER.indexOf(String(x.nombre).toLowerCase());
        return i === -1 ? SERVICIO_ORDER.length : i;
      };
      const list = [...(s || [])].sort(
        (a, b) =>
          posicion(a) - posicion(b) ||
          String(a.nombre).localeCompare(String(b.nombre), "es")
      );
      setServicios(list.length ? list : defaults);
    });
  }, []);

  useEffect(() => {
    if (!form.fecha) {
      setSlots([]);
      return;
    }

    setSlots([]);
    setInfoDia(null);
    setLoadingSlots(true);

    let cancelled = false;
    getDisponibilidad(form.fecha, form.barbero_id)
      .then((data) => {
        if (cancelled) return;
        setSlots(Array.isArray(data.slots) ? data.slots : []);
        setInfoDia(data);
      })
      .catch(() => {
        if (!cancelled) setInfoDia({ error: true });
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [form.fecha, form.barbero_id]);

  function pickBarbero(id) {
    // Al cambiar de barbero se vuelve a elegir la hora (su agenda es distinta)
    setForm((f) => ({ ...f, barbero_id: id, hora: "" }));
    setError("");
    setMsg("");
  }

  // Elegir servicio. Principal: reemplaza al principal anterior (solo uno).
  // Adicional: se suma. Con quitarSiEsta, tocarlo otra vez lo desmarca.
  function elegirServicio(id, quitarSiEsta = true) {
    const servicio = servicios.find((s) => String(s.id) === id);
    setForm((f) => {
      const yaEsta = f.servicio_ids.includes(id);
      if (yaEsta) {
        return quitarSiEsta
          ? { ...f, servicio_ids: f.servicio_ids.filter((x) => x !== id) }
          : f;
      }
      if (esAdicional(servicio)) {
        return { ...f, servicio_ids: [...f.servicio_ids, id] };
      }
      // Principal: va primero y quita cualquier otro principal
      const extras = f.servicio_ids.filter((x) =>
        esAdicional(servicios.find((s) => String(s.id) === x))
      );
      return { ...f, servicio_ids: [id, ...extras] };
    });
    setError("");
    setMsg("");
    setPagoInfo(null);
  }

  function pickFecha(iso) {
    setForm((f) => ({ ...f, fecha: iso, hora: "" }));
    setError("");
    setMsg("");
    // En el celular las horas quedan debajo del calendario: se lleva al cliente allá
    if (esCelular()) irA("paso-hora")();
  }

  function pickHora(hora) {
    setForm((f) => ({ ...f, hora }));
    setError("");
    if (esCelular()) irA("paso-datos")();
  }

  async function confirmar(e) {
    e.preventDefault();
    setError("");
    setMsg("");

    if (!form.fecha) {
      setError("Selecciona un día en el calendario.");
      return;
    }
    if (!form.hora) {
      setError("Selecciona un horario disponible.");
      return;
    }
    if (form.servicio_ids.length === 0) {
      setError("Selecciona al menos un servicio.");
      return;
    }
    if (!form.cliente_nombre.trim()) {
      setError("Escribe tu nombre para confirmar la cita.");
      return;
    }

    setSaving(true);
    setPagoInfo(null);
    const servicio = servicioElegido;
    const servicioNombre = servicio?.nombre || "Servicio";
    const payload = {
      ...form,
      cliente_nombre: form.cliente_nombre.trim(),
      cliente_telefono: "",
    };

    // 1) Primero se guarda la cita. Si no se puede guardar, NO se envía el
    //    WhatsApp como si estuviera agendada: se muestra el motivo.
    const idsNum = form.servicio_ids.map(Number);
    if (idsNum.some((n) => !Number.isInteger(n) || n <= 0)) {
      setError("No se pudieron cargar los servicios. Recarga la página e intenta de nuevo.");
      setSaving(false);
      return;
    }

    let turnoGuardado;
    let pago = null;
    try {
      const res = await crearTurno({
        cliente_nombre: payload.cliente_nombre,
        servicio_id: idsNum[0],
        servicio_ids: idsNum,
        fecha: form.fecha,
        hora: form.hora,
        barbero_id: form.barbero_id ? Number(form.barbero_id) : null,
        pago_metodo: "nequi",
      });
      turnoGuardado = res?.turno || payload;
      pago = res?.pago || null;
    } catch (e) {
      setError(
        `No se pudo agendar la cita: ${e.message}. ` +
          "Elige otro horario o escríbenos por WhatsApp."
      );
      setSaving(false);
      return;
    }

    // 2) El mensaje usa la fecha y hora tal como quedaron guardadas
    const citaParaMensaje = {
      ...payload,
      barbero_nombre: turnoGuardado.barbero_nombre || null,
      fecha: String(turnoGuardado.fecha || form.fecha).slice(0, 10),
      hora: turnoGuardado.hora || form.hora,
    };
    const waAdmin = waLink(
      adminNumero,
      mensajeCitaAdmin(citaParaMensaje, servicioNombre, turnoGuardado.monto ?? servicio?.precio)
    );

    if (!pago && servicio?.precio != null) {
      const monto = Number(servicio.precio);
      const nequiMsg =
        `Hola, agendé en Baena Barber.\n` +
        `Voy a pagar por Nequi $${monto.toLocaleString("es-CO")}\n` +
        `Servicio: ${servicioNombre}\n` +
        `Fecha: ${formatFechaLarga(citaParaMensaje.fecha)} ${formatHoraAmPm(citaParaMensaje.hora)}\n` +
        `Cliente: ${payload.cliente_nombre}`;
      pago = {
        nequi_numero: nequiNumero,
        monto,
        instrucciones: `Envía $${monto.toLocaleString("es-CO")} por Nequi al ${nequiNumero}`,
        whatsapp_pago: waLink(adminNumero, nequiMsg),
      };
    }

    window.open(waAdmin, "_blank", "noopener,noreferrer");
    setPagoInfo(pago);
    setMsg(
      `${servicioNombre} el ${formatFechaLarga(citaParaMensaje.fecha)} a las ` +
        `${formatHoraAmPm(citaParaMensaje.hora)}` +
        (citaParaMensaje.barbero_nombre ? ` con ${citaParaMensaje.barbero_nombre}` : "") +
        `. Se abrió WhatsApp con el mensaje: solo dale enviar para avisarnos.`
    );
    setForm(emptyForm);
    setSlots([]);
    setSaving(false);
    irA("agendar")();
  }

  return (
    <div className={`client-app ${ready ? "is-ready" : ""}`}>
      <div className="client-atmosphere" aria-hidden="true">
        <div className="client-glow client-glow-a" />
        <div className="client-glow client-glow-b" />
        <div className="client-grain" />
        <div className="pole-stripe" />
      </div>

      <header className="client-nav">
        <div className="client-nav-brand">
          <img
            className="nav-logo"
            src="/logo-baena-barber.png"
            alt="Baena Barber"
            width="40"
            height="40"
          />
          <div className="nav-brand-text">
            <strong>Baena Barber</strong>
            <span>Barber Shop</span>
          </div>
        </div>
        <div className="client-nav-actions">
          <a className="btn btn-primary btn-nav-cta" href="#agendar" onClick={irA("agendar")}>
            <span aria-hidden="true">📅</span> Agendar cita
          </a>
          <a className="btn btn-wa" href={linkDudas} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          {contacto?.telefono && (
            <a className="btn btn-call" href={contacto.telefono}>
              Llamar
            </a>
          )}
        </div>
      </header>

      <section className="client-hero client-hero-brand">
        <div className="hero-brand-panel">
          <img
            className="hero-logo"
            src="/logo-baena-barber.png"
            alt="Baena Barber — logo"
          />
          <BrandMark variant="hero" />
          <p className="client-lead">
            Reserva tu cita en menos de un minuto. <strong>No necesitas registrarte.</strong>
          </p>
          <a className="btn btn-primary btn-hero-cta" href="#agendar" onClick={irA("agendar")}>
            Agendar mi cita
          </a>
          <ol className="how-steps" aria-label="Cómo agendar">
            <li>
              <span className="how-num">1</span>
              <span>Elige el servicio{hayVariosBarberos ? " y el barbero" : ""}</span>
            </li>
            <li>
              <span className="how-num">2</span>
              <span>Escoge el día y la hora</span>
            </li>
            <li>
              <span className="how-num">3</span>
              <span>Confirma y nos llega tu cita por WhatsApp</span>
            </li>
          </ol>
        </div>
      </section>

      <section className="client-section" id="servicios">
        <header className="client-section-head">
          <h2>Servicios y precios</h2>
          <p>Toca un servicio para empezar a agendar.</p>
        </header>
        <div className="service-rail">
          {[...principales, ...adicionales].map((s, i) => {
            const activo = estaElegido(s.id);
            return (
              <button
                type="button"
                className={`service-item service-pick ${activo ? "active" : ""}`}
                key={s.id}
                style={{ animationDelay: `${i * 0.05}s` }}
                onClick={() => {
                  elegirServicio(String(s.id), false);
                  irA("agendar")();
                }}
              >
                <h3>{s.nombre}</h3>
                <p className="service-meta">
                  {s.duracion_min} min{esAdicional(s) ? " · adicional" : ""}
                </p>
                <p className="service-price">
                  ${Number(s.precio).toLocaleString("es-CO")}
                </p>
                <span className="service-cta">{activo ? "✓ Agregado" : "Agregar →"}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="client-section" id="agendar">
        <header className="client-section-head">
          <h2>Agendar cita</h2>
          <p>Sigue los pasos en orden. Toma menos de un minuto.</p>
        </header>

        {msg && (
          <div className="booking-done" id="cita-lista">
            <div className="booking-done-icon" aria-hidden="true">✓</div>
            <div>
              <h3>¡Listo! Tu cita quedó agendada</h3>
              <p>{msg}</p>
            </div>
            {pagoInfo && (
              <div className="nequi-card flash">
                <h3>Pagar con Nequi (opcional)</h3>
                <p>
                  Número: <strong>{pagoInfo.nequi_numero}</strong>
                </p>
                <p className="total">
                  ${Number(pagoInfo.monto).toLocaleString("es-CO")}
                </p>
                <p className="muted">{pagoInfo.instrucciones}</p>
                <div className="row-actions">
                  <a
                    className="btn btn-wa"
                    href={pagoInfo.whatsapp_pago}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Avisar pago por WhatsApp
                  </a>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      navigator.clipboard?.writeText(String(pagoInfo.nequi_numero))
                    }
                  >
                    Copiar número
                  </button>
                </div>
              </div>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setMsg("");
                setPagoInfo(null);
              }}
            >
              Agendar otra cita
            </button>
          </div>
        )}

        {!msg && (
        <form className="client-form client-form-wide" onSubmit={confirmar}>
          <ol className="stepper" aria-label="Progreso">
            {pasos.map((p) => (
              <li
                key={p.id}
                className={`stepper-item ${p.listo ? "done" : ""} ${p.id === pasoActual ? "current" : ""}`}
              >
                <span className="stepper-dot">{p.listo ? "✓" : paso(p.id)}</span>
                <span className="stepper-label">{p.titulo}</span>
              </li>
            ))}
          </ol>

          <div className={`booking-step step-card ${form.servicio_ids.length ? "is-done" : ""}`}>
            <h3>
              <span className="step-num">{paso("servicio")}</span> ¿Qué te vas a hacer?
            </h3>
            <p className="pick-group-title">
              Servicio principal <span>elige uno</span>
            </p>
            <div className="service-mini-picks">
              {principales.map((s) => {
                const marcado = estaElegido(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={marcado}
                    className={marcado ? "chip chip-check active" : "chip chip-check"}
                    onClick={() => elegirServicio(String(s.id))}
                  >
                    <span className="chip-box chip-radio" aria-hidden="true">
                      {marcado ? "●" : ""}
                    </span>
                    <span className="chip-name">{s.nombre}</span>
                    <span className="chip-price">${Number(s.precio).toLocaleString("es-CO")}</span>
                  </button>
                );
              })}
            </div>

            {adicionales.length > 0 && (
              <>
                <p className="pick-group-title">
                  ¿Algo más? <span>opcional · puedes marcar varios</span>
                </p>
                <div className="service-mini-picks">
                  {adicionales.map((s) => {
                    const marcado = estaElegido(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="checkbox"
                        aria-checked={marcado}
                        className={marcado ? "chip chip-check active" : "chip chip-check"}
                        onClick={() => elegirServicio(String(s.id))}
                      >
                        <span className="chip-box" aria-hidden="true">{marcado ? "✓" : ""}</span>
                        <span className="chip-name">{s.nombre}</span>
                        <span className="chip-price">+${Number(s.precio).toLocaleString("es-CO")}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {serviciosElegidos.length > 0 && (
              <p className="step-help step-total">
                Elegiste: {servicioElegido.nombre} · total{" "}
                <strong>${Number(servicioElegido.precio).toLocaleString("es-CO")}</strong>
              </p>
            )}
          </div>

          {hayVariosBarberos && (
            <div className="booking-step step-card is-done">
              <h3>
                <span className="step-num">{paso("barbero")}</span> ¿Con quién quieres tu cita?
              </h3>
              <div className="service-mini-picks">
                <button
                  type="button"
                  className={form.barbero_id === "" ? "chip active" : "chip"}
                  onClick={() => pickBarbero("")}
                >
                  El primero disponible
                </button>
                {barberos.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={String(form.barbero_id) === String(b.id) ? "chip active" : "chip"}
                    onClick={() => pickBarbero(String(b.id))}
                  >
                    {b.nombre}
                  </button>
                ))}
              </div>
              <p className="muted step-help">
                Si te da igual, deja “El primero disponible” y verás más horarios libres.
              </p>
            </div>
          )}

          <div className="booking-steps">
            <div className={`booking-step step-card ${form.fecha ? "is-done" : ""}`}>
              <h3>
                <span className="step-num">{paso("dia")}</span> Elige el día
              </h3>
              <Calendario
                value={form.fecha}
                onChange={pickFecha}
                month={month}
                onMonthChange={setMonth}
                bloqueos={bloqueos}
              />
              <p className="muted step-help">
                {form.fecha ? (
                  <>
                    Elegiste: <strong className="cap">{formatFechaLarga(form.fecha)}</strong>
                  </>
                ) : (
                  "Los días tachados no tienen atención."
                )}
              </p>
            </div>

            <div
              className={`booking-step step-card ${form.hora ? "is-done" : ""}`}
              id="paso-hora"
            >
              <h3>
                <span className="step-num">{paso("hora")}</span> Elige la hora
              </h3>
              {!form.fecha && (
                <p className="step-empty">
                  Primero elige un día en el calendario y aquí verás las horas libres.
                </p>
              )}
              {form.fecha && (
                <SelectorHora
                  slots={slots}
                  value={form.hora}
                  loading={loadingSlots}
                  onChange={pickHora}
                />
              )}
              {form.fecha && infoDia && !loadingSlots && (
                <p className="muted slot-legend">
                  {infoDia.error
                    ? "No pudimos cargar los horarios. Revisa tu conexión e intenta de nuevo."
                    : infoDia.cerrado
                      ? "Ese día no hay servicio. Elige otro día."
                      : slots.length === 0
                        ? "No quedan horarios disponibles ese día."
                        : `Atención ${formatHoraAmPm(infoDia.primer_turno)} – ${formatHoraAmPm(infoDia.ultimo_turno)} · las horas tachadas ya están ocupadas`}
                </p>
              )}
            </div>
          </div>

          <div
            className={`booking-step step-card ${form.cliente_nombre.trim() ? "is-done" : ""}`}
            id="paso-datos"
          >
            <h3>
              <label htmlFor="cliente_nombre" style={{ margin: 0 }}>
                <span className="step-num">{paso("datos")}</span> ¿Cómo te llamas?
              </label>
            </h3>
            <input
              id="cliente_nombre"
              name="cliente_nombre"
              value={form.cliente_nombre}
              onChange={(e) =>
                setForm((f) => ({ ...f, cliente_nombre: e.target.value }))
              }
              placeholder="Tu nombre"
              autoComplete="name"
              required
            />
          </div>

          <div className="booking-summary" aria-live="polite">
            <h3>Resumen de tu cita</h3>
            <dl>
              <div>
                <dt>{serviciosElegidos.length > 1 ? "Servicios" : "Servicio"}</dt>
                <dd>{servicioElegido?.nombre || "—"}</dd>
              </div>
              {hayVariosBarberos && (
                <div>
                  <dt>Barbero</dt>
                  <dd>{barberoElegido?.nombre || "El primero disponible"}</dd>
                </div>
              )}
              <div>
                <dt>Día</dt>
                <dd className="cap">{form.fecha ? formatFechaLarga(form.fecha) : "—"}</dd>
              </div>
              <div>
                <dt>Hora</dt>
                <dd>{form.hora ? formatHoraAmPm(form.hora) : "—"}</dd>
              </div>
              <div className="summary-total">
                <dt>Total</dt>
                <dd>
                  {servicioElegido
                    ? `$${Number(servicioElegido.precio).toLocaleString("es-CO")}`
                    : "—"}
                </dd>
              </div>
            </dl>
          </div>

          {faltantes.length > 0 && (
            <p className="booking-missing">Te falta: {faltantes.join(", ")}.</p>
          )}
          <button
            type="submit"
            className="btn btn-wa btn-block btn-confirm"
            disabled={saving || faltantes.length > 0}
          >
            {saving ? "Agendando…" : "Confirmar cita"}
          </button>
          <p className="muted step-help center">
            Al confirmar se abre WhatsApp con los datos de tu cita para avisarnos.
          </p>
          {error && <p className="error">{error}</p>}
        </form>
        )}
      </section>

      <footer className="client-footer">
        <div className="footer-brand">
          <img src="/logo-baena-barber.png" alt="" width="48" height="48" />
          <div>
            <strong>Baena Barber</strong>
            <p>Barber Shop · Corte · Barba · Combo</p>
          </div>
        </div>
        <div className="contact-actions">
          <a className="btn btn-wa" href={linkDudas} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          {contacto?.telefono && (
            <a className="btn btn-call" href={contacto.telefono}>
              Llamar
            </a>
          )}
        </div>
      </footer>

      {/* Ícono flotante para dudas */}
      <a
        className="wa-fab"
        href={linkDudas}
        target="_blank"
        rel="noreferrer"
        aria-label="WhatsApp — dudas o preguntas"
        title="¿Dudas? Escríbenos por WhatsApp"
      >
        <span className="wa-fab-icon" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="28" height="28" fill="currentColor">
            <path d="M16.1 3C9.5 3 4.1 8.3 4.1 14.9c0 2.1.6 4.1 1.6 5.9L4 28.1l7.5-1.9c1.7.9 3.6 1.4 5.5 1.4 6.6 0 12-5.4 12-12S22.7 3 16.1 3zm0 21.9c-1.8 0-3.5-.5-5-1.3l-.4-.2-4.4 1.1 1.2-4.3-.2-.4c-1-1.6-1.5-3.4-1.5-5.2 0-5.5 4.5-10 10-10s10 4.5 10 10-4.2 10.3-9.7 10.3zm5.5-7.5c-.3-.1-1.8-.9-2.1-1-.3-.1-.5-.2-.7.1-.2.3-.8 1-.9 1.1-.2.2-.3.2-.6.1-1.7-.8-2.8-1.5-3.9-3.4-.3-.5.3-.5.8-1.6.1-.2 0-.4 0-.5 0-.1-.7-1.6-.9-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 1.8.8 2.5.8 3.4.7.5-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4 0-.1-.3-.2-.6-.3z" />
          </svg>
        </span>
        <span className="wa-fab-label">¿Dudas?</span>
      </a>
    </div>
  );
}
