-- Valor del equipo (precio de compra, USD) que manda el ERP con la solicitud
-- de Ventas. Opcional.
ALTER TABLE "SolicitudEstimacionVenta" ADD COLUMN "precioCompra" DOUBLE PRECISION;
