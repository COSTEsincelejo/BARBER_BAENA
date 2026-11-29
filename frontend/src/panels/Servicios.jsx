import React, { useEffect, useState } from "react";
import { getServicios, actualizarServicio } from "../api.js";

const formatoCOP = (n) =>
  `$${Number(n || 0).toLocaleString("es-CO", { maximumFractionDigits: 0 })}`;

export default function PanelServicios() {
  const [servicios, setServicios] = useState([]);
  const [borrador, setBorrador] = useState({});
  const [guardando, setGuardando] = useState(null);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function cargar() {
    setLoading(true);
    try {
      const lista = await getServicios();
      setServicios(lista);
      setBorrador(
        Object.fromEntries(
          lista.map((s) => [
            s.id,
            { precio: String(Math.round(Number(s.precio))), duracion_min: String(s.duracion_min) },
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

  function cambiar(id, campo, valor) {
    setBorrador((b) => ({ ...b, [id]: { ...b[id], [campo]: valor.replace(/\D/g, "") } }));
    setMensaje("");
  }

  async function guardar(s) {
    const datos = borrador[s.id];
    setError("");
    setMensaje("");
    setGuardando(s.id);
    try {
      await actualizarServicio(s.id, {
        precio: Number(datos.precio),
        duracion_min: Number(datos.duracion_min),
      });
      setMensaje(`${s.nombre}: precio actualizado a ${formatoCOP(datos.precio)}.`);
      await cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(null);
    }
  }

  return (
    <section className="section">
      <header className="section-head">
        <h2>Servicios y precios</h2>
        <p>
          Cambia el precio o la duración de cada servicio. La página de reservas
          muestra el precio nuevo de inmediato. Las citas ya agendadas conservan
          el precio con el que se reservaron.
        </p>
      </header>

      {error && <p className="error">{error}</p>}
      {mensaje && <p className="muted">✔ {mensaje}</p>}

      {loading ? (
        <p className="muted">Cargando…</p>
      ) : (
        <div className="layout-split">
          {servicios.map((s) => {
            const d = borrador[s.id] || { precio: "", duracion_min: "" };
            const sinCambios =
              Number(d.precio) === Math.round(Number(s.precio)) &&
              Number(d.duracion_min) === Number(s.duracion_min);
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
                <p className="muted">Precio actual: {formatoCOP(s.precio)}</p>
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
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={sinCambios || guardando === s.id}
                >
                  {guardando === s.id ? "Guardando…" : "Guardar"}
                </button>
              </form>
            );
          })}
        </div>
      )}
    </section>
  );
}
