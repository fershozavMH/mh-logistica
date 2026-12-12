-- Solicitudes de estimación de venta que manda el ERP (flete al cliente).
CREATE TABLE "SolicitudEstimacionVenta" (
    "id" TEXT NOT NULL,
    "erpFilaId" TEXT NOT NULL,
    "erpEquipoId" TEXT NOT NULL,
    "equipoCodigo" TEXT,
    "equipoNombre" TEXT NOT NULL,
    "categoria" TEXT,
    "fotoUrl" TEXT,
    "ciudad" TEXT,
    "territorio" TEXT,
    "ciudadImportacion" TEXT,
    "clienteCustomer" TEXT,
    "clienteNombre" TEXT,
    "direccionPostal" TEXT,
    "ciudadDestino" TEXT,
    "estatus" TEXT NOT NULL DEFAULT 'Pendiente',
    "solicitadaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "costoFleteUSA" DOUBLE PRECISION,
    "costoImportacion" DOUBLE PRECISION,
    "costoFleteMX" DOUBLE PRECISION,
    "precioFleteUSA" DOUBLE PRECISION,
    "precioImportacion" DOUBLE PRECISION,
    "precioFleteMX" DOUBLE PRECISION,
    "fleteMXMoneda" TEXT,
    "tipoCambio" DOUBLE PRECISION,
    "estimadoPor" TEXT,
    "estimadoAt" TIMESTAMP(3),
    "erpEnviado" BOOLEAN NOT NULL DEFAULT false,
    "erpError" TEXT,
    "erpEnviadoAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SolicitudEstimacionVenta_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SolicitudEstimacionVenta_erpFilaId_key" ON "SolicitudEstimacionVenta"("erpFilaId");
CREATE INDEX "SolicitudEstimacionVenta_estatus_idx" ON "SolicitudEstimacionVenta"("estatus");
CREATE INDEX "SolicitudEstimacionVenta_equipoCodigo_idx" ON "SolicitudEstimacionVenta"("equipoCodigo");
