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

-- El índice anti doble reserva ahora es por barbero: ver migrate_barberos.sql
