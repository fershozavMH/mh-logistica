import { prisma } from "@/lib/prisma";
import { crearCatalogo, clasificar, type Catalogo, type Clasificacion, type Subcategoria } from "@/lib/categorias";
import { buscarRango, fronteraDe, motivoSinRango, type Frontera, type Rango } from "@/lib/semaforo";

// Catálogo de subcategorías activas (tabla SubcategoriaEquipo).
export async function getSubcategorias(): Promise<Subcategoria[]> {
  return prisma.subcategoriaEquipo.findMany({
    where: { activo: true },
    select: { nombre: true, categoria: true },
    orderBy: { nombre: "asc" },
  });
}

export async function getCatalogo(): Promise<Catalogo> {
  // incluye las inactivas: un registro viejo puede traer una que ya se dio de baja
  const todas = await prisma.subcategoriaEquipo.findMany({ select: { nombre: true, categoria: true, activo: true } });
  return crearCatalogo(todas);
}

export async function clasificarCon(datos: { categoria?: string | null; subcategoria?: string | null }): Promise<Clasificacion> {
  return clasificar(datos, await getCatalogo());
}

export async function getRangos(): Promise<Rango[]> {
  return prisma.rangoImportacion.findMany({
    select: { categoria: true, subcategoria: true, frontera: true, verdeDesde: true, verdeHasta: true, amarilloHasta: true },
  });
}

// Rango de importación de una solicitud de Por cotizar, o por qué no lo tiene.
export function referenciaImportacion(
  s: { categoria?: string | null; subcategoria?: string | null; aduana: string | null },
  catalogo: Catalogo,
  rangos: Rango[]
) {
  const c = clasificar(s, catalogo);
  return {
    rango: buscarRango(rangos, c.categoria, c.subcategoria, s.aduana),
    motivo: motivoSinRango(rangos, c.categoria, c.subcategoria, s.aduana),
  };
}

// Costo de importación (USD) de cada unidad que tuvo una orden de pago con
// Importación en los últimos `dias` días (sin canceladas ni eliminadas), ya
// clasificada. Base para sugerir rangos del semáforo.
export async function getHistoricoImportacion(dias = 90): Promise<{ categoria: string | null; subcategoria: string | null; frontera: Frontera | null; monto: number }[]> {
  const desde = new Date(Date.now() - dias * 24 * 3600 * 1000);
  const unidades = await prisma.shipment.findMany({
    where: {
      costoImportacion: { gt: 0 },
      paymentOrders: {
        some: { costoImportacion: { gt: 0 }, fechaGenerada: { gte: desde }, estatusPago: { not: "Cancelada" }, eliminadaAt: null },
      },
    },
    select: { categoria: true, subcategoria: true, aduana: true, costoImportacion: true },
  });
  const catalogo = await getCatalogo();
  return unidades.map((u) => ({ ...clasificar(u, catalogo), frontera: fronteraDe(u.aduana), monto: u.costoImportacion }));
}
