import { test } from "node:test";
import assert from "node:assert/strict";
import { clasificar, crearCatalogo, normalizar, pasaFiltro, agruparPorCategoria } from "../src/lib/categorias";
import { buscarRango, evaluar, sugerirRango, validarRango, type Rango } from "../src/lib/semaforo";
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
  { categoria: "GRUA", subcategoria: "", verdeHasta: 3000, amarilloHasta: 4000 },
  { categoria: "GRUA", subcategoria: "TITAN", verdeHasta: 5000, amarilloHasta: 6000 },
];

test("buscarRango: subcategoría primero, luego la categoría", () => {
  assert.equal(buscarRango(rangos, "GRUA", "titan")?.verdeHasta, 5000);
  assert.equal(buscarRango(rangos, "GRUA", "CANASTILLA")?.verdeHasta, 3000);
  assert.equal(buscarRango(rangos, "GRUA", null)?.verdeHasta, 3000);
  assert.equal(buscarRango(rangos, "CONCRETO", null), null);
  assert.equal(buscarRango(rangos, null, "TITAN"), null);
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
  assert.equal(validarRango(3000, 4000), null);
  assert.ok(validarRango(4000, 3000));
  assert.ok(validarRango(0, 10));
  assert.ok(validarRango(NaN, 10));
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
