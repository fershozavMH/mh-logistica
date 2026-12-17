-- Junta Cotización Logística/Ventas 16-dic-2026: subcategoría del ERP,
-- semáforo de importación en órdenes de pago, descartar solicitudes de
-- prueba y tiempos de cotización de Ventas.

-- AlterTable
ALTER TABLE "EstimacionCiclo" ADD COLUMN     "descartado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "origen" TEXT NOT NULL DEFAULT 'Compras',
ADD COLUMN     "solicitudVentaId" TEXT,
ADD COLUMN     "subcategoria" TEXT,
ALTER COLUMN "solicitudId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "PaymentOrder" ADD COLUMN     "justificacionSemaforo" TEXT,
ADD COLUMN     "semaforoImportacion" TEXT,
ADD COLUMN     "semaforoMontoUSD" DOUBLE PRECISION,
ADD COLUMN     "semaforoRango" TEXT;

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "subcategoria" TEXT;

-- AlterTable
ALTER TABLE "SolicitudEstimacion" ADD COLUMN     "descartadaAt" TIMESTAMP(3),
ADD COLUMN     "descartadaPor" TEXT,
ADD COLUMN     "subcategoria" TEXT;

-- AlterTable
ALTER TABLE "SolicitudEstimacionVenta" ADD COLUMN     "descartadaAt" TIMESTAMP(3),
ADD COLUMN     "descartadaPor" TEXT,
ADD COLUMN     "subcategoria" TEXT;

-- CreateTable
CREATE TABLE "SubcategoriaEquipo" (
    "nombre" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "actualizadoAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubcategoriaEquipo_pkey" PRIMARY KEY ("nombre")
);

