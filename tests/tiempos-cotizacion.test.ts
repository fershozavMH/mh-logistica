import { test } from "node:test";
import assert from "node:assert/strict";
import { resumir, formatoDuracion } from "../src/lib/tiempos-cotizacion";

test("resumir: promedio, mínimo y máximo en horas", () => {
  assert.deepEqual(resumir([]), { n: 0, promedioHoras: null, minHoras: null, maxHoras: null });
  const r = resumir([1, 3, 8]);
  assert.equal(r.n, 3);
  assert.equal(r.promedioHoras, 4);
  assert.equal(r.minHoras, 1);
  assert.equal(r.maxHoras, 8);
});

test("formatoDuracion: minutos, horas y días", () => {
  assert.equal(formatoDuracion(null), "—");
  assert.equal(formatoDuracion(0.25), "15 min");
  assert.equal(formatoDuracion(6.5), "6.5 h");
  assert.equal(formatoDuracion(60), "2.5 días");
});
