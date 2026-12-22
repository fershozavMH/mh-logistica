import { test } from "node:test";
import assert from "node:assert/strict";
import { desglosarFleteUSA, FLETE_USA_SLOTS, gastoFleteUSAPerteneceASlot } from "../src/lib/constants";

test("Seguro, Permiso y Placas son conceptos separados", () => {
  for (const [key, label] of [["seguro", "Seguro"], ["permiso", "Permiso"], ["placas", "Placas"]] as const) {
    const duenos = FLETE_USA_SLOTS.filter((s) => gastoFleteUSAPerteneceASlot(label, s.key)).map((s) => s.key);
    assert.deepEqual(duenos, [key]);
  }
});

test("desglose: un renglón por concepto, con centavos, y suma lo mismo que fleteUSA", () => {
  const gastos = [
    { concepto: "Viáticos efectivo", monto: 200 },
    { concepto: "Vuelos", monto: 300.55 },
    { concepto: "Seguro", monto: 50.1 },
    { concepto: "Permiso", monto: 60.2 },
    { concepto: "Placas", monto: 70.3 },
    { concepto: "Pago operador: Juan", monto: 400 },
  ];
  const total = gastos.reduce((a, g) => a + g.monto, 0);
  const d = desglosarFleteUSA(gastos, total);
  assert.deepEqual(d.map((r) => r.clave), ["viaticos", "vuelos", "seguro", "permiso", "placas", "operador"]);
  assert.equal(d[1].monto, 300.55);
  assert.equal(d[5].concepto, "Pago operador: Juan");
  assert.ok(Math.abs(d.reduce((a, r) => a + r.monto, 0) - total) < 0.005);
});

test("desglose: gastos viejos juntos o sin concepto fijo no se pierden", () => {
  assert.deepEqual(
    desglosarFleteUSA(
      [
        { concepto: "Seguro/Permiso/Placas", monto: 150 },
        { concepto: "Monto previo (antes del desglose)", monto: 900 },
      ],
      1050
    ).map((r) => r.clave),
    ["seguro_permiso_placas", "otros"]
  );
});

test("desglose: sin gastos va un renglón con el monto completo, o ninguno si es 0", () => {
  assert.deepEqual(desglosarFleteUSA([], 1200.5), [{ clave: "flete_usa", concepto: "Flete USA", monto: 1200.5 }]);
  assert.deepEqual(desglosarFleteUSA([], 0), []);
});
