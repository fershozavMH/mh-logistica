// Semáforo de costos de importación (junta del 16-dic-2026, idea de Gabriel).
// El rango lo define Logística por categoría/subcategoría y, si el costo cambia
// según por dónde cruza, por frontera; aquí solo se evalúa. Funciones puras
// (sin base de datos) para poder probarlas.

import { normalizar, etiquetaCategoria } from "@/lib/categorias";
import { ADUANAS } from "@/lib/constants";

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
  frontera: string; // una de FRONTERAS, "" = todas
  verdeDesde: number | null; // piso del promedio; abajo sigue verde pero avisa
  verdeHasta: number;
  amarilloHasta: number;
}

// Las aduanas de la unidad por donde sí se importa.
export type Frontera = Exclude<(typeof ADUANAS)[number], "No Importación">;
export const FRONTERAS = ADUANAS.filter((a): a is Frontera => a !== "No Importación");

// La aduana de la unidad casi siempre es una de la lista, pero el ERP la manda
// como texto libre ("Mexicali / Calexico"): se reconoce por la ciudad de
// cualquiera de los dos lados.
const CIUDADES: Record<Frontera, string[]> = {
  "Calexico Ca": ["CALEXICO", "MEXICALI"],
  "Laredo Tx": ["LAREDO"],
  "El Paso Tx": ["EL PASO", "JUAREZ"],
  "San Luis Az": ["SAN LUIS"],
  "San Diego Ca": ["SAN DIEGO", "OTAY", "TIJUANA"],
};

// null si no hay aduana, no se reconoce o el texto nombra dos fronteras.
export function fronteraDe(aduana: string | null | undefined): Frontera | null {
  const n = normalizar(aduana);
  const encontradas = FRONTERAS.filter((f) => CIUDADES[f].some((c) => n.includes(c)));
  return encontradas.length === 1 ? encontradas[0] : null;
}

// Primero el rango de la subcategoría; si no hay, el de la categoría. En cada
// nivel gana el de la frontera de la unidad sobre el de todas las fronteras.
// Un rango de otra frontera nunca se usa.
export function buscarRango(
  rangos: Rango[],
  categoria: string | null,
  subcategoria: string | null,
  aduana: string | null | undefined
): Rango | null {
  if (!categoria) return null;
  const frontera = fronteraDe(aduana);
  const n = normalizar(subcategoria);
  for (const sub of n ? [n, ""] : [""]) {
    const nivel = rangos.filter((r) => r.categoria === categoria && normalizar(r.subcategoria) === sub);
    const r = (frontera && nivel.find((r) => r.frontera === frontera)) || nivel.find((r) => r.frontera === "");
    if (r) return r;
  }
  return null;
}

// Por qué una unidad quedó sin rango, para que se pueda corregir en la orden.
export function motivoSinRango(
  rangos: Rango[],
  categoria: string | null,
  subcategoria: string | null,
  aduana: string | null | undefined
): string {
  if (!categoria) return "la unidad no tiene categoría del ERP";
  const n = normalizar(subcategoria);
  const hayDeOtraFrontera = rangos.some(
    (r) => r.categoria === categoria && r.frontera !== "" && (r.subcategoria === "" || normalizar(r.subcategoria) === n)
  );
  if (!hayDeOtraFrontera) return "sin rango capturado para este tipo de equipo";
  const frontera = fronteraDe(aduana);
  if (frontera) return `sin rango capturado para ${frontera}`;
  return aduana
    ? `sin rango capturado para la aduana "${aduana}"`
    : "falta la aduana de la unidad, el rango depende de la frontera";
}

export function evaluar(montoUSD: number, rango: Rango | null): ColorSemaforo {
  if (!rango || !(montoUSD > 0)) return "sin-referencia";
  if (montoUSD <= rango.verdeHasta) return "verde";
  if (montoUSD <= rango.amarilloHasta) return "amarillo";
  return "rojo";
}

// Más barato que el promedio: sigue en verde, solo se avisa (lo pidió Jaime,
// 23-dic-2026) por si falta algo en el costo.
export function bajoPromedio(montoUSD: number, rango: Rango | null): boolean {
  return !!rango && rango.verdeDesde !== null && montoUSD > 0 && montoUSD < rango.verdeDesde;
}

const usd = (n: number) => n.toLocaleString("es-MX", { maximumFractionDigits: 0 });

export function textoBajoPromedio(r: Rango): string {
  return `Abajo del costo promedio ($${usd(r.verdeDesde ?? 0)} a $${usd(r.verdeHasta)} USD)`;
}

export function textoRango(r: Rango): string {
  const donde = r.subcategoria ? `${etiquetaCategoria(r.categoria)} / ${r.subcategoria}` : etiquetaCategoria(r.categoria);
  return `${donde}${r.frontera ? ` (${r.frontera})` : ""}: verde hasta $${usd(r.verdeHasta)} · amarillo hasta $${usd(r.amarilloHasta)} USD`;
}

// Valida lo que captura Fernando en la tabla de rangos.
export function validarRango(verdeDesde: number | null, verdeHasta: number, amarilloHasta: number): string | null {
  if (!Number.isFinite(verdeHasta) || !Number.isFinite(amarilloHasta)) return "Los dos montos son obligatorios.";
  if (verdeHasta <= 0) return "El tope de verde debe ser mayor a 0.";
  if (verdeDesde !== null && !(verdeDesde > 0 && verdeDesde <= verdeHasta)) return "El inicio del promedio debe ser mayor a 0 y no pasar del tope de verde.";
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
