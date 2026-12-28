import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agruparPorCategoria,
  CATEGORIAS_ERP,
  clasificacionDelERP,
  clasificacionParaERP,
  clasificar,
  crearCatalogo,
  etiquetaClasificacion,
  leerClasificacion,
  normalizar,
  pasaFiltro,
  valorClasificacion,
  type Subcategoria,
} from "../src/lib/categorias";
import { indiceComplejidad } from "../src/lib/constants";
import { readFileSync } from "node:fs";
import { bajoPromedio, buscarRango, evaluar, fronteraDe, motivoSinRango, sugerirRango, textoRango, validarRango, type Rango } from "../src/lib/semaforo";
import { agruparTiempos } from "../src/lib/tiempos-cotizacion";

const catalogo = crearCatalogo([
  { nombre: "TITAN", categoria: "GRUA" },
  { nombre: "ELEVADOR TIJERA", categoria: "ELEVACION" },
  { nombre: "RETROEXCAVADORA", categoria: "MAQUINARIA AMARILLA" },
  { nombre: "Bomba Fija", categoria: "CONCRETO" },
]);

test("normalizar: sin acentos, mayúsculas y espacios simples", () => {
  assert.equal(normalizar("  Grúa   Titán "), "GRUA TITAN");
  assert.equal(normalizar(null), "");
});

test("clasificar: la subcategoría del catálogo manda", () => {
  assert.deepEqual(clasificar({ subcategoria: "titan" }, catalogo), { categoria: "GRUA", subcategoria: "TITAN" });
  assert.deepEqual(clasificar({ categoria: "OTROS", subcategoria: "bomba fija" }, catalogo), {
    categoria: "CONCRETO",
    subcategoria: "Bomba Fija",
  });
});

test("clasificar: categoría del ERP, categoría vieja de la app y subcategoría mandada como categoría", () => {
  assert.deepEqual(clasificar({ categoria: "GRUA" }, catalogo), { categoria: "GRUA", subcategoria: null });
  assert.deepEqual(clasificar({ categoria: "Grúa Titán" }, catalogo), { categoria: "GRUA", subcategoria: "TITAN" });
  assert.deepEqual(clasificar({ categoria: "Elevador / Plataforma" }, catalogo), { categoria: "ELEVACION", subcategoria: null });
  assert.deepEqual(clasificar({ categoria: "Retroexcavadora" }, catalogo), {
    categoria: "MAQUINARIA AMARILLA",
    subcategoria: "RETROEXCAVADORA",
  });
  assert.deepEqual(clasificar({ categoria: "Algo raro" }, catalogo), { categoria: null, subcategoria: null });
  assert.deepEqual(clasificar({}, catalogo), { categoria: null, subcategoria: null });
});

test("pasaFiltro", () => {
  const c = { categoria: "GRUA", subcategoria: "TITAN" };
  assert.equal(pasaFiltro(c, {}), true);
  assert.equal(pasaFiltro(c, { categoria: "GRUA" }), true);
  assert.equal(pasaFiltro(c, { categoria: "CONCRETO" }), false);
  assert.equal(pasaFiltro(c, { subcategoria: "titan" }), true);
  assert.equal(pasaFiltro(c, { categoria: "GRUA", subcategoria: "CANASTILLA" }), false);
});

test("agruparPorCategoria: en el orden del ERP", () => {
  const g = agruparPorCategoria([
    { nombre: "VOLTEO", categoria: "CAMIONES" },
    { nombre: "TITAN", categoria: "GRUA" },
    { nombre: "ARTICULADA", categoria: "GRUA" },
  ]);
  assert.deepEqual(g, [
    { categoria: "GRUA", subcategorias: ["ARTICULADA", "TITAN"] },
    { categoria: "CAMIONES", subcategorias: ["VOLTEO"] },
  ]);
});

const rangos: Rango[] = [
  { categoria: "GRUA", subcategoria: "", frontera: "", verdeDesde: null, verdeHasta: 3000, amarilloHasta: 4000 },
  { categoria: "GRUA", subcategoria: "TITAN", frontera: "", verdeDesde: null, verdeHasta: 5000, amarilloHasta: 6000 },
];

