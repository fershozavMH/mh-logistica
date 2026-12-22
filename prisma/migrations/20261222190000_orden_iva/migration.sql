-- IVA de las órdenes de pago. Las órdenes que ya existen quedan con todo en
-- NULL (nadie les capturó IVA) y su total no cambia.
ALTER TABLE "PaymentOrder"
  ADD COLUMN "tasaIvaImportacion" INTEGER,
  ADD COLUMN "subtotalImportacion" DOUBLE PRECISION,
  ADD COLUMN "ivaImportacion" DOUBLE PRECISION,
  ADD COLUMN "tasaIvaFleteMx" INTEGER,
  ADD COLUMN "subtotalFleteMx" DOUBLE PRECISION,
  ADD COLUMN "ivaFleteMx" DOUBLE PRECISION,
  ADD COLUMN "tasaIvaGeneral" INTEGER,
  ADD COLUMN "subtotalGeneral" DOUBLE PRECISION,
  ADD COLUMN "ivaGeneral" DOUBLE PRECISION,
  ADD COLUMN "subtotalSinIva" DOUBLE PRECISION,
  ADD COLUMN "montoIva" DOUBLE PRECISION;
