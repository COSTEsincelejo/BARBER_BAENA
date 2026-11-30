-- Horario de atención por día de la semana y bloqueos por rango de horas.
-- Se ejecuta en cada arranque: solo crea lo que falte.

-- Horas en minutos desde medianoche, en pasos de 30 (0 = 12:00 a.m., 1410 = 11:30 p.m.)
CREATE TABLE IF NOT EXISTS horario_atencion (
    dia_semana SMALLINT PRIMARY KEY CHECK (dia_semana BETWEEN 0 AND 6), -- 0 = domingo
    abierto BOOLEAN NOT NULL DEFAULT TRUE,
    primer_turno_min SMALLINT NOT NULL DEFAULT 570,  -- 9:30 a.m.
    ultimo_turno_min SMALLINT NOT NULL DEFAULT 1080, -- 6:00 p.m.
    CONSTRAINT horario_rango_chk CHECK (
        primer_turno_min BETWEEN 0 AND 1410
        AND ultimo_turno_min BETWEEN 0 AND 1410
        AND primer_turno_min <= ultimo_turno_min
        AND primer_turno_min % 30 = 0
        AND ultimo_turno_min % 30 = 0
    )
);

-- Por defecto, el horario que ya tenía la barbería: todos los días 9:30 a.m. – 6:00 p.m.
INSERT INTO horario_atencion (dia_semana)
SELECT d FROM generate_series(0, 6) AS d
ON CONFLICT (dia_semana) DO NOTHING;

-- tipo: 'diario' (todos los días) | 'dia_semana' (ej. todos los lunes) | 'fecha' (un día puntual)
-- Bloquea los turnos que empiezan desde desde_min hasta antes de hasta_min.
CREATE TABLE IF NOT EXISTS bloqueos_horas (
    id SERIAL PRIMARY KEY,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('diario', 'dia_semana', 'fecha')),
    fecha DATE,
    dia_semana SMALLINT CHECK (dia_semana IS NULL OR dia_semana BETWEEN 0 AND 6),
    desde_min SMALLINT NOT NULL CHECK (desde_min BETWEEN 0 AND 1440),
    hasta_min SMALLINT NOT NULL CHECK (hasta_min BETWEEN 0 AND 1440),
    motivo VARCHAR(200),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT bloqueos_horas_rango_chk CHECK (desde_min < hasta_min),
    CONSTRAINT bloqueos_horas_tipo_chk CHECK (
        (tipo = 'diario' AND fecha IS NULL AND dia_semana IS NULL)
        OR (tipo = 'dia_semana' AND dia_semana IS NOT NULL AND fecha IS NULL)
        OR (tipo = 'fecha' AND fecha IS NOT NULL AND dia_semana IS NULL)
    )
);
