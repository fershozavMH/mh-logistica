// Categorías de equipo del ERP (acuerdo de la junta del 16-dic-2026).
//
// El ERP tiene dos niveles: MH Categoria Equipo (GRUA, CONCRETO, ELEVACION,
// MAQUINARIA AMARILLA, CAMIONES, AGRICOLA, OTROS) y MH Sub Categoria Equipo
// (TITAN, ELEVADOR TIJERA, RETROEXCAVADORA...), cada subcategoría con su
// categoría. El catálogo vive en la tabla SubcategoriaEquipo (se sincroniza
// desde el ERP). Este archivo solo tiene funciones puras para poder probarlas
// sin base de datos; la carga está en categorias-server.ts.

export const CATEGORIAS_ERP = [
  "GRUA",
  "CONCRETO",
  "ELEVACION",
  "MAQUINARIA AMARILLA",
  "CAMIONES",
  "AGRICOLA",
  "OTROS",
] as const;

export const ETIQUETA_CATEGORIA: Record<string, string> = {
  GRUA: "Grúas",
  CONCRETO: "Concreto",
  ELEVACION: "Elevación",
  "MAQUINARIA AMARILLA": "Maquinaria amarilla",
  CAMIONES: "Camiones",
  AGRICOLA: "Agrícola",
  OTROS: "Otros",
};

export const SIN_CATEGORIA = "Sin categoría";

export function etiquetaCategoria(c: string | null | undefined): string {
  if (!c) return SIN_CATEGORIA;
  return ETIQUETA_CATEGORIA[c] ?? c;
}

