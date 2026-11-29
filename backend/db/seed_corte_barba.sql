-- Datos base. Se ejecuta en cada arranque, así que SOLO crea lo que falte:
-- nunca cambia precios ni oculta servicios (eso se hace desde el panel admin).

INSERT INTO servicios (nombre, precio, duracion_min, activo)
SELECT 'Corte', 17000, 30, TRUE
WHERE NOT EXISTS (SELECT 1 FROM servicios WHERE lower(nombre) = 'corte');

INSERT INTO servicios (nombre, precio, duracion_min, activo)
SELECT 'Barba', 10000, 20, TRUE
WHERE NOT EXISTS (SELECT 1 FROM servicios WHERE lower(nombre) = 'barba');

INSERT INTO servicios (nombre, precio, duracion_min, activo)
SELECT 'Corte + Barba', 27000, 45, TRUE
WHERE NOT EXISTS (SELECT 1 FROM servicios WHERE lower(nombre) = 'corte + barba');

-- Un solo turno activo por fecha y hora (cancelado y no_asistio liberan el cupo)
DROP INDEX IF EXISTS idx_turnos_fecha_hora_activos;
CREATE UNIQUE INDEX IF NOT EXISTS idx_turnos_fecha_hora_ocupados
    ON turnos (fecha, hora)
    WHERE estado NOT IN ('cancelado', 'no_asistio');
