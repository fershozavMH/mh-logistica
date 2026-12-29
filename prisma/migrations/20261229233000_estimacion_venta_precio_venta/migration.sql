-- Precio de venta del equipo ("Precio de la Unidad" de la fila, USD): es el
-- valor que ve Logística al cotizar. Opcional.
ALTER TABLE "SolicitudEstimacionVenta" ADD COLUMN "precioVenta" DOUBLE PRECISION;
