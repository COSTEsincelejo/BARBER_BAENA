const pool = require("../db");
const {
  linkWhatsApp,
  linkLlamada,
  mensajeConfirmacionTurno,
} = require("../utils/contacto");
const { normalizarHora, esFechaPasada, esHoraPasada } = require("../utils/horarios");
const { agendaDelDia, elegirBarberoLibre } = require("../utils/agenda");
const { upsertCliente, normalizarTelefono } = require("./clientesController");

const BARBERSHOP_WHATSAPP = process.env.BARBERSHOP_WHATSAPP || "573114001414";
const BARBERSHOP_PHONE = process.env.BARBERSHOP_PHONE || "+573114001414";
const NEQUI_NUMERO = process.env.NEQUI_NUMERO || BARBERSHOP_WHATSAPP;

function contactoTurno(clienteTelefono, mensaje) {
  return {
    whatsapp_barberia: linkWhatsApp(BARBERSHOP_WHATSAPP, mensaje),
    llamar_barberia: linkLlamada(BARBERSHOP_PHONE),
    whatsapp_cliente: clienteTelefono
      ? linkWhatsApp(clienteTelefono, "Hola, te escribimos desde Baena Barber.")
      : null,
    llamar_cliente: clienteTelefono ? linkLlamada(clienteTelefono) : null,
  };
}

async function listar(req, res) {
  const { fecha, estado, desde, hasta } = req.query;
  try {
    let query = `
      SELECT t.*, COALESCE(t.servicio_detalle, s.nombre) AS servicio_nombre, s.precio AS servicio_precio,
             COALESCE(b.nombre, t.barbero) AS barbero_nombre
      FROM turnos t
      LEFT JOIN servicios s ON s.id = t.servicio_id
      LEFT JOIN barberos b ON b.id = t.barbero_id
      WHERE 1=1
    `;
    const params = [];
    if (req.query.barbero_id) {
      params.push(Number(req.query.barbero_id));
      query += ` AND t.barbero_id = $${params.length}`;
    }
    if (fecha) {
      params.push(fecha);
      query += ` AND t.fecha = $${params.length}`;
    }
    if (desde) {
      params.push(desde);
      query += ` AND t.fecha >= $${params.length}`;
    }
    if (hasta) {
      params.push(hasta);
      query += ` AND t.fecha <= $${params.length}`;
    }
    if (estado) {
      params.push(estado);
      query += ` AND t.estado = $${params.length}`;
    }
    query += " ORDER BY t.fecha DESC, t.hora DESC";
    const { rows } = await pool.query(query, params);

    const conContacto = rows.map((t) => ({
      ...t,
      contacto: contactoTurno(
        t.cliente_telefono,
        mensajeConfirmacionTurno(t, t.servicio_nombre)
      ),
    }));

    res.json(conContacto);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al listar turnos" });
  }
}

