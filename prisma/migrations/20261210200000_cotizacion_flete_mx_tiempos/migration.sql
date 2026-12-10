-- Flete mexicano en el estimado, fecha de solicitud y ciclos pedido → cotizado
ALTER TABLE "SolicitudEstimacion"
  ADD COLUMN "categoria" TEXT,
  ADD COLUMN "solicitadaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "estFleteMX" DOUBLE PRECISION,
  ADD COLUMN "estFleteMXMoneda" TEXT,
  ADD COLUMN "estTipoCambio" DOUBLE PRECISION,
  ADD COLUMN "estFleteMXUSD" DOUBLE PRECISION;

-- Las solicitudes existentes se pidieron cuando se crearon
UPDATE "SolicitudEstimacion" SET "solicitadaAt" = "createdAt";

CREATE TABLE "EstimacionCiclo" (
    "id" TEXT NOT NULL,
    "solicitudId" TEXT NOT NULL,
    "erpEquipoId" TEXT NOT NULL,
    "categoria" TEXT,
    "solicitadaAt" TIMESTAMP(3) NOT NULL,
    "cotizadaAt" TIMESTAMP(3) NOT NULL,
    "horas" DOUBLE PRECISION NOT NULL,
    "cotizadoPor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EstimacionCiclo_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EstimacionCiclo_cotizadaAt_idx" ON "EstimacionCiclo"("cotizadaAt");
ALTER TABLE "EstimacionCiclo" ADD CONSTRAINT "EstimacionCiclo_solicitudId_fkey"
  FOREIGN KEY ("solicitudId") REFERENCES "SolicitudEstimacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Historial: cada solicitud ya estimada cuenta como un ciclo (con su último
-- estimado, que es el único dato que se guardó)
INSERT INTO "EstimacionCiclo" ("id", "solicitudId", "erpEquipoId", "categoria", "solicitadaAt", "cotizadaAt", "horas", "cotizadoPor")
SELECT 'hist_' || "id", "id", "erpEquipoId", "categoria", "createdAt", "estimadoAt",
       GREATEST(EXTRACT(EPOCH FROM ("estimadoAt" - "createdAt")) / 3600.0, 0), "estimadoPor"
FROM "SolicitudEstimacion"
WHERE "estimadoAt" IS NOT NULL;
