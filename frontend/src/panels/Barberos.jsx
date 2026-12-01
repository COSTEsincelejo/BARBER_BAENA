import React, { useEffect, useState } from "react";
import { getBarberosAdmin, crearBarbero, actualizarBarbero } from "../api.js";

export default function PanelBarberos() {
  const [barberos, setBarberos] = useState([]);
  const [nombres, setNombres] = useState({});
  const [nuevo, setNuevo] = useState("");
  const [ocupado, setOcupado] = useState(null);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function cargar() {
    setLoading(true);
    try {
      const lista = await getBarberosAdmin();
      setBarberos(lista);
      setNombres(Object.fromEntries(lista.map((b) => [b.id, b.nombre])));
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

  async function ejecutar(clave, accion, textoOk) {
    setError("");
    setMensaje("");
    setOcupado(clave);
    try {
      await accion();
      await cargar();
      setMensaje(textoOk);
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(null);
    }
  }

  function agregar(e) {
    e.preventDefault();
    const nombre = nuevo.trim();
    ejecutar(
      "nuevo",
      async () => {
        await crearBarbero({ nombre });
        setNuevo("");
      },
      `${nombre} se agregó. Los clientes ya pueden elegirlo al agendar.`
    );
  }

  function renombrar(b) {
    const nombre = (nombres[b.id] || "").trim();
    ejecutar(`nombre-${b.id}`, () => actualizarBarbero(b.id, { nombre }), `Nombre actualizado a ${nombre}.`);
  }

  function alternar(b) {
    if (b.activo) {
      const aviso =
        b.citas_proximas > 0
          ? `${b.nombre} tiene ${b.citas_proximas} cita(s) próximas. Esas citas se conservan, pero los clientes ya no podrán elegirlo. ¿Desactivarlo?`
          : `¿Desactivar a ${b.nombre}? Los clientes ya no podrán elegirlo.`;
      if (!confirm(aviso)) return;
    }
    ejecutar(
      `activo-${b.id}`,
      () => actualizarBarbero(b.id, { activo: !b.activo }),
      b.activo ? `${b.nombre} quedó desactivado.` : `${b.nombre} vuelve a estar disponible.`
    );
  }

  return (
    <section className="section">
      <header className="section-head">
        <h2>Barberos</h2>
        <p>
          Cada barbero tiene su propia agenda: la misma hora puede estar libre con
          uno y ocupada con otro. Al agendar, el cliente elige el barbero o
          "Cualquiera disponible". Si solo hay un barbero activo, no se le
          pregunta. Todos usan el horario de la pestaña Horario.
        </p>
      </header>

      {error && <p className="error">{error}</p>}
      {mensaje && <p className="muted">✔ {mensaje}</p>}

      <form className="surface" onSubmit={agregar} style={{ marginBottom: 16 }}>
        <h3>Agregar barbero</h3>
        <label htmlFor="nuevo_barbero">Nombre</label>
        <input
          id="nuevo_barbero"
          value={nuevo}
          maxLength={60}
          placeholder="Ej: Carlos"
          onChange={(e) => setNuevo(e.target.value)}
          required
        />
        <button type="submit" className="btn btn-primary" disabled={ocupado === "nuevo"}>
          {ocupado === "nuevo" ? "Agregando…" : "Agregar barbero"}
        </button>
      </form>

      {loading ? (
        <p className="muted">Cargando…</p>
      ) : (
        <div className="layout-split">
          {barberos.map((b) => (
            <form
              key={b.id}
              className="surface"
              onSubmit={(e) => {
                e.preventDefault();
                renombrar(b);
              }}
            >
              <h3>{b.nombre}</h3>
              <p className="muted">
                {b.activo ? "Disponible para agendar" : "Desactivado"} · {b.citas_proximas} cita(s)
                próximas
              </p>
              <label htmlFor={`nombre_${b.id}`}>Nombre</label>
              <input
                id={`nombre_${b.id}`}
                value={nombres[b.id] ?? ""}
                maxLength={60}
                onChange={(e) => setNombres((n) => ({ ...n, [b.id]: e.target.value }))}
                required
              />
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={(nombres[b.id] || "").trim() === b.nombre || ocupado === `nombre-${b.id}`}
                >
                  Guardar nombre
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => alternar(b)}
                  disabled={ocupado === `activo-${b.id}`}
                >
                  {b.activo ? "Desactivar" : "Activar"}
                </button>
              </div>
            </form>
          ))}
        </div>
      )}
    </section>
  );
}