test("buscarRango: subcategoría primero, luego la categoría", () => {
  assert.equal(buscarRango(rangos, "GRUA", "titan", null)?.verdeHasta, 5000);
  assert.equal(buscarRango(rangos, "GRUA", "CANASTILLA", null)?.verdeHasta, 3000);
  assert.equal(buscarRango(rangos, "GRUA", null, null)?.verdeHasta, 3000);
  assert.equal(buscarRango(rangos, "CONCRETO", null, null), null);
  assert.equal(buscarRango(rangos, null, "TITAN", null), null);
});

test("fronteraDe: valores de la app y texto libre del ERP", () => {
  assert.equal(fronteraDe("Calexico Ca"), "Calexico Ca");
  assert.equal(fronteraDe("Mexicali / Calexico"), "Calexico Ca");
  assert.equal(fronteraDe("El Paso, Texas"), "El Paso Tx");
  assert.equal(fronteraDe("Cd. Juárez"), "El Paso Tx");
  assert.equal(fronteraDe("Laredo Tx"), "Laredo Tx");
  assert.equal(fronteraDe("Calexico o El Paso"), null);
  assert.equal(fronteraDe("No Importación"), null);
  assert.equal(fronteraDe(null), null);
});

test("buscarRango: la frontera gana sobre el general y nunca se usa la de otra", () => {
  const rs: Rango[] = [
    { categoria: "GRUA", subcategoria: "", frontera: "", verdeDesde: null, verdeHasta: 1, amarilloHasta: 1 },
    { categoria: "GRUA", subcategoria: "TITAN", frontera: "El Paso Tx", verdeDesde: null, verdeHasta: 2, amarilloHasta: 2 },
    { categoria: "GRUA", subcategoria: "TITAN", frontera: "", verdeDesde: null, verdeHasta: 3, amarilloHasta: 3 },
  ];
  assert.equal(buscarRango(rs, "GRUA", "TITAN", "El Paso Tx")?.verdeHasta, 2);
  assert.equal(buscarRango(rs, "GRUA", "TITAN", "Laredo Tx")?.verdeHasta, 3);
  assert.equal(buscarRango(rs, "GRUA", "ARTICULADA", "El Paso Tx")?.verdeHasta, 1);
  assert.equal(buscarRango([rs[1]], "GRUA", "TITAN", "Calexico Ca"), null);
  assert.equal(buscarRango([rs[1]], "GRUA", "TITAN", null), null);
});

