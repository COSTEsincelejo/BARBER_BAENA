-- Una cita puede llevar varios servicios (ej. Corte + Cejas).
-- servicio_id guarda el primero; servicio_detalle guarda todos los nombres.
ALTER TABLE turnos ADD COLUMN IF NOT EXISTS servicio_detalle VARCHAR(255);

-- Tipo de servicio: 'principal' (se elige uno: Corte, Barba, Corte + Barba)
-- o 'adicional' (extras que se suman: Cejas, Figuras...).
-- Solo la primera vez que se crea la columna se clasifican los existentes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'servicios' AND column_name = 'categoria'
  ) THEN
    ALTER TABLE servicios
      ADD COLUMN categoria VARCHAR(20) NOT NULL DEFAULT 'adicional'
      CHECK (categoria IN ('principal', 'adicional'));
    UPDATE servicios SET categoria = 'principal'
    WHERE lower(nombre) LIKE '%corte%' OR lower(nombre) LIKE '%barba%';
  END IF;
END $$;
