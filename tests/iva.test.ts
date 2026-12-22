import { test } from "node:test";
import assert from "node:assert/strict";
import { desglosarIva, resolverSeccionIva } from "../src/lib/iva";

test("desglosa hacia atrás: el monto capturado ya incluye IVA", () => {
  assert.deepEqual(desglosarIva(5000, 8), { subtotal: 4629.63, iva: 370.37, total: 5000 });
  assert.deepEqual(desglosarIva(1160, 16), { subtotal: 1000, iva: 160, total: 1160 });
  assert.deepEqual(desglosarIva(5000, 0), { subtotal: 5000, iva: 0, total: 5000 });
});

test("subtotal + IVA siempre da el total exacto en centavos", () => {
  for (let centavos = 1; centavos < 200000; centavos += 37) {
    for (const tasa of [0, 8, 16] as const) {
      const d = desglosarIva(centavos / 100, tasa);
      assert.equal(Math.round(d.subtotal * 100) + Math.round(d.iva * 100), centavos);
    }
  }
});

test("una sección con monto exige escoger tasa", () => {
  assert.throws(() => resolverSeccionIva("Importación", 5000, null), /Escoge el IVA de Importación/);
  assert.throws(() => resolverSeccionIva("Importación", 5000, ""), /Escoge el IVA/);
  assert.throws(() => resolverSeccionIva("Importación", 5000, "10"), /Escoge el IVA/);
  assert.equal(resolverSeccionIva("Importación", 5000, "0")?.tasa, 0);
  assert.equal(resolverSeccionIva("Importación", 5000, "8")?.iva, 370.37);
});

test("una sección sin monto no lleva IVA aunque llegue una tasa", () => {
  assert.equal(resolverSeccionIva("Flete México", 0, "16"), null);
  assert.equal(resolverSeccionIva("Flete México", 0, null), null);
});
