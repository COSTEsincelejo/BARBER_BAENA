import React, { useEffect, useState } from "react";
import { getServiciosAdmin, actualizarServicio, crearServicio } from "../api.js";

const formatoCOP = (n) =>
  `$${Number(n || 0).toLocaleString("es-CO", { maximumFractionDigits: 0 })}`;

const soloDigitos = (v) => String(v).replace(/\D/g, "");

const NUEVO_VACIO = { nombre: "", precio: "", duracion_min: "30", categoria: "adicional" };

const TIPOS = [
  { valor: "principal", texto: "Principal — el cliente elige uno (Corte, Barba, Corte + Barba)" },
  { valor: "adicional", texto: "Adicional — se suma al principal (Cejas, Figuras…)" },
];

const categoriaDe = (s) => (s.categoria === "adicional" ? "adicional" : "principal");

export default function PanelServicios() {
  const [servicios, setServicios] = useState([]);
  const [borrador, setBorrador] = useState({});
  const [nuevo, setNuevo] = useState(NUEVO_VACIO);
  const [ocupado, setOcupado] = useState(null);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function cargar() {
    setLoading(true);
    try {
      const lista = await getServiciosAdmin();
      setServicios(lista);
      setBorrador(
        Object.fromEntries(
          lista.map((s) => [
            s.id,
            {
              precio: String(Math.round(Number(s.precio))),
              duracion_min: String(s.duracion_min),
              categoria: categoriaDe(s),
            },
          ])
        )
      );
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  function avisar(texto) {
    setError("");
    setMensaje(texto);
  }

  function cambiar(id, campo, valor) {
    setBorrador((b) => ({ ...b, [id]: { ...b[id], [campo]: soloDigitos(valor) } }));
    setMensaje("");
  }

  async function ejecutar(clave, accion, textoOk) {
    setError("");
    setMensaje("");
    setOcupado(clave);
    try {
      await accion();
      await cargar();
      avisar(textoOk);
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(null);
    }
  }

  function guardar(s) {
    const d = borrador[s.id];
    return ejecutar(
      `guardar-${s.id}`,
      () =>
        actualizarServicio(s.id, {
          precio: Number(d.precio),
          duracion_min: Number(d.duracion_min),
          categoria: d.categoria,
        }),
      `${s.nombre}: cambios guardados (${formatoCOP(d.precio)}, ${d.categoria}).`
    );
  }

  function alternarVisible(s) {
    const mostrar = !s.activo;
    if (!mostrar && !confirm(`¿Ocultar "${s.nombre}"? Los clientes ya no podrán elegirlo.`)) {
      return;
    }
    return ejecutar(
      `visible-${s.id}`,
      () => actualizarServicio(s.id, { activo: mostrar }),
      mostrar
        ? `${s.nombre} vuelve a aparecer en la página de reservas.`
        : `${s.nombre} quedó oculto para los clientes.`
    );
  }

  function agregar(e) {
    e.preventDefault();
    const nombre = nuevo.nombre.trim();
    return ejecutar(
      "nuevo",
      async () => {
        await crearServicio({
          nombre,
          precio: Number(nuevo.precio),
          duracion_min: Number(nuevo.duracion_min),
          categoria: nuevo.categoria,
        });
        setNuevo(NUEVO_VACIO);
      },
      `${nombre} se agregó y ya aparece en la página de reservas.`
    );
  }

  const activos = servicios.filter((s) => s.activo);
  const ocultos = servicios.filter((s) => !s.activo);

  function tarjeta(s) {
    const d = borrador[s.id] || { precio: "", duracion_min: "", categoria: categoriaDe(s) };
    const sinCambios =
      Number(d.precio) === Math.round(Number(s.precio)) &&
      Number(d.duracion_min) === Number(s.duracion_min) &&
      d.categoria === categoriaDe(s);
    return (
      <form
        key={s.id}
        className="surface"
        onSubmit={(e) => {
          e.preventDefault();
          guardar(s);
        }}
      >
        <h3>{s.nombre}</h3>
        <p className="muted">
          {s.activo ? "Visible para los clientes" : "Oculto"} · Precio actual:{" "}
          {formatoCOP(s.precio)} ·{" "}
          {categoriaDe(s) === "principal" ? "Principal" : "Adicional"}
        </p>
        <label htmlFor={`tipo_${s.id}`}>Tipo</label>
        <select
          id={`tipo_${s.id}`}
          value={d.categoria}
          onChange={(e) => {
            const valor = e.target.value;
            setBorrador((b) => ({ ...b, [s.id]: { ...b[s.id], categoria: valor } }));
            setMensaje("");
          }}
        >
          {TIPOS.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.texto}
            </option>
          ))}
        </select>
        <label htmlFor={`precio_${s.id}`}>Precio (pesos, sin puntos)</label>
        <input
          id={`precio_${s.id}`}
          inputMode="numeric"
          value={d.precio}
          onChange={(e) => cambiar(s.id, "precio", e.target.value)}
          required
        />
        <label htmlFor={`dur_${s.id}`}>Duración (minutos)</label>
        <input
          id={`dur_${s.id}`}
          inputMode="numeric"
          value={d.duracion_min}
          onChange={(e) => cambiar(s.id, "duracion_min", e.target.value)}
          required
        />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={sinCambios || ocupado === `guardar-${s.id}`}
          >
            {ocupado === `guardar-${s.id}` ? "Guardando…" : "Guardar"}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => alternarVisible(s)}
            disabled={ocupado === `visible-${s.id}`}
          >
            {s.activo ? "Ocultar" : "Mostrar de nuevo"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <section className="section">
      <header className="section-head">
        <h2>Servicios y precios</h2>
        <p>
          Agrega servicios (cejas, figuras, etc.), cambia precios o duración, y
          oculta los que no ofrezcas. <strong>Principal</strong>: el cliente elige
          uno (Corte, Barba, Corte + Barba). <strong>Adicional</strong>: extras que
          se suman (Cejas, Figuras). La página de reservas se actualiza al
          instante. Las citas ya agendadas conservan su precio.
        </p>
      </header>

      {error && <p className="error">{error}</p>}
      {mensaje && <p className="muted">✔ {mensaje}</p>}

      <form className="surface" onSubmit={agregar} style={{ marginBottom: 16 }}>
        <h3>Agregar servicio</h3>
        <label htmlFor="nuevo_nombre">Nombre</label>
        <input
          id="nuevo_nombre"
          value={nuevo.nombre}
          onChange={(e) => setNuevo((n) => ({ ...n, nombre: e.target.value }))}
          placeholder="Ej: Cejas, Figuras, Corte niño"
          maxLength={60}
          required
        />
        <label htmlFor="nuevo_precio">Precio (pesos, sin puntos)</label>
        <input
          id="nuevo_precio"
          inputMode="numeric"
          value={nuevo.precio}
          onChange={(e) => setNuevo((n) => ({ ...n, precio: soloDigitos(e.target.value) }))}
          placeholder="Ej: 5000"
          required
        />
        <label htmlFor="nuevo_dur">Duración (minutos)</label>
        <input
          id="nuevo_dur"
          inputMode="numeric"
          value={nuevo.duracion_min}
          onChange={(e) =>
            setNuevo((n) => ({ ...n, duracion_min: soloDigitos(e.target.value) }))
          }
          required
        />
        <label htmlFor="nuevo_tipo">Tipo</label>
        <select
          id="nuevo_tipo"
          value={nuevo.categoria}
          onChange={(e) => setNuevo((n) => ({ ...n, categoria: e.target.value }))}
        >
          {TIPOS.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.texto}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-primary" disabled={ocupado === "nuevo"}>
          {ocupado === "nuevo" ? "Agregando…" : "Agregar servicio"}
        </button>
      </form>

      {loading ? (
        <p className="muted">Cargando…</p>
      ) : (
        <>
          <div className="layout-split">{activos.map(tarjeta)}</div>
          {ocultos.length > 0 && (
            <>
              <h3 style={{ marginTop: 24 }}>Ocultos</h3>
              <div className="layout-split">{ocultos.map(tarjeta)}</div>
            </>
          )}
        </>
      )}
    </section>
  );
}