// Los rangos que mandó Logística (23-dic-2026), leídos de la migración.
const cargados: Rango[] = [
  ...readFileSync("prisma/migrations/20261224000000_rango_importacion_frontera/migration.sql", "utf8").matchAll(
    /\('rango-[^']*', '([^']*)', '([^']*)', '([^']*)', (\d+), (\d+), (\d+),/g
  ),
].map((m) => ({ categoria: m[1], subcategoria: m[2], frontera: m[3], verdeDesde: Number(m[4]), verdeHasta: Number(m[5]), amarilloHasta: Number(m[6]) }));

test("rangos de Logística: topes por tipo de equipo y frontera", () => {
  const tabla: [string, string, number, number][] = [
    ["GRUA", "ARTICULADA", 7000, 7200],
    ["GRUA", "TITAN", 6900, 7500],
    ["CONCRETO", "BOMBA DE CONCRETO", 6800, 7900],
    ["MAQUINARIA AMARILLA", "RETROEXCAVADORA", 5200, 5800],
    ["ELEVACION", "ELEVADOR ARTICULADO", 4800, 4600],
    ["ELEVACION", "ELEVADOR TELESCOPICO", 4800, 4600],
    ["ELEVACION", "ELEVADOR TIJERA", 4800, 4600],
  ];
  assert.equal(cargados.length, tabla.length * 2);
  for (const [cat, sub, calexico, elPaso] of tabla) {
    for (const [aduana, tope] of [["Calexico Ca", calexico], ["El Paso Tx", elPaso]] as const) {
      const r = buscarRango(cargados, cat, sub, aduana);
      assert.equal(evaluar(tope, r), "verde", `${sub} ${aduana}`);
      assert.equal(evaluar(tope + 1, r), "amarillo", `${sub} ${aduana}`);
      assert.equal(evaluar(tope + 500, r), "amarillo", `${sub} ${aduana}`);
      assert.equal(evaluar(tope + 501, r), "rojo", `${sub} ${aduana}`);
    }
    assert.equal(buscarRango(cargados, cat, sub, "Laredo Tx"), null);
  }
  for (const [cat, sub] of [["GRUA", "CANASTILLA"], ["CONCRETO", "TROMPO REVOLVEDOR"], ["ELEVACION", "MONTACARGAS"], ["ELEVACION", null]] as const) {
    assert.equal(buscarRango(cargados, cat, sub, "Calexico Ca"), null);
  }
  assert.equal(
    textoRango(buscarRango(cargados, "GRUA", "TITAN", "El Paso Tx")!),
    "Grúas / TITAN (El Paso Tx): verde hasta $7,500 · amarillo hasta $8,000 USD"
  );
});

test("bajoPromedio: avisa abajo del inicio del rango, pero sigue en verde", () => {
  const pisos: [string, string, number, number][] = [
    ["GRUA", "ARTICULADA", 6000, 6200],
    ["GRUA", "TITAN", 6400, 6700],
    ["CONCRETO", "BOMBA DE CONCRETO", 5800, 7000],
    ["MAQUINARIA AMARILLA", "RETROEXCAVADORA", 4500, 5200],
    ["ELEVACION", "ELEVADOR TIJERA", 4200, 3900],
  ];
  for (const [cat, sub, calexico, elPaso] of pisos) {
    for (const [aduana, piso] of [["Calexico Ca", calexico], ["El Paso Tx", elPaso]] as const) {
      const r = buscarRango(cargados, cat, sub, aduana);
      assert.equal(bajoPromedio(piso - 1, r), true);
      assert.equal(evaluar(piso - 1, r), "verde");
      assert.equal(bajoPromedio(piso, r), false);
      assert.equal(bajoPromedio(0, r), false);
    }
  }
  assert.equal(bajoPromedio(1, rangos[0]), false);
  assert.equal(bajoPromedio(1, null), false);
});

test("motivoSinRango", () => {
  assert.match(motivoSinRango(cargados, "GRUA", "TITAN", null), /falta la aduana/);
  assert.match(motivoSinRango(cargados, "GRUA", "TITAN", "Laredo Tx"), /para Laredo Tx/);
  assert.match(motivoSinRango(cargados, "GRUA", "CANASTILLA", "Calexico Ca"), /este tipo de equipo/);
  assert.match(motivoSinRango(cargados, null, null, "Calexico Ca"), /categoría del ERP/);
});

test("evaluar: verde, amarillo, rojo y sin referencia", () => {
  const r = rangos[0];
  assert.equal(evaluar(3000, r), "verde");
  assert.equal(evaluar(3000.01, r), "amarillo");
  assert.equal(evaluar(4000, r), "amarillo");
  assert.equal(evaluar(4001, r), "rojo");
  assert.equal(evaluar(5000, null), "sin-referencia");
  assert.equal(evaluar(0, r), "sin-referencia");
});

test("validarRango y sugerirRango", () => {
  assert.equal(validarRango(null, 3000, 4000), null);
  assert.ok(validarRango(null, 4000, 3000));
  assert.ok(validarRango(null, 0, 10));
  assert.ok(validarRango(null, NaN, 10));
  assert.equal(validarRango(2000, 3000, 4000), null);
  assert.ok(validarRango(3500, 3000, 4000));
  assert.equal(sugerirRango([]), null);
  const s = sugerirRango([1000, 2000, 3000])!;
  assert.equal(s.n, 3);
  assert.equal(s.promedio, 2000);
  assert.ok(s.verdeHasta >= 2000 && s.amarilloHasta >= s.verdeHasta);
  assert.equal(s.verdeHasta % 50, 0);
});

test("agruparTiempos: Compras/Ventas y categoría → subcategoría", () => {
  const ciclos = [
    { horas: 2, origen: "Compras", categoria: "GRUA", subcategoria: "TITAN" },
    { horas: 4, origen: "Compras", categoria: "GRUA", subcategoria: "TITAN" },
    { horas: 6, origen: "Ventas", categoria: "GRUA", subcategoria: null },
    { horas: 1, origen: "Ventas", categoria: null, subcategoria: null },
  ];
  const t = agruparTiempos(ciclos, ciclos);
  assert.equal(t.periodo.n, 4);
  assert.equal(t.porOrigen.find((o) => o.origen === "Compras")?.resumen.promedioHoras, 3);
  assert.equal(t.porOrigen.find((o) => o.origen === "Ventas")?.resumen.n, 2);
  const grua = t.porCategoria.find((c) => c.categoria === "GRUA")!;
  assert.equal(grua.resumen.n, 3);
  assert.deepEqual(
    grua.subcategorias.map((s) => [s.subcategoria, s.resumen.n]),
    [
      ["TITAN", 2],
      ["Sin subcategoría", 1],
    ]
  );
  assert.ok(t.porCategoria.some((c) => c.categoria === "Sin categoría"));
});

// Catálogo como queda en la base: el de dic-16 dado de baja + el vigente.
const filasDe = (migracion: string): Subcategoria[] =>
  [...readFileSync(`prisma/migrations/${migracion}/migration.sql`, "utf8").matchAll(/^ {2}\('([^']+)', '([^']+)', true, CURRENT_TIMESTAMP\)/gm)].map(
    (m) => ({ nombre: m[1], categoria: m[2] })
  );
const vigentes = filasDe("20261228180000_catalogo_categorias_erp");
const catalogoERP = crearCatalogo([
  ...filasDe("20261217170000_categorias_semaforo_descartar")
    .filter((s) => !vigentes.some((v) => v.nombre === s.nombre))
    .map((s) => ({ ...s, activo: false })),
  ...vigentes,
]);

test("catálogo del ERP del 28-dic-2026: 45 subcategorías en 7 categorías, sin duplicados", () => {
  assert.equal(vigentes.length, 45);
  assert.equal(new Set(vigentes.map((s) => normalizar(s.nombre))).size, 45);
  assert.deepEqual(new Set(vigentes.map((s) => s.categoria)), new Set(CATEGORIAS_ERP));
});

test("los 14 rangos cargados son de subcategorías vigentes, en la misma categoría", () => {
  for (const r of cargados) {
    assert.ok(vigentes.some((s) => s.nombre === r.subcategoria && s.categoria === r.categoria), r.subcategoria);
  }
});

test("clasificacionParaERP: los nombres viejos de la app salen con los del ERP", () => {
  const casos: [string, string | null, string | null][] = [
    ["Grúa Titán", "GRUA", "TITAN"],
    ["Grúa Articulada", "GRUA", "ARTICULADA"],
    ["Grúa Canastilla", "GRUA", "CANASTILLA"],
    ["Grúa RT", "GRUA", "ROUGH TERRAIN"],
    ["Grúa Todo Terreno", "GRUA", "ALL TERRAIN"],
    ["Bomba de Concreto", "CONCRETO", "BOMBA DE CONCRETO"],
    ["Trompo Revolvedor", "CONCRETO", "TROMPO REVOLVEDOR"],
    ["Camión de Volteo", "CAMIONES", "VOLTEO"],
    ["Camión Plataforma", "CAMIONES", "PLATAFORMA"],
    ["Roll Off", "CAMIONES", "ROLL OFF"],
    ["Camión (otro)", "CAMIONES", null],
    ["Otros / Accesorios", "OTROS", "ACCESORIOS"],
    ["Retroexcavadora", "MAQUINARIA AMARILLA", "RETROEXCAVADORA"],
    ["Excavadora", "MAQUINARIA AMARILLA", "EXCAVADORA"],
    ["Cargador Frontal", "MAQUINARIA AMARILLA", "CARGADOR FRONTAL"],
    ["Minicargador", "MAQUINARIA AMARILLA", "MINICARGADOR"],
    ["Montacargas", "ELEVACION", "MONTACARGAS"],
    ["Elevador / Plataforma", "ELEVACION", null],
    ["Vibrocompactador", "MAQUINARIA AMARILLA", "VIBROCOMPACTADOR"],
    ["Tractor Agrícola", "AGRICOLA", "TRACTOR"],
    ["MAQUINARIA AMARILLA", "MAQUINARIA AMARILLA", null],
    ["Algo raro", null, null],
  ];
  for (const [cat, categoria, subcategoria] of casos) {
    assert.deepEqual(clasificacionParaERP({ categoria: cat }, catalogoERP), { categoria, subcategoria }, cat);
  }
});

test("subcategorías dadas de baja: la equivalente vigente, o solo la categoría", () => {
  const casos: [string, string, string | null][] = [
    ["ROLL BACK", "GRUA", "ROLLBACK"],
    ["TROMPO REVOLVEDOR PORTATIL", "CONCRETO", "TROMPO REVOLVEDOR REMOLCABLE"],
    ["Bomba Fija", "CONCRETO", "BOMBA ESTACIONARIA"],
    ["Mini cargador", "MAQUINARIA AMARILLA", "MINICARGADOR"],
    ["MINIEXCAVADORA", "MAQUINARIA AMARILLA", "MINI EXCAVADORA"],
    ["TITAN DESMONTADA", "GRUA", "DESMONTADA"],
    ["MONTACARGAS PRINCETON", "ELEVACION", "MONTACARGAS"],
    ["ARTICULADA CON GARRA", "GRUA", null],
    ["AUTOBUS", "CAMIONES", null],
    ["PICK UP", "OTROS", null],
  ];
  for (const [sub, categoria, subcategoria] of casos) {
    assert.deepEqual(clasificacionParaERP({ subcategoria: sub }, catalogoERP), { categoria, subcategoria }, sub);
  }
  // en pantalla se sigue viendo lo que tenía
  assert.deepEqual(clasificar({ subcategoria: "PICK UP" }, catalogoERP), { categoria: "OTROS", subcategoria: "PICK UP" });
});

test("todo lo vigente entra y sale igual", () => {
  for (const s of vigentes) {
    const esperado = { categoria: s.categoria, subcategoria: s.nombre };
    assert.deepEqual(clasificacionDelERP({ categoria: s.categoria, subcategoria: s.nombre }, catalogoERP), esperado);
    assert.deepEqual(clasificacionParaERP(esperado, catalogoERP), esperado);
    assert.deepEqual(leerClasificacion(valorClasificacion(esperado)!, catalogoERP), esperado);
  }
});

test("clasificacionDelERP: normaliza, no inventa y no toca lo que no viene", () => {
  assert.deepEqual(clasificacionDelERP({ categoria: "Elevador" }, catalogoERP), { categoria: "ELEVACION", subcategoria: undefined });
  assert.deepEqual(clasificacionDelERP({ categoria: "GRUA" }, catalogoERP), { categoria: "GRUA", subcategoria: undefined });
  assert.deepEqual(clasificacionDelERP({}, catalogoERP), { categoria: undefined, subcategoria: undefined });
  assert.deepEqual(clasificacionDelERP({ categoria: "Algo raro" }, catalogoERP), { categoria: "Algo raro", subcategoria: undefined });
});

test("leerClasificacion: solo categoría, vacío y valor desconocido", () => {
  assert.deepEqual(leerClasificacion("cat:ELEVACION", catalogoERP), { categoria: "ELEVACION", subcategoria: null });
  assert.deepEqual(leerClasificacion("", catalogoERP), { categoria: null, subcategoria: null });
  assert.equal(leerClasificacion("cat:NADA", catalogoERP), undefined);
  assert.equal(leerClasificacion("Algo raro", catalogoERP), undefined);
});

test("índice de complejidad: igual que antes con los nombres viejos y con los del ERP", () => {
  const nivel = (categoria: string, millas: number) => indiceComplejidad(clasificar({ categoria }, catalogoERP), millas);
  for (const cama of ["Excavadora", "Cargador Frontal", "Otros / Accesorios", "TOPADOR FRONTAL"]) assert.equal(nivel(cama, 100), 3, cama);
  assert.equal(nivel("Grúa Titán", 1500), 1);
  assert.equal(nivel("Grúa Titán", 1501), 2);
  assert.equal(nivel("Elevador / Plataforma", 10), 1);
  assert.equal(nivel("Algo raro", 10), null);
  assert.equal(etiquetaClasificacion(clasificar({ categoria: "Grúa Titán" }, catalogoERP)), "Grúas / TITAN");
});