// "Grúa Titán" → "GRUA TITAN": mayúsculas, sin acentos ni espacios dobles.
export function normalizar(v: string | null | undefined): string {
  return (v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

export interface Subcategoria {
  nombre: string;
  categoria: string;
}

export interface Clasificacion {
  categoria: string | null;
  subcategoria: string | null;
}

// Catálogo indexado por nombre normalizado.
export type Catalogo = Map<string, Subcategoria>;

export function crearCatalogo(lista: Subcategoria[]): Catalogo {
  const m: Catalogo = new Map();
  for (const s of lista) m.set(normalizar(s.nombre), s);
  return m;
}

// Categorías que ya no existen en el ERP (las viejas, hoy deshabilitadas) y
// la lista anterior de la app (CATEGORIAS_CAMION / CATEGORIAS_AMARILLO), con
// su equivalente en el catálogo actual. Las que se llaman igual que una
// subcategoría (EXCAVADORA, ROLL OFF...) no hacen falta aquí.
const EQUIVALENCIAS: Record<string, Clasificacion> = {
  // lista de la app
  "GRUA TITAN": { categoria: "GRUA", subcategoria: "TITAN" },
  "GRUA ARTICULADA": { categoria: "GRUA", subcategoria: "ARTICULADA" },
  "GRUA CANASTILLA": { categoria: "GRUA", subcategoria: "CANASTILLA" },
  "GRUA RT": { categoria: "GRUA", subcategoria: "ROUGH TERRAIN" },
  "GRUA TODO TERRENO": { categoria: "GRUA", subcategoria: "ALL TERRAIN" },
  "CAMION DE VOLTEO": { categoria: "CAMIONES", subcategoria: "VOLTEO" },
  "CAMION PLATAFORMA": { categoria: "CAMIONES", subcategoria: "PLATAFORMA" },
  "CAMION (OTRO)": { categoria: "CAMIONES", subcategoria: null },
  "OTROS / ACCESORIOS": { categoria: "OTROS", subcategoria: "ACCESORIOS" },
  "ELEVADOR / PLATAFORMA": { categoria: "ELEVACION", subcategoria: null },
  "TRACTOR AGRICOLA": { categoria: "AGRICOLA", subcategoria: "TRACTOR" },
  // categorías viejas del ERP
  "GRUA ARRASTRE": { categoria: "GRUA", subcategoria: "ARRASTRE" },
  "GRUA BROCA": { categoria: "GRUA", subcategoria: "BROCA" },
  "GRUA REMOLQUE": { categoria: "GRUA", subcategoria: "REMOLQUE" },
  "CAMION CAJA SECA": { categoria: "CAMIONES", subcategoria: "CAJA SECA" },
  "CAMION CHASIS": { categoria: "CAMIONES", subcategoria: "CHASIS" },
  "CAMION DE SERVICIO": { categoria: "CAMIONES", subcategoria: "SERVICIO" },
  "CAMION RECOLECTOR": { categoria: "CAMIONES", subcategoria: "RECOLECTOR" },
  "CAMION REFRIGERADO": { categoria: "CAMIONES", subcategoria: "REFRIGERADO" },
  CARGADOR: { categoria: "MAQUINARIA AMARILLA", subcategoria: "CARGADOR FRONTAL" },
  COMPACTADORA: { categoria: "MAQUINARIA AMARILLA", subcategoria: "VIBROCOMPACTADOR" },
  ELEVADOR: { categoria: "ELEVACION", subcategoria: null },
  GENERADOR: { categoria: "OTROS", subcategoria: "GENERADORES" },
  REFACCIONES: { categoria: "OTROS", subcategoria: "REFACCION" },
};

// Saca categoría y subcategoría del ERP de lo que traiga un registro:
//   1. subcategoría que existe en el catálogo → su categoría;
//   2. categoría que ya es del ERP (GRUA...) → esa, con la subcategoría tal cual;
//   3. categoría vieja (de la app o del ERP) → su equivalente;
//   4. categoría que en realidad es una subcategoría (el ERP mandaba "Retroexcavadora").
// Si nada coincide, categoria = null (cuenta como "Sin categoría").
export function clasificar(
  datos: { categoria?: string | null; subcategoria?: string | null },
  catalogo: Catalogo
): Clasificacion {
  const sub = datos.subcategoria?.trim() || null;
  const cat = datos.categoria?.trim() || null;

  if (sub) {
    const s = catalogo.get(normalizar(sub));
    if (s) return { categoria: s.categoria, subcategoria: s.nombre };
  }
  if (cat) {
    const n = normalizar(cat);
    const erp = CATEGORIAS_ERP.find((c) => c === n);
    if (erp) return { categoria: erp, subcategoria: sub };
    const eq = EQUIVALENCIAS[n];
    if (eq) return { categoria: eq.categoria, subcategoria: sub ?? eq.subcategoria };
    const s = catalogo.get(n);
    if (s) return { categoria: s.categoria, subcategoria: sub ?? s.nombre };
  }
  return { categoria: null, subcategoria: sub };
}

// ¿El registro pasa el filtro de Reportes? (categoría y/o subcategoría vacías = todas)
export function pasaFiltro(c: Clasificacion, filtro: { categoria?: string | null; subcategoria?: string | null }): boolean {
  if (filtro.categoria && c.categoria !== filtro.categoria) return false;
  if (filtro.subcategoria && normalizar(c.subcategoria) !== normalizar(filtro.subcategoria)) return false;
  return true;
}

// Para los <select>: categorías en el orden del ERP, cada una con sus subcategorías.
export function agruparPorCategoria(lista: Subcategoria[]): { categoria: string; subcategorias: string[] }[] {
  const orden = [...CATEGORIAS_ERP] as string[];
  const grupos = new Map<string, string[]>();
  for (const s of lista) grupos.set(s.categoria, [...(grupos.get(s.categoria) ?? []), s.nombre]);
  return [...grupos.entries()]
    .sort(([a], [b]) => (orden.indexOf(a) === -1 ? 99 : orden.indexOf(a)) - (orden.indexOf(b) === -1 ? 99 : orden.indexOf(b)))
    .map(([categoria, subs]) => ({ categoria, subcategorias: subs.sort((a, b) => a.localeCompare(b, "es")) }));
}
