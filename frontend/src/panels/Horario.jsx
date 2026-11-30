import React, { useEffect, useState } from "react";
import {
  getHorario,
  guardarHorario,
  getBloqueosHoras,
  crearBloqueoHoras,
  eliminarBloqueoHoras,
} from "../api.js";
import { horasDelDia, formatHoraAmPm, formatFechaCorta } from "../utils/horarios.js";

const HORAS = horasDelDia(); // 00:00 … 23:30
const HORAS_FIN = horasDelDia({ incluirFin: true, desde: 30 }); // 00:30 … 24:00

const DIAS = [
  { value: 1, label: "Lunes" },
  { value: 2, label: "Martes" },
  { value: 3, label: "Miércoles" },
  { value: 4, label: "Jueves" },
  { value: 5, label: "Viernes" },
  { value: 6, label: "Sábado" },
  { value: 0, label: "Domingo" },
];

const BLOQUEO_VACIO = {
  tipo: "diario",
  dia_semana: "1",
  fecha: "",
  desde: "13:00",
  hasta: "14:00",
  motivo: "",
};

function SelectHora({ id, value, onChange, opciones, disabled }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      {opciones.map((h) => (
        <option key={h} value={h}>
          {formatHoraAmPm(h)}
        </option>
      ))}
    </select>
  );
}

function describirBloqueo(b) {
  const cuando =
    b.tipo === "diario"
      ? "Todos los días"
      : b.tipo === "dia_semana"
        ? `Todos los ${b.dia_nombre.toLowerCase()}`
        : formatFechaCorta(b.fecha);
  return `${cuando} · ${formatHoraAmPm(b.desde)} a ${formatHoraAmPm(b.hasta)}`;
}

