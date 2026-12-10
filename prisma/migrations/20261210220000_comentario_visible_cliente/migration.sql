-- Notas que Logística marca como visibles para el cliente en su link de seguimiento.
ALTER TABLE "Comment" ADD COLUMN "visibleCliente" BOOLEAN NOT NULL DEFAULT false;
