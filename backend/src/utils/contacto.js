// Normaliza un celular colombiano al formato internacional 57XXXXXXXXXX.
// Acepta "300 123 4567", "+57 300-123-4567", "573001234567". Devuelve null si no es válido.
function normalizarTelefono(telefono) {
  let numero = String(telefono || "").replace(/\D/g, "");
  if (numero.length === 10 && numero.startsWith("3")) numero = `57${numero}`;
  if (numero.length === 12 && numero.startsWith("573")) return numero;
  return null;
}

// Convierte "2026-11-30" en "30/11/2026"
function formatearFecha(fecha) {
  const texto = String(fecha).slice(0, 10);
  const [anio, mes, dia] = texto.split("-");
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : texto;
}

// Genera un enlace de WhatsApp (wa.me) con mensaje precargado.
// telefono: número de la BARBERÍA (dueño), no del cliente -- así el barbero recibe el mensaje de confirmación.
function linkWhatsApp(telefono, mensaje) {
  const numero = normalizarTelefono(telefono) || String(telefono).replace(/\D/g, "");
  const texto = encodeURIComponent(mensaje);
  return `https://wa.me/${numero}?text=${texto}`;
}

// Genera un enlace tel: para llamar directamente
function linkLlamada(telefono) {
  const numero = String(telefono).replace(/\s+/g, "");
  return `tel:${numero}`;
}

function mensajeConfirmacionTurno(turno, servicioNombre) {
  return (
    `Hola, quiero confirmar mi turno:\n` +
    `Cliente: ${turno.cliente_nombre}\n` +
    `Servicio: ${servicioNombre || "-"}\n` +
    `Fecha: ${formatearFecha(turno.fecha)} ${String(turno.hora).slice(0, 5)}\n` +
    `Barbero: ${turno.barbero || "cualquiera"}`
  );
}

module.exports = { linkWhatsApp, linkLlamada, mensajeConfirmacionTurno, normalizarTelefono, formatearFecha };
