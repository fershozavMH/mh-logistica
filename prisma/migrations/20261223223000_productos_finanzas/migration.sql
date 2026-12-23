-- Conceptos que faltaban de la lista de productos de Finanzas: Parking/Cruce
-- (Importación) y Reparación, Pago operador y Otros gastos (Flete MX).
ALTER TABLE "Shipment"
  ADD COLUMN "costoParkingCruce" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "costoFleteMxReparacion" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "costoFleteMxOperador" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "costoFleteMxOtros" DOUBLE PRECISION NOT NULL DEFAULT 0;

ALTER TABLE "PaymentOrder"
  ADD COLUMN "costoParkingCruce" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "costoFleteMxReparacion" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "costoFleteMxOperador" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "costoFleteMxOtros" DOUBLE PRECISION NOT NULL DEFAULT 0;
