import { prisma } from "@/lib/prisma";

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
  porCategoria: { categoria: string; resumen: ResumenTiempos }[];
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

export async function getTiemposCotizacion(from: Date, to: Date): Promise<TiemposCotizacion> {
  const inicioAnio = new Date(Date.UTC(to.getUTCFullYear(), 0, 1));
  const ciclosAnio = await prisma.estimacionCiclo.findMany({
    where: { cotizadaAt: { gte: inicioAnio, lte: to } },
    select: { horas: true, categoria: true, cotizadaAt: true },
  });
  const delPeriodo = ciclosAnio.filter((c) => c.cotizadaAt >= from && c.cotizadaAt <= to);

  const grupos = new Map<string, number[]>();
  for (const c of delPeriodo) {
    const k = c.categoria?.trim() || "Sin categoría";
    grupos.set(k, [...(grupos.get(k) ?? []), c.horas]);
  }

  return {
    periodo: resumir(delPeriodo.map((c) => c.horas)),
    anio: resumir(ciclosAnio.map((c) => c.horas)),
    porCategoria: [...grupos.entries()]
      .map(([categoria, horas]) => ({ categoria, resumen: resumir(horas) }))
      .sort((a, b) => b.resumen.n - a.resumen.n),
  };
}
