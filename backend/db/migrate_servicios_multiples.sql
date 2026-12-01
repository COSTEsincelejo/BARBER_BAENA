-- Una cita puede llevar varios servicios (ej. Corte + Cejas).
-- servicio_id guarda el primero; servicio_detalle guarda todos los nombres.
ALTER TABLE turnos ADD COLUMN IF NOT EXISTS servicio_detalle VARCHAR(255);