-- CreateTable
CREATE TABLE "RangoImportacion" (
    "id" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "subcategoria" TEXT NOT NULL DEFAULT '',
    "verdeHasta" DOUBLE PRECISION NOT NULL,
    "amarilloHasta" DOUBLE PRECISION NOT NULL,
    "actualizadoPor" TEXT,
    "actualizadoAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RangoImportacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubcategoriaEquipo_categoria_idx" ON "SubcategoriaEquipo"("categoria");

-- CreateIndex
CREATE UNIQUE INDEX "RangoImportacion_categoria_subcategoria_key" ON "RangoImportacion"("categoria", "subcategoria");

-- AddForeignKey
ALTER TABLE "EstimacionCiclo" ADD CONSTRAINT "EstimacionCiclo_solicitudVentaId_fkey" FOREIGN KEY ("solicitudVentaId") REFERENCES "SolicitudEstimacionVenta"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Catálogo de subcategorías del ERP (mhdev, 16-dic-2026), sin el registro de
-- prueba "x". "Sincronizar categorías" lo actualiza desde el ERP.
INSERT INTO "SubcategoriaEquipo" ("nombre", "categoria", "activo", "actualizadoAt") VALUES
  ('ACCESORIOS', 'OTROS', true, CURRENT_TIMESTAMP),
  ('ALL TERRAIN', 'GRUA', true, CURRENT_TIMESTAMP),
  ('ARRASTRE', 'GRUA', true, CURRENT_TIMESTAMP),
  ('ARTICULADA', 'GRUA', true, CURRENT_TIMESTAMP),
  ('ARTICULADA CON GARRA', 'GRUA', true, CURRENT_TIMESTAMP),
  ('ARTICULADA DESMONTADA', 'GRUA', true, CURRENT_TIMESTAMP),
  ('AUTOBUS', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('BOMBA DE CONCRETO', 'CONCRETO', true, CURRENT_TIMESTAMP),
  ('BOMBA ESTACIONARIA', 'CONCRETO', true, CURRENT_TIMESTAMP),
  ('Bomba Fija', 'CONCRETO', true, CURRENT_TIMESTAMP),
  ('BROCA', 'GRUA', true, CURRENT_TIMESTAMP),
  ('CAJA SECA', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('CANASTILLA', 'GRUA', true, CURRENT_TIMESTAMP),
  ('CARGADOR FRONTAL', 'MAQUINARIA AMARILLA', true, CURRENT_TIMESTAMP),
  ('CHASIS', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('ELEVADOR ARTICULADO', 'ELEVACION', true, CURRENT_TIMESTAMP),
  ('ELEVADOR TELESCOPICO', 'ELEVACION', true, CURRENT_TIMESTAMP),
  ('ELEVADOR TIJERA', 'ELEVACION', true, CURRENT_TIMESTAMP),
  ('EMPACADORA', 'AGRICOLA', true, CURRENT_TIMESTAMP),
  ('EXCAVADORA', 'MAQUINARIA AMARILLA', true, CURRENT_TIMESTAMP),
  ('GANCHO', 'OTROS', true, CURRENT_TIMESTAMP),
  ('GENERADORES', 'OTROS', true, CURRENT_TIMESTAMP),
  ('LIMPIA DRENAJE', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('LOWBOY', 'OTROS', true, CURRENT_TIMESTAMP),
  ('MANIPULADOR TELESCOPICO', 'ELEVACION', true, CURRENT_TIMESTAMP),
  ('Mini cargador', 'OTROS', true, CURRENT_TIMESTAMP),
  ('MINI EXCAVADORA', 'MAQUINARIA AMARILLA', true, CURRENT_TIMESTAMP),
  ('MINICARGADOR', 'MAQUINARIA AMARILLA', true, CURRENT_TIMESTAMP),
  ('MINIEXCAVADORA', 'ELEVACION', true, CURRENT_TIMESTAMP),
  ('MONTACARGAS', 'ELEVACION', true, CURRENT_TIMESTAMP),
  ('MONTACARGAS MOFFETT', 'OTROS', true, CURRENT_TIMESTAMP),
  ('MONTACARGAS MUFFETT', 'OTROS', true, CURRENT_TIMESTAMP),
  ('MONTACARGAS PRINCETON', 'OTROS', true, CURRENT_TIMESTAMP),
  ('MOTOCONFORMADORA', 'MAQUINARIA AMARILLA', true, CURRENT_TIMESTAMP),
  ('OTHER', 'OTROS', true, CURRENT_TIMESTAMP),
  ('OTROS', 'OTROS', true, CURRENT_TIMESTAMP),
  ('PATESCA', 'OTROS', true, CURRENT_TIMESTAMP),
  ('PICK UP', 'OTROS', true, CURRENT_TIMESTAMP),
  ('PIPA DE AGUA', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('PLATAFORMA', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('PLUMA DESMONTADA', 'OTROS', true, CURRENT_TIMESTAMP),
  ('RECOLECTOR', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('REFACCION', 'OTROS', true, CURRENT_TIMESTAMP),
  ('REFRIGERADO', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('REMOLQUE', 'GRUA', true, CURRENT_TIMESTAMP),
  ('REMOLQUE PLATAFORMA', 'OTROS', true, CURRENT_TIMESTAMP),
  ('RETROEXCAVADORA', 'MAQUINARIA AMARILLA', true, CURRENT_TIMESTAMP),
  ('ROLL BACK', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('ROLL OFF', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('ROUGH TERRAIN', 'GRUA', true, CURRENT_TIMESTAMP),
  ('SERVICIO', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('TELESCOPICA SOBRE CAMION', 'GRUA', true, CURRENT_TIMESTAMP),
  ('TITAN', 'GRUA', true, CURRENT_TIMESTAMP),
  ('TITAN DESMONTADA', 'GRUA', true, CURRENT_TIMESTAMP),
  ('TOPADOR FRONTAL', 'MAQUINARIA AMARILLA', true, CURRENT_TIMESTAMP),
  ('TRACTOCAMION', 'CAMIONES', true, CURRENT_TIMESTAMP),
  ('TRACTOR', 'AGRICOLA', true, CURRENT_TIMESTAMP),
  ('TRAILERS', 'OTROS', true, CURRENT_TIMESTAMP),
  ('TROMPO REVOLVEDOR', 'CONCRETO', true, CURRENT_TIMESTAMP),
  ('TROMPO REVOLVEDOR PORTATIL', 'CONCRETO', true, CURRENT_TIMESTAMP),
  ('VIBROCOMPACTADOR', 'MAQUINARIA AMARILLA', true, CURRENT_TIMESTAMP),
  ('VOLTEO', 'CAMIONES', true, CURRENT_TIMESTAMP)
ON CONFLICT ("nombre") DO NOTHING;
