import React, { useEffect, useState } from "react";
import {
  getBarberosAdmin,
  crearBarbero,
  actualizarBarbero,
  eliminarBarbero,
  reasignarCitasBarbero,
} from "../api.js";
import { formatFechaCorta, formatHoraAmPm } from "../utils/horarios.js";

export default function PanelBarberos() {
  const [barberos, setBarberos] = useState([]);
  const [nombres, setNombres] = useState({});
  const [destinos, setDestinos] = useState({});
  const [nuevo, setNuevo] = useState("");
  const [ocupado, setOcupado] = useState(null);
  // Avisos junto a la tarjeta donde se hizo la acción: { [id | "nuevo"]: { tipo, texto } }
  const [avisos, setAvisos] = useState({});
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");

  async function cargar() {
    try {
      const lista = await getBarberosAdmin();
      setBarberos(lista);
      setNombres(Object.fromEntries(lista.map((b) => [b.id, b.nombre])));
      setErrorCarga("");
    } catch (e) {
      setErrorCarga(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function ejecutar(clave, accion, textoOk) {
    setAvisos((a) => ({ ...a, [clave]: null }));
    setOcupado(clave);
    try {
      const resultado = await accion();
      await cargar();
      const texto = typeof textoOk === "function" ? textoOk(resultado) : textoOk;
      setAvisos((a) => ({ ...a, [clave]: { tipo: "ok", texto } }));
    } catch (e) {
      setAvisos((a) => ({ ...a, [clave]: { tipo: "error", texto: e.message } }));
    } finally {
      setOcupado(null);
    }
  }

  function Aviso({ clave }) {
    const a = avisos[clave];
    if (!a) return null;
    return <p className={a.tipo === "error" ? "error" : "muted"}>{a.tipo === "ok" ? "✔ " : ""}{a.texto}</p>;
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
    ejecutar(b.id, () => actualizarBarbero(b.id, { nombre }), `Nombre actualizado a ${nombre}.`);
  }

  function alternar(b) {
    if (b.activo) {
      const aviso =
        b.citas_proximas > 0
          ? `${b.nombre} tiene ${b.citas_proximas} cita(s) próximas. Esas citas se conservan (puedes pasarlas a otro barbero), pero los clientes ya no podrán elegirlo. ¿Desactivarlo?`
          : `¿Desactivar a ${b.nombre}? Los clientes ya no podrán elegirlo.`;
      if (!confirm(aviso)) return;
    }
    ejecutar(
      b.id,
      () => actualizarBarbero(b.id, { activo: !b.activo }),
      b.activo ? `${b.nombre} quedó desactivado.` : `${b.nombre} vuelve a estar disponible.`
    );
  }

  function borrar(b) {
    if (!confirm(`¿Eliminar a ${b.nombre}? No tiene citas, así que no se pierde nada.`)) return;
    // La tarjeta desaparece al eliminarlo, así que el aviso va arriba
    ejecutar("general", () => eliminarBarbero(b.id), `${b.nombre} se eliminó.`);
  }

  function pasarCitas(b) {
    const destino = destinos[b.id] || "";
    const otro = barberos.find((x) => String(x.id) === String(destino));
    const texto = otro
      ? `¿Pasar las ${b.citas_proximas} cita(s) próximas de ${b.nombre} a ${otro.nombre}?`
      : `¿Repartir las ${b.citas_proximas} cita(s) próximas de ${b.nombre} entre los demás barberos?`;
    if (!confirm(texto)) return;
    ejecutar(
      b.id,
      () => reasignarCitasBarbero(b.id, destino ? Number(destino) : null),
      (r) => {
        const movidas = r?.movidas?.length || 0;
        const sinCupo = r?.sin_cupo || [];
        let msg = `Se pasaron ${movidas} cita(s).`;
        if (sinCupo.length) {
          msg +=
            ` ${sinCupo.length} se quedaron con ${b.nombre} porque nadie más estaba libre a esa hora: ` +
            sinCupo
              .map((c) => `${c.cliente_nombre} (${formatFechaCorta(c.fecha)} ${formatHoraAmPm(c.hora)})`)
              .join(", ") +
            ".";
        }
        return msg;
      }
    );
  }

  const activos = barberos.filter((b) => b.activo);

  return (
    <section className="section">
      <header className="section-head">
        <h2>Barberos</h2>
        <p>
          Cada barbero tiene su propia agenda: la misma hora puede estar libre con
          uno y ocupada con otro. Al agendar, el cliente elige el barbero o
          "Cualquiera disponible". Si solo hay un barbero activo, no se le
          pregunta. Todos usan el horario de la pestaña Horario. Para pasar una
          sola cita a otro barbero, cámbiala en la pestaña Citas.
        </p>
      </header>

      {errorCarga && <p className="error">{errorCarga}</p>}
      <Aviso clave="general" />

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
        <Aviso clave="nuevo" />
      </form>

      {loading ? (
        <p className="muted">Cargando…</p>
      ) : (
        <div className="layout-split">
          {barberos.map((b) => {
            const otrosActivos = activos.filter((x) => x.id !== b.id);
            return (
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
                  {b.activo ? "Disponible para agendar" : "Desactivado"} · {b.citas_proximas}{" "}
                  cita(s) próximas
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
                    disabled={(nombres[b.id] || "").trim() === b.nombre || ocupado === b.id}
                  >
                    Guardar nombre
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => alternar(b)}
                    disabled={ocupado === b.id}
                  >
                    {b.activo ? "Desactivar" : "Activar"}
                  </button>
                  {b.citas_totales === 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => borrar(b)}
                      disabled={ocupado === b.id}
                    >
                      Eliminar
                    </button>
                  )}
                </div>

                {b.citas_proximas > 0 && otrosActivos.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <label htmlFor={`destino_${b.id}`}>Pasar sus citas próximas a</label>
                    <select
                      id={`destino_${b.id}`}
                      value={destinos[b.id] || ""}
                      onChange={(e) => setDestinos((d) => ({ ...d, [b.id]: e.target.value }))}
                    >
                      <option value="">Repartir entre los demás</option>
                      {otrosActivos.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => pasarCitas(b)}
                      disabled={ocupado === b.id}
                    >
                      Pasar citas
                    </button>
                  </div>
                )}

                <Aviso clave={b.id} />
              </form>
            );
          })}
        </div>
      )}
    </section>
  );
}
