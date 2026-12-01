-- Barberos: cada uno tiene su propia agenda (la misma hora puede estar libre con uno y ocupada con otro).
-- Se ejecuta en cada arranque: solo crea lo que falte.

CREATE TABLE IF NOT EXISTS barberos (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_barberos_nombre ON barberos (lower(nombre));

-- Si no hay ninguno, se crea uno para que el sistema siga funcionando (se renombra desde el panel)
INSERT INTO barberos (nombre)
SELECT 'Barbero 1' WHERE NOT EXISTS (SELECT 1 FROM barberos);

ALTER TABLE turnos ADD COLUMN IF NOT EXISTS barbero_id INT REFERENCES barberos(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_turnos_barbero ON turnos (barbero_id);

-- Las citas que existían antes de los barberos quedan con el primer barbero
UPDATE turnos t
SET barbero_id = b.id, barbero = COALESCE(t.barbero, b.nombre)
FROM (SELECT id, nombre FROM barberos ORDER BY id LIMIT 1) b
WHERE t.barbero_id IS NULL;

-- Un solo turno activo por barbero, fecha y hora (cancelado y no_asistio liberan el cupo)
DROP INDEX IF EXISTS idx_turnos_fecha_hora_activos;
DROP INDEX IF EXISTS idx_turnos_fecha_hora_ocupados;
CREATE UNIQUE INDEX IF NOT EXISTS idx_turnos_barbero_fecha_hora
    ON turnos (barbero_id, fecha, hora)
    WHERE estado NOT IN ('cancelado', 'no_asistio');