export default function PanelHorario() {
  const [dias, setDias] = useState([]);
  const [bloqueos, setBloqueos] = useState([]);
  const [nuevo, setNuevo] = useState(BLOQUEO_VACIO);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function cargar() {
    setLoading(true);
    try {
      const [h, b] = await Promise.all([getHorario(), getBloqueosHoras()]);
      setDias(h);
      setBloqueos(b);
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

  function cambiarDia(dow, cambios) {
    setMensaje("");
    setDias((lista) => lista.map((d) => (d.dia_semana === dow ? { ...d, ...cambios } : d)));
  }

  function abrir24h(dow) {
    cambiarDia(dow, { abierto: true, primer_turno: "00:00", ultimo_turno: "23:30" });
  }

  async function guardar(e) {
    e.preventDefault();
    setError("");
    setMensaje("");
    setOcupado(true);
    try {
      setDias(await guardarHorario(dias));
      setMensaje("Horario guardado. La página de reservas ya muestra las horas nuevas.");
    } catch (err) {
      setError(err.message);
    } finally {
      setOcupado(false);
    }
  }

  async function agregarBloqueo(e) {
    e.preventDefault();
    setError("");
    setMensaje("");
    setOcupado(true);
    try {
      await crearBloqueoHoras({
        tipo: nuevo.tipo,
        dia_semana: nuevo.tipo === "dia_semana" ? Number(nuevo.dia_semana) : undefined,
        fecha: nuevo.tipo === "fecha" ? nuevo.fecha : undefined,
        desde: nuevo.desde,
        hasta: nuevo.hasta,
        motivo: nuevo.motivo,
      });
      setNuevo(BLOQUEO_VACIO);
      setBloqueos(await getBloqueosHoras());
      setMensaje("Horas bloqueadas. Los clientes ya no pueden elegirlas.");
    } catch (err) {
      setError(err.message);
    } finally {
      setOcupado(false);
    }
  }

  async function quitarBloqueo(b) {
    if (!confirm(`¿Quitar el bloqueo "${describirBloqueo(b)}"?`)) return;
    try {
      await eliminarBloqueoHoras(b.id);
      setBloqueos(await getBloqueosHoras());
      setMensaje("Bloqueo quitado.");
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <p className="muted">Cargando…</p>;

  return (
    <section className="section">
      <header className="section-head">
        <h2>Horario de atención</h2>
        <p>
          Elige qué días abres y la hora del primer y del último turno (cada 30
          minutos). Puedes abrir a cualquier hora, incluso las 24 horas.
        </p>
      </header>

      {error && <p className="error">{error}</p>}
      {mensaje && <p className="muted">✔ {mensaje}</p>}

      <form className="surface" onSubmit={guardar}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Día</th>
                <th>Abierto</th>
                <th>Primer turno</th>
                <th>Último turno</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {dias.map((d) => (
                <tr key={d.dia_semana}>
                  <td>
                    <strong>{d.dia_nombre}</strong>
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Abrir el ${d.dia_nombre}`}
                      checked={d.abierto}
                      onChange={(e) => cambiarDia(d.dia_semana, { abierto: e.target.checked })}
                    />
                  </td>
                  <td>
                    <SelectHora
                      id={`primer_${d.dia_semana}`}
                      value={d.primer_turno}
                      opciones={HORAS}
                      disabled={!d.abierto}
                      onChange={(v) => cambiarDia(d.dia_semana, { primer_turno: v })}
                    />
                  </td>
                  <td>
                    <SelectHora
                      id={`ultimo_${d.dia_semana}`}
                      value={d.ultimo_turno}
                      opciones={HORAS}
                      disabled={!d.abierto}
                      onChange={(v) => cambiarDia(d.dia_semana, { ultimo_turno: v })}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => abrir24h(d.dia_semana)}
                    >
                      24 horas
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="submit" className="btn btn-primary" disabled={ocupado}>
          {ocupado ? "Guardando…" : "Guardar horario"}
        </button>
      </form>

      <header className="section-head" style={{ marginTop: 28 }}>
        <h2>Bloquear horas</h2>
        <p>
          Para horas sin servicio dentro del horario, como el almuerzo. Las
          horas bloqueadas no se le muestran al cliente.
        </p>
      </header>

      <form className="surface" onSubmit={agregarBloqueo}>
        <label htmlFor="blq_tipo">¿Cuándo?</label>
        <select
          id="blq_tipo"
          value={nuevo.tipo}
          onChange={(e) => setNuevo((n) => ({ ...n, tipo: e.target.value }))}
        >
          <option value="diario">Todos los días</option>
          <option value="dia_semana">Un día de la semana (se repite)</option>
          <option value="fecha">Una fecha específica</option>
        </select>

        {nuevo.tipo === "dia_semana" && (
          <>
            <label htmlFor="blq_dia">Día</label>
            <select
              id="blq_dia"
              value={nuevo.dia_semana}
              onChange={(e) => setNuevo((n) => ({ ...n, dia_semana: e.target.value }))}
            >
              {DIAS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </>
        )}

        {nuevo.tipo === "fecha" && (
          <>
            <label htmlFor="blq_fecha">Fecha</label>
            <input
              id="blq_fecha"
              type="date"
              value={nuevo.fecha}
              onChange={(e) => setNuevo((n) => ({ ...n, fecha: e.target.value }))}
              required
            />
          </>
        )}

        <label htmlFor="blq_desde">Desde</label>
        <SelectHora
          id="blq_desde"
          value={nuevo.desde}
          opciones={HORAS}
          onChange={(v) => setNuevo((n) => ({ ...n, desde: v }))}
        />
        <label htmlFor="blq_hasta">Hasta</label>
        <SelectHora
          id="blq_hasta"
          value={nuevo.hasta}
          opciones={HORAS_FIN}
          onChange={(v) => setNuevo((n) => ({ ...n, hasta: v }))}
        />
        <label htmlFor="blq_motivo">Motivo (opcional)</label>
        <input
          id="blq_motivo"
          value={nuevo.motivo}
          maxLength={200}
          placeholder="Ej: Almuerzo"
          onChange={(e) => setNuevo((n) => ({ ...n, motivo: e.target.value }))}
        />
        <button type="submit" className="btn btn-primary" disabled={ocupado}>
          Bloquear estas horas
        </button>
      </form>

      <div className="surface" style={{ marginTop: 16 }}>
        <h3>Horas bloqueadas</h3>
        {bloqueos.length === 0 ? (
          <p className="muted">No hay horas bloqueadas.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {bloqueos.map((b) => (
              <li key={b.id} style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", padding: "8px 0" }}>
                <span>
                  <strong>{describirBloqueo(b)}</strong>
                  {b.motivo && <span className="muted"> · {b.motivo}</span>}
                </span>
                <button type="button" className="btn btn-ghost" onClick={() => quitarBloqueo(b)}>
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
