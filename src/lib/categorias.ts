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
  activo?: boolean; // false = ya no está vigente en el ERP
}

export interface Clasificacion {
  categoria: string | null;
  subcategoria: string | null;
}

// Catálogo indexado por nombre normalizado.
export type Catalogo = Map<string, Subcategoria>;

export function crearCatalogo(lista: Subcategoria[]): Catalogo {
  const m: Catalogo = new Map();
  // si dos nombres se normalizan igual, gana el vigente
  for (const s of lista) if (s.activo !== false || !m.has(normalizar(s.nombre))) m.set(normalizar(s.nombre), s);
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
  "GRUA REMOLQUE": { categoria: "GRUA", subcategoria: null },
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

// Subcategorías que el ERP dio de baja (catálogo del 28-dic-2026) y la vigente
// que las reemplaza. Solo las que son el mismo equipo con otro nombre; las
// demás (GANCHO, PICK UP...) se quedan como están y ya no se mandan al ERP.
const REEMPLAZOS: Record<string, string> = {
  "ROLL BACK": "ROLLBACK",
  "TROMPO REVOLVEDOR PORTATIL": "TROMPO REVOLVEDOR REMOLCABLE",
  "BOMBA FIJA": "BOMBA ESTACIONARIA",
  "MINI CARGADOR": "MINICARGADOR",
  MINIEXCAVADORA: "MINI EXCAVADORA",
  "ARTICULADA DESMONTADA": "DESMONTADA",
  "TITAN DESMONTADA": "DESMONTADA",
  "PLUMA DESMONTADA": "DESMONTADA",
  "MONTACARGAS MOFFETT": "MONTACARGAS",
  "MONTACARGAS MUFFETT": "MONTACARGAS",
  "MONTACARGAS PRINCETON": "MONTACARGAS",
};

// La subcategoría vigente con ese nombre, su reemplazo, o la dada de baja.
function buscarSubcategoria(nombre: string, catalogo: Catalogo): Subcategoria | undefined {
  const n = normalizar(nombre);
  const s = catalogo.get(n);
  if (s && s.activo !== false) return s;
  return catalogo.get(REEMPLAZOS[n] ?? "") ?? s;
}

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
    const s = buscarSubcategoria(sub, catalogo);
    if (s) return { categoria: s.categoria, subcategoria: s.nombre };
  }
  if (cat) {
    const n = normalizar(cat);
    const erp = CATEGORIAS_ERP.find((c) => c === n);
    if (erp) return { categoria: erp, subcategoria: sub };
    const eq = EQUIVALENCIAS[n];
    if (eq) return { categoria: eq.categoria, subcategoria: sub ?? eq.subcategoria };
    const s = buscarSubcategoria(n, catalogo);
    if (s) return { categoria: s.categoria, subcategoria: sub ?? s.nombre };
  }
  return { categoria: null, subcategoria: sub };
}

// Lo que se le manda al ERP: solo nombres exactos y vigentes de su catálogo.
// Una subcategoría dada de baja o desconocida va en null, con su categoría.
export function clasificacionParaERP(
  datos: { categoria?: string | null; subcategoria?: string | null },
  catalogo: Catalogo
): Clasificacion {
  const c = clasificar(datos, catalogo);
  const s = c.subcategoria ? catalogo.get(normalizar(c.subcategoria)) : undefined;
  return { categoria: c.categoria, subcategoria: s && s.activo !== false ? s.nombre : null };
}

// Lo que manda el ERP, guardado con los nombres del catálogo. Lo que no se
// reconoce se guarda tal cual; lo que no viene no se toca (undefined).
export function clasificacionDelERP(
  datos: { categoria?: string; subcategoria?: string },
  catalogo: Catalogo
): { categoria?: string; subcategoria?: string } {
  const c = clasificar(datos, catalogo);
  if (!c.categoria) return { categoria: datos.categoria, subcategoria: datos.subcategoria };
  return { categoria: c.categoria, subcategoria: c.subcategoria ?? undefined };
}

// "Grúas / TITAN", "Elevación" o "Sin categoría"
export function etiquetaClasificacion(c: Clasificacion): string {
  return c.subcategoria ? `${etiquetaCategoria(c.categoria)} / ${c.subcategoria}` : etiquetaCategoria(c.categoria);
}

// Valor de la lista desplegable cuando solo se sabe la categoría ("Elevación",
// sin decir de qué tipo): "cat:ELEVACION".
export const PREFIJO_CATEGORIA = "cat:";

export function valorClasificacion(c: Clasificacion): string | null {
  return c.subcategoria ?? (c.categoria ? `${PREFIJO_CATEGORIA}${c.categoria}` : null);
}

// Lo elegido en la lista → campos a guardar. undefined = valor desconocido (no
// se toca lo que ya tenía el registro).
export function leerClasificacion(valor: string, catalogo: Catalogo): Clasificacion | undefined {
  const v = valor.trim();
  if (!v) return { categoria: null, subcategoria: null };
  if (v.startsWith(PREFIJO_CATEGORIA)) {
    const cat = CATEGORIAS_ERP.find((c) => c === v.slice(PREFIJO_CATEGORIA.length));
    return cat && { categoria: cat, subcategoria: null };
  }
  const s = catalogo.get(normalizar(v));
  return s && { categoria: s.categoria, subcategoria: s.nombre };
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
