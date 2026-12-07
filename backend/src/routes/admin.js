const express = require("express");
const router = express.Router();
const { requireAdmin } = require("../middleware/auth");
const turnos = require("../controllers/turnosController");
const bloqueos = require("../controllers/bloqueosController");
const horario = require("../controllers/horarioController");
const barberos = require("../controllers/barberosController");
const finanzas = require("../controllers/finanzasController");
const cotizaciones = require("../controllers/cotizacionesController");
const servicios = require("../controllers/serviciosController");

router.use(requireAdmin);

// Citas
router.get("/turnos", turnos.listar);
router.patch("/turnos/:id/estado", turnos.actualizarEstado);
router.patch("/turnos/:id/pago", turnos.marcarPago);
router.patch("/turnos/:id/barbero", turnos.cambiarBarbero);
router.delete("/turnos/:id", turnos.eliminar);

// Avisos al celular (5 min antes de cada cita)
const avisos = require("../controllers/avisosController");
router.get("/avisos/clave", avisos.clavePublica);
router.post("/avisos/suscribir", avisos.suscribir);
router.post("/avisos/desuscribir", avisos.desuscribir);
router.post("/avisos/prueba", avisos.prueba);

// Clientes
const clientes = require("../controllers/clientesController");
router.get("/clientes", clientes.listar);
router.get("/clientes/:id", clientes.obtener);
router.patch("/clientes/:id", clientes.actualizar);

// Reportes
const reportes = require("../controllers/reportesController");
router.get("/reportes", reportes.resumen);

// Bloqueos
router.get("/bloqueos", bloqueos.listarAdmin);
router.post("/bloqueos", bloqueos.crear);
router.delete("/bloqueos/:id", bloqueos.eliminar);

// Horario de atención y bloqueos por horas
// Barberos
router.get("/barberos", barberos.listarAdmin);
router.post("/barberos", barberos.crear);
router.patch("/barberos/:id", barberos.actualizar);
router.delete("/barberos/:id", barberos.eliminar);
router.post("/barberos/:id/reasignar", barberos.reasignar);

router.get("/horario", horario.obtener);
router.put("/horario", horario.guardar);
router.get("/bloqueos-horas", horario.listarBloqueosHoras);
router.post("/bloqueos-horas", horario.crearBloqueoHoras);
router.delete("/bloqueos-horas/:id", horario.eliminarBloqueoHoras);

// Finanzas / cotizaciones / servicios (solo admin)
router.get("/finanzas", finanzas.listar);
router.get("/finanzas/resumen", finanzas.resumen);
router.post("/finanzas", finanzas.crear);
router.delete("/finanzas/:id", finanzas.eliminar);

router.get("/cotizaciones", cotizaciones.listar);
router.post("/cotizaciones", cotizaciones.crear);
router.post("/cotizaciones/preview", cotizaciones.preview);
router.patch("/cotizaciones/:id/estado", cotizaciones.actualizarEstado);
router.delete("/cotizaciones/:id", cotizaciones.eliminar);

router.get("/servicios", servicios.listarAdmin);
router.post("/servicios", servicios.crear);
router.patch("/servicios/:id", servicios.actualizar);
router.delete("/servicios/:id", servicios.eliminar);

module.exports = router;
