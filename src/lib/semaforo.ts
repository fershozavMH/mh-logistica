// Semáforo de costos de importación (junta del 16-dic-2026, idea de Gabriel).
// El rango lo define Jaime por categoría/subcategoría con el histórico; aquí
// solo se evalúa. Funciones puras (sin base de datos) para poder probarlas.

import { normalizar, etiquetaCategoria } from "@/lib/categorias";

export type ColorSemaforo = "verde" | "amarillo" | "rojo" | "sin-referencia";

export const ETIQUETA_SEMAFORO: Record<ColorSemaforo, string> = {
  verde: "Verde",
  amarillo: "Amarillo",
  rojo: "Rojo",
  "sin-referencia": "Sin referencia",
};

export interface Rango {
  categoria: string;
  subcategoria: string; // "" = toda la categoría
  verdeHasta: number;
  amarilloHasta: number;
}

// Primero el rango de la subcategoría; si no hay, el de la categoría.
export function buscarRango(rangos: Rango[], categoria: string | null, subcategoria: string | null): Rango | null {
  if (!categoria) return null;
  const n = normalizar(subcategoria);
  if (n) {
    const r = rangos.find((r) => r.categoria === categoria && normalizar(r.subcategoria) === n);
    if (r) return r;
  }
  return rangos.find((r) => r.categoria === categoria && r.subcategoria === "") ?? null;
}

export function evaluar(montoUSD: number, rango: Rango | null): ColorSemaforo {
  if (!rango || !(montoUSD > 0)) return "sin-referencia";
  if (montoUSD <= rango.verdeHasta) return "verde";
  if (montoUSD <= rango.amarilloHasta) return "amarillo";
  return "rojo";
}

const usd = (n: number) => n.toLocaleString("es-MX", { maximumFractionDigits: 0 });

export function textoRango(r: Rango): string {
  const donde = r.subcategoria ? `${etiquetaCategoria(r.categoria)} / ${r.subcategoria}` : etiquetaCategoria(r.categoria);
  return `${donde}: verde hasta $${usd(r.verdeHasta)} · amarillo hasta $${usd(r.amarilloHasta)} USD`;
}

// Valida lo que captura Fernando en la tabla de rangos.
export function validarRango(verdeHasta: number, amarilloHasta: number): string | null {
  if (!Number.isFinite(verdeHasta) || !Number.isFinite(amarilloHasta)) return "Los dos montos son obligatorios.";
  if (verdeHasta <= 0) return "El tope de verde debe ser mayor a 0.";
  if (amarilloHasta < verdeHasta) return "El tope de amarillo no puede ser menor que el de verde.";
  if (amarilloHasta > 1_000_000) return "Monto fuera de rango (máximo 1,000,000 USD).";
  return null;
}

// Promedio y desviación de una lista de montos, para sugerir rangos con el
// histórico de 3 meses: verde hasta promedio + ½ desviación, amarillo hasta
// promedio + 1½ desviaciones (redondeado a 50 USD).
export function sugerirRango(montos: number[]): { n: number; promedio: number; verdeHasta: number; amarilloHasta: number } | null {
  const xs = montos.filter((m) => m > 0);
  if (xs.length === 0) return null;
  const promedio = xs.reduce((a, b) => a + b, 0) / xs.length;
  const desv = Math.sqrt(xs.reduce((a, b) => a + (b - promedio) ** 2, 0) / xs.length);
  const r50 = (n: number) => Math.ceil(n / 50) * 50;
  const verdeHasta = r50(promedio + desv / 2);
  return { n: xs.length, promedio, verdeHasta, amarilloHasta: Math.max(verdeHasta, r50(promedio + 1.5 * desv)) };
}