/** GET /api/turnos/disponibilidad?fecha=YYYY-MM-DD */
async function disponibilidad(req, res) {
  const fecha = String(req.query.fecha || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return res.status(400).json({ error: "fecha (YYYY-MM-DD) es requerida" });
  }
  const barberoId = req.query.barbero_id ? Number(req.query.barbero_id) : null;
  if (barberoId != null && (!Number.isInteger(barberoId) || barberoId <= 0)) {
    return res.status(400).json({ error: "barbero_id inválido" });
  }
  try {
    const agenda = await agendaDelDia(fecha, { barberoId });
    res.json({
      ...agenda,
      // nombres que ya usaba el frontend
      apertura: agenda.primer_turno,
      cierre: agenda.ultimo_turno,
      pasado: esFechaPasada(fecha),
      bloqueado: agenda.cerrado,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al consultar disponibilidad" });
  }
}

async function crear(req, res) {
  const {
    cliente_nombre,
    cliente_telefono,
    servicio_id,
    servicio_ids,
    barbero_id,
    fecha,
    hora,
    notas,
    pago_metodo,
  } = req.body;

  // Uno o varios servicios: servicio_ids [1, 4] o servicio_id 1
  const idsPedidos = [
    ...new Set(
      (Array.isArray(servicio_ids) && servicio_ids.length ? servicio_ids : [servicio_id])
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0)
    ),
  ];

  if (!cliente_nombre || !fecha || !hora || idsPedidos.length === 0) {
    return res.status(400).json({
      error: "cliente_nombre, fecha, hora y al menos un servicio son requeridos",
    });
  }

  const fechaNorm = String(fecha).slice(0, 10);
  const horaNorm = normalizarHora(hora);
  const telNorm = normalizarTelefono(cliente_telefono);

  if (esFechaPasada(fechaNorm)) {
    return res.status(400).json({ error: "No se pueden agendar citas en días pasados" });
  }

  if (!horaNorm) {
    return res.status(400).json({ error: "Hora inválida" });
  }

  const barberoPedido =
    barbero_id === undefined || barbero_id === null || barbero_id === "" ? null : Number(barbero_id);
  if (barberoPedido != null && (!Number.isInteger(barberoPedido) || barberoPedido <= 0)) {
    return res.status(400).json({ error: "Barbero inválido" });
  }

  const agenda = await agendaDelDia(fechaNorm, { barberoId: barberoPedido });
  if (agenda.cerrado) {
    return res.status(400).json({ error: "Ese día no hay servicio. Elige otro día." });
  }
  if (!agenda.slots.some((s) => s.hora === horaNorm)) {
    return res.status(400).json({
      error: "Esa hora no está disponible en el horario de atención. Elige otra hora.",
    });
  }

  if (esHoraPasada(fechaNorm, horaNorm)) {
    return res.status(400).json({ error: "Esa hora ya pasó. Elige una hora más tarde." });
  }

  try {
    const encontrados = await pool.query(
      "SELECT id, nombre, precio, categoria FROM servicios WHERE id = ANY($1::int[]) AND activo = TRUE",
      [idsPedidos]
    );
    if (encontrados.rows.length !== idsPedidos.length) {
      return res.status(400).json({ error: "Debes seleccionar servicios válidos" });
    }
    if (encontrados.rows.filter((r) => r.categoria === "principal").length > 1) {
      return res.status(400).json({
        error: "Elige solo un servicio principal (Corte, Barba o Corte + Barba).",
      });
    }
    // Primero el principal y luego los adicionales, en el orden elegido
    const elegidos = idsPedidos
      .map((id) => encontrados.rows.find((r) => Number(r.id) === id))
      .sort((a, b) => (a.categoria === "principal" ? 0 : 1) - (b.categoria === "principal" ? 0 : 1));
    const servicioNombre = elegidos.map((s) => s.nombre).join(" + ");
    const precioTotal = elegidos.reduce((t, s) => t + Number(s.precio || 0), 0);

    // Barbero: el que eligió el cliente, o uno libre a esa hora si eligió "cualquiera"
    let barbero;
    if (barberoPedido != null) {
      const b = await pool.query(
        "SELECT id, nombre FROM barberos WHERE id = $1 AND activo = TRUE",
        [barberoPedido]
      );
      if (b.rows.length === 0) {
        return res.status(400).json({ error: "Ese barbero no está disponible. Elige otro." });
      }
      const conflicto = await pool.query(
        `SELECT id FROM turnos
         WHERE barbero_id = $1 AND fecha = $2 AND to_char(hora, 'HH24:MI') = $3
           AND estado NOT IN ('cancelado', 'no_asistio')
         LIMIT 1`,
        [barberoPedido, fechaNorm, horaNorm]
      );
      if (conflicto.rows.length > 0) {
        return res.status(409).json({
          error: `${b.rows[0].nombre} ya tiene una cita a esa hora. Elige otra hora u otro barbero.`,
        });
      }
      barbero = { id: Number(b.rows[0].id), nombre: b.rows[0].nombre };
    } else {
      barbero = await elegirBarberoLibre(fechaNorm, horaNorm);
      if (!barbero) {
        return res.status(409).json({
          error: "Ese horario ya está ocupado. Elige otra hora.",
        });
      }
    }

    const cliente = await upsertCliente({
      nombre: cliente_nombre,
      telefono: telNorm,
    });

    const metodo = pago_metodo === "nequi" ? "nequi" : null;

    const { rows } = await pool.query(
      `INSERT INTO turnos
         (cliente_nombre, cliente_telefono, cliente_id, servicio_id, servicio_detalle, barbero, barbero_id, fecha, hora, notas, estado, monto, pago_metodo, pago_estado)
       VALUES ($1,$2,$3,$4,$12,$5,$11,$6,$7,$8,'pendiente',$9,$10,'pendiente') RETURNING *`,
      [
        cliente_nombre,
        telNorm || "",
        cliente?.id || null,
        elegidos[0].id,
        barbero.nombre,
        fechaNorm,
        horaNorm,
        notas || null,
        precioTotal,
        metodo,
        barbero.id,
        servicioNombre,
      ]
    );
    const turno = rows[0];
    const mensaje = mensajeConfirmacionTurno(turno, servicioNombre);
    const monto = precioTotal;

    const nequiMsg =
      `Hola, agendé en Baena Barber.\n` +
      `Voy a pagar por Nequi $${monto.toLocaleString("es-CO")}\n` +
      `Servicio: ${servicioNombre}\n` +
      `Fecha: ${fechaNorm} ${horaNorm}\n` +
      `Cliente: ${cliente_nombre}`;

    res.status(201).json({
      turno: {
        ...turno,
        barbero_nombre: barbero.nombre,
        servicio_nombre: servicioNombre,
        servicio_precio: precioTotal,
      },
      contacto: contactoTurno(telNorm, mensaje),
      pago: {
        metodo_sugerido: "nequi",
        nequi_numero: NEQUI_NUMERO,
        monto,
        instrucciones:
          `Envía $${monto.toLocaleString("es-CO")} por Nequi al ${NEQUI_NUMERO} y avisa por WhatsApp.`,
        whatsapp_pago: linkWhatsApp(BARBERSHOP_WHATSAPP, nequiMsg),
      },
    });
  } catch (err) {
    console.error(err);
    if (err.code === "23505") {
      return res.status(409).json({
        error: "Ese horario ya está ocupado. Elige otra hora.",
      });
    }
    res.status(500).json({ error: "Error al crear turno" });
  }
}

// PATCH /admin/turnos/:id/barbero  body: { barbero_id }
async function cambiarBarbero(req, res) {
  const id = Number(req.params.id);
  const barberoId = Number(req.body?.barbero_id);
  if (!Number.isInteger(id) || !Number.isInteger(barberoId) || barberoId <= 0) {
    return res.status(400).json({ error: "Datos inválidos" });
  }
  try {
    const b = await pool.query("SELECT id, nombre FROM barberos WHERE id = $1 AND activo = TRUE", [barberoId]);
    if (b.rows.length === 0) {
      return res.status(400).json({ error: "Ese barbero no está activo" });
    }
    const t = await pool.query(
      "SELECT id, fecha, hora, estado, barbero_id FROM turnos WHERE id = $1",
      [id]
    );
    if (t.rows.length === 0) return res.status(404).json({ error: "Cita no encontrada" });
    const cita = t.rows[0];
    if (Number(cita.barbero_id) === barberoId) return res.json(cita);

    if (!["cancelado", "no_asistio"].includes(cita.estado)) {
      const ocupado = await pool.query(
        `SELECT 1 FROM turnos
         WHERE barbero_id = $1 AND fecha = $2 AND hora = $3 AND id <> $4
           AND estado NOT IN ('cancelado', 'no_asistio') LIMIT 1`,
        [barberoId, cita.fecha, cita.hora, id]
      );
      if (ocupado.rows.length > 0) {
        return res.status(409).json({
          error: `${b.rows[0].nombre} ya tiene una cita a esa hora.`,
        });
      }
    }
    const { rows } = await pool.query(
      "UPDATE turnos SET barbero_id = $1, barbero = $2 WHERE id = $3 RETURNING *",
      [barberoId, b.rows[0].nombre, id]
    );
    res.json({ ...rows[0], barbero_nombre: b.rows[0].nombre });
  } catch (err) {
    console.error(err);
    if (err.code === "23505") {
      return res.status(409).json({ error: "Ese barbero ya tiene una cita a esa hora." });
    }
    res.status(500).json({ error: "Error al cambiar el barbero" });
  }
}

async function actualizarEstado(req, res) {
  const { id } = req.params;
  const { estado } = req.body;
  const validos = [
    "pendiente",
    "confirmado",
    "completado",
    "cancelado",
    "no_asistio",
  ];
  if (!validos.includes(estado)) {
    return res
      .status(400)
      .json({ error: `estado debe ser uno de: ${validos.join(", ")}` });
  }

  try {
    if (!["cancelado", "no_asistio"].includes(estado)) {
      const actual = await pool.query(
        "SELECT fecha, hora, barbero_id FROM turnos WHERE id = $1",
        [id]
      );
      if (actual.rows[0]) {
        const conf = await pool.query(
          `SELECT id FROM turnos
           WHERE fecha = $1 AND hora = $2
             AND barbero_id IS NOT DISTINCT FROM $4
             AND estado NOT IN ('cancelado', 'no_asistio')
             AND id <> $3
           LIMIT 1`,
          [actual.rows[0].fecha, actual.rows[0].hora, id, actual.rows[0].barbero_id]
        );
        if (conf.rows.length > 0) {
          return res.status(409).json({
            error: "Ese barbero ya tiene otra cita activa en ese horario",
          });
        }
      }
    }

    const { rows } = await pool.query(
      "UPDATE turnos SET estado = $1 WHERE id = $2 RETURNING *",
      [estado, id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Turno no encontrado" });
    }

    if (estado === "completado") {
      const turno = rows[0];
      const existe = await pool.query(
        "SELECT id FROM movimientos_financieros WHERE turno_id = $1",
        [id]
      );
      if (existe.rows.length === 0 && turno.servicio_id) {
        const servicio = await pool.query(
          "SELECT nombre, precio FROM servicios WHERE id = $1",
          [turno.servicio_id]
        );
        if (servicio.rows[0]) {
          const monto = turno.monto != null ? turno.monto : servicio.rows[0].precio;
          await pool.query(
            `INSERT INTO movimientos_financieros (tipo, concepto, monto, fecha, turno_id)
             VALUES ('ingreso', $1, $2, CURRENT_DATE, $3)`,
            [
              `Servicio: ${turno.servicio_detalle || servicio.rows[0].nombre} — ${turno.cliente_nombre}`,
              monto,
              id,
            ]
          );
          if (turno.pago_estado !== "pagado") {
            await pool.query(
              `UPDATE turnos SET pago_estado = 'pagado',
                 pago_metodo = COALESCE(pago_metodo, 'efectivo')
               WHERE id = $1`,
              [id]
            );
            rows[0].pago_estado = "pagado";
          }
        }
      }
    }

    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    if (err.code === "23505") {
      return res.status(409).json({
        error: "Ese barbero ya tiene otra cita activa en ese horario",
      });
    }
    res.status(500).json({ error: "Error al actualizar el turno" });
  }
}

async function marcarPago(req, res) {
  const { id } = req.params;
  const { pago_estado, pago_metodo, pago_referencia } = req.body;
  const estados = ["pendiente", "pagado", "anulado"];
  if (pago_estado && !estados.includes(pago_estado)) {
    return res.status(400).json({ error: "pago_estado inválido" });
  }
  try {
    const { rows } = await pool.query(
      `UPDATE turnos SET
         pago_estado = COALESCE($1, pago_estado),
         pago_metodo = COALESCE($2, pago_metodo),
         pago_referencia = COALESCE($3, pago_referencia)
       WHERE id = $4 RETURNING *`,
      [
        pago_estado || null,
        pago_metodo || null,
        pago_referencia || null,
        id,
      ]
    );
    if (!rows[0]) return res.status(404).json({ error: "Turno no encontrado" });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al actualizar el pago" });
  }
}

async function eliminar(req, res) {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM turnos WHERE id = $1", [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al eliminar turno" });
  }
}

module.exports = {
  listar,
  disponibilidad,
  crear,
  actualizarEstado,
  marcarPago,
  eliminar,
  cambiarBarbero,
};
