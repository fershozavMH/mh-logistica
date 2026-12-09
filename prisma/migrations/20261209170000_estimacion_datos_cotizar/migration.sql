-- Datos que el ERP manda en la solicitud de estimación para que Logística
-- pueda cotizar. Todas opcionales: las solicitudes existentes quedan en NULL.
ALTER TABLE "SolicitudEstimacion"
  ADD COLUMN "anio" INTEGER,
  ADD COLUMN "modelo" TEXT,
  ADD COLUMN "fotoUrl" TEXT,
  ADD COLUMN "fronteraCiudad" TEXT,
  ADD COLUMN "destinoEstado" TEXT,
  ADD COLUMN "destinoCiudad" TEXT,
  ADD COLUMN "fechaDisponibilidad" DATE;
