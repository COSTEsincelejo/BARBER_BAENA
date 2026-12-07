-- Avisos al celular del administrador (notificaciones push) 5 minutos antes de cada cita.
CREATE TABLE IF NOT EXISTS push_suscripciones (
    id SERIAL PRIMARY KEY,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    dispositivo VARCHAR(160),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Configuración interna (claves de notificaciones generadas una sola vez)
CREATE TABLE IF NOT EXISTS app_config (
    clave VARCHAR(60) PRIMARY KEY,
    valor TEXT NOT NULL
);

-- Para no avisar dos veces la misma cita
ALTER TABLE turnos ADD COLUMN IF NOT EXISTS aviso_enviado_en TIMESTAMPTZ;
