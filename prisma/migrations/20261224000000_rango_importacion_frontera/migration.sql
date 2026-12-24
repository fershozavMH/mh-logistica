-- Rangos del semáforo de importación por frontera (la aduana de la unidad).
-- "" = todas las fronteras, que es como funcionaban los rangos hasta ahora.

-- AlterTable
ALTER TABLE "RangoImportacion" ADD COLUMN     "frontera" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "verdeDesde" DOUBLE PRECISION;

-- DropIndex
DROP INDEX "RangoImportacion_categoria_subcategoria_key";

-- CreateIndex
CREATE UNIQUE INDEX "RangoImportacion_categoria_subcategoria_frontera_key" ON "RangoImportacion"("categoria", "subcategoria", "frontera");


-- Primeros rangos, de la tabla "Promedios de costos por frontera" de Logística
-- (23-dic-2026): verde hasta el tope del promedio (abajo del
-- inicio también es verde, pero avisa), amarillo hasta 500 USD más.
-- "Elevador" son las tres subcategorías ELEVADOR del ERP. Lo demás sigue sin
-- rango. Si ya hay uno capturado en la app, se respeta.
INSERT INTO "RangoImportacion" ("id", "categoria", "subcategoria", "frontera", "verdeDesde", "verdeHasta", "amarilloHasta", "actualizadoPor", "actualizadoAt") VALUES
  ('rango-articulada-calexico', 'GRUA', 'ARTICULADA', 'Calexico Ca', 6000, 7000, 7500, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-articulada-elpaso', 'GRUA', 'ARTICULADA', 'El Paso Tx', 6200, 7200, 7700, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-titan-calexico', 'GRUA', 'TITAN', 'Calexico Ca', 6400, 6900, 7400, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-titan-elpaso', 'GRUA', 'TITAN', 'El Paso Tx', 6700, 7500, 8000, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-bomba-de-concreto-calexico', 'CONCRETO', 'BOMBA DE CONCRETO', 'Calexico Ca', 5800, 6800, 7300, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-bomba-de-concreto-elpaso', 'CONCRETO', 'BOMBA DE CONCRETO', 'El Paso Tx', 7000, 7900, 8400, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-retroexcavadora-calexico', 'MAQUINARIA AMARILLA', 'RETROEXCAVADORA', 'Calexico Ca', 4500, 5200, 5700, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-retroexcavadora-elpaso', 'MAQUINARIA AMARILLA', 'RETROEXCAVADORA', 'El Paso Tx', 5200, 5800, 6300, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-elevador-articulado-calexico', 'ELEVACION', 'ELEVADOR ARTICULADO', 'Calexico Ca', 4200, 4800, 5300, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-elevador-articulado-elpaso', 'ELEVACION', 'ELEVADOR ARTICULADO', 'El Paso Tx', 3900, 4600, 5100, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-elevador-telescopico-calexico', 'ELEVACION', 'ELEVADOR TELESCOPICO', 'Calexico Ca', 4200, 4800, 5300, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-elevador-telescopico-elpaso', 'ELEVACION', 'ELEVADOR TELESCOPICO', 'El Paso Tx', 3900, 4600, 5100, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-elevador-tijera-calexico', 'ELEVACION', 'ELEVADOR TIJERA', 'Calexico Ca', 4200, 4800, 5300, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP),
  ('rango-elevador-tijera-elpaso', 'ELEVACION', 'ELEVADOR TIJERA', 'El Paso Tx', 3900, 4600, 5100, 'Logística (tabla 23-dic-2026)', CURRENT_TIMESTAMP)
ON CONFLICT ("categoria", "subcategoria", "frontera") DO NOTHING;
