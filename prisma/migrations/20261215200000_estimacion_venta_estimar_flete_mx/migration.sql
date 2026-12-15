-- Casilla del ERP: si Ventas pide estimar el flete MX (estimarFleteMx 1/0).
ALTER TABLE "SolicitudEstimacionVenta"
  ADD COLUMN "estimarFleteMX" BOOLEAN NOT NULL DEFAULT true;
