import { caeEnDias, enDias } from "@/lib/fechas";
import { clasificar, pasaFiltro, SIN_CATEGORIA } from "@/lib/categorias";

// Tiempo de respuesta de Logística a las solicitudes de estimación del ERP:
// desde que Compras/Ventas la pide (o la vuelve a pedir) hasta que Logística
// manda el primer estimado. Las correcciones no cuentan. Ver EstimacionCiclo.

export interface ResumenTiempos {
  n: number;
  promedioHoras: number | null;
  minHoras: number | null;
  maxHoras: number | null;
}

export interface TiemposCotizacion {
  periodo: ResumenTiempos;
  anio: ResumenTiempos;
  // Compras (estimación antes de comprar) y Ventas (flete al cliente)
  porOrigen: { origen: string; resumen: ResumenTiempos }[];
  // categoría del ERP → sus subcategorías
  porCategoria: { categoria: string; resumen: ResumenTiempos; subcategorias: { subcategoria: string; resumen: ResumenTiempos }[] }[];
}

export interface Ciclo {
  horas: number;
  origen: string;
  categoria: string | null; // ya clasificada con el catálogo del ERP
  subcategoria: string | null;
}

// Agrupa las vueltas ya filtradas del periodo (puro, para poder probarlo).
export function agruparTiempos(delPeriodo: Ciclo[], delAnio: Ciclo[]): TiemposCotizacion {
  const porOrigen = ["Compras", "Ventas"].map((origen) => ({
    origen,
    resumen: resumir(delPeriodo.filter((c) => c.origen === origen).map((c) => c.horas)),
  }));

  const grupos = new Map<string, Ciclo[]>();
  for (const c of delPeriodo) {
    const k = c.categoria ?? SIN_CATEGORIA;
    grupos.set(k, [...(grupos.get(k) ?? []), c]);
  }
  const porCategoria = [...grupos.entries()]
    .map(([categoria, ciclos]) => {
      const subs = new Map<string, number[]>();
      for (const c of ciclos) {
        const k = c.subcategoria ?? "Sin subcategoría";
        subs.set(k, [...(subs.get(k) ?? []), c.horas]);
      }
      return {
        categoria,
        resumen: resumir(ciclos.map((c) => c.horas)),
        subcategorias: [...subs.entries()]
          .map(([subcategoria, horas]) => ({ subcategoria, resumen: resumir(horas) }))
          .sort((a, b) => b.resumen.n - a.resumen.n),
      };
    })
    .sort((a, b) => b.resumen.n - a.resumen.n);

  return {
    periodo: resumir(delPeriodo.map((c) => c.horas)),
    anio: resumir(delAnio.map((c) => c.horas)),
    porOrigen,
    porCategoria,
  };
}

export function resumir(horas: number[]): ResumenTiempos {
  if (horas.length === 0) return { n: 0, promedioHoras: null, minHoras: null, maxHoras: null };
  return {
    n: horas.length,
    promedioHoras: horas.reduce((a, b) => a + b, 0) / horas.length,
    minHoras: Math.min(...horas),
    maxHoras: Math.max(...horas),
  };
}

// "45 min", "6.5 h", "2.3 días"
export function formatoDuracion(horas: number | null): string {
  if (horas == null) return "—";
  if (horas < 1) return `${Math.max(1, Math.round(horas * 60))} min`;
  if (horas < 48) return `${horas.toFixed(1)} h`;
  return `${(horas / 24).toFixed(1)} días`;
}

export async function getTiemposCotizacion(
  from: Date,
  to: Date,
  filtro: { categoria?: string | null; subcategoria?: string | null } = {}
): Promise<TiemposCotizacion> {
  const { prisma } = await import("@/lib/prisma");
  const { getCatalogo } = await import("@/lib/categorias-server");
  const inicioAnio = new Date(Date.UTC(to.getUTCFullYear(), 0, 1));
  const [filas, catalogo] = await Promise.all([
    prisma.estimacionCiclo.findMany({
      where: { OR: enDias(inicioAnio < from ? inicioAnio : from, to).map((f) => ({ cotizadaAt: f })), descartado: false },
      select: { horas: true, origen: true, categoria: true, subcategoria: true, cotizadaAt: true },
    }),
    getCatalogo(),
  ]);
  const ciclos = filas
    .map((f) => ({ ...f, ...clasificar(f, catalogo) }))
    .filter((c) => pasaFiltro(c, filtro));
  const delPeriodo = ciclos.filter((c) => caeEnDias(c.cotizadaAt, from, to));
  const delAnio = ciclos.filter((c) => caeEnDias(c.cotizadaAt, inicioAnio, to));
  return agruparTiempos(delPeriodo, delAnio);
}
