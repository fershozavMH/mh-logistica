-- Usuario del ERP que pidió la cotización (Compras y Ventas). Se regresa en
-- log_estimacion / log_estimacion_venta para que el ERP le avise.
ALTER TABLE "SolicitudEstimacion" ADD COLUMN "usuarioErp" TEXT;
ALTER TABLE "SolicitudEstimacionVenta" ADD COLUMN "usuarioErp" TEXT;
