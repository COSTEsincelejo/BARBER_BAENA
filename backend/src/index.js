require("dotenv").config();
const express = require("express");
const cors = require("cors");

const turnosRouter = require("./routes/turnos");
const serviciosRouter = require("./routes/servicios");
const finanzasRouter = require("./routes/finanzas");
const horariosRouter = require("./routes/horarios");
const bloqueosRouter = require("./routes/bloqueos");
const authRouter = require("./routes/auth");

const app = express();
// CORS_ORIGIN: dominios permitidos separados por coma (ej: https://barber-baena.vercel.app).
// Si no se define, se permite cualquier origen (útil en desarrollo).
const origenes = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);
app.use(cors(origenes.length ? { origin: origenes } : {}));
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use("/api/auth", authRouter);
app.use("/api/turnos", turnosRouter);
app.use("/api/servicios", serviciosRouter);
app.use("/api/finanzas", finanzasRouter);
app.use("/api/horarios", horariosRouter);
app.use("/api/bloqueos", bloqueosRouter);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`API de la barbería corriendo en http://localhost:${PORT}`);
});
