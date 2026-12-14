-- Datos de la fila de cotización del ERP que Logística usa para cotizar.
ALTER TABLE "SolicitudEstimacionVenta"
  ADD COLUMN "nombreContacto" TEXT,
  ADD COLUMN "codigoPostal" TEXT,
  ADD COLUMN "notas" TEXT,
  ADD COLUMN "solicitadoPor" TEXT;
