import { test } from "node:test";
import assert from "node:assert/strict";
import { construirFactura, type OrdenParaFactura } from "../src/lib/factura";
import { CONCEPTO_MONTO_PREVIO, FLETE_USA_SLOTS } from "../src/lib/constants";
import { SECCION_FLETE_MX, SECCION_IMPORTACION } from "../src/lib/iva";
import { totalCostos } from "../src/lib/costos";

const base: OrdenParaFactura = {
  shipmentId: "s1", montoIva: 0, tasaIvaImportacion: null, tasaIvaFleteMx: null, tasaIvaGeneral: null,
  gastosFleteUSA: [], gastosGenerales: [],
  costoFleteUSA: 0, costoImportacion: 0, costoBondCanada: 0, costoParkingCruce: 0, costoManiobras: 0,
  costoFleteMx: 0, costoFleteMxReparacion: 0, costoFleteMxOperador: 0, costoFleteMxOtros: 0,
  costoPermiso: 0, costoSeguro: 0, costoPlacas: 0, costoRepuveTitulo: 0,
};

test("un renglón por concepto, con categoría y producto de Finanzas", () => {
  const f = construirFactura({
    ...base,
    costoFleteUSA: 450.1,
    gastosFleteUSA: [
      { concepto: "Seguro", monto: 50.1 },
      { concepto: "Pago operador: Juan", monto: 400 },
    ],
    costoImportacion: 4500, costoParkingCruce: 500, tasaIvaImportacion: 8,
    costoFleteMx: 1160, costoFleteMxReparacion: 232, tasaIvaFleteMx: 16,
  })!;
  assert.deepEqual(f.renglones.map((r) => [r.categoria, r.producto, r.subtotal, r.iva, r.total]), [
    ["1. Flete USA", "Seguro/Permiso/Placas", 50.1, 0, 50.1],
    ["1. Flete USA", "Pago operador", 400, 0, 400],
    ["2. Importación", "Importación", 4166.67, 333.33, 4500],
    ["2. Importación", "Parking/Cruce", 462.96, 37.04, 500],
    ["3. Flete MX", "Flete MX", 1000, 160, 1160],
    ["3. Flete MX", "Reparación/Refacción", 200, 32, 232],
  ]);
  assert.deepEqual([f.subtotal, f.iva, f.total], [6279.73, 562.37, 6842.1]);
});

test("los renglones siempre suman el total y el IVA de la sección", () => {
  for (let i = 1; i < 400; i++) {
    const o = {
      ...base,
      costoImportacion: (i * 737) / 100, costoBondCanada: (i * 311) / 100, costoParkingCruce: (i * 13) / 100,
      costoManiobras: (i * 97) / 100, costoRepuveTitulo: 0.01, tasaIvaImportacion: i % 2 ? 8 : 16,
    };
    const f = construirFactura(o)!;
    const total = Math.round(totalCostos(o) * 100);
    assert.equal(Math.round(f.total * 100), total);
    assert.equal(Math.round((f.subtotal + f.iva) * 100), total);
    assert.equal(f.subtotal, Math.round((total / (1 + o.tasaIvaImportacion / 100)) ) / 100);
    for (const r of f.renglones) assert.ok(r.iva >= 0 && r.subtotal >= 0);
  }
});

test("Bond/Canadá va al producto Permiso de Importación", () => {
  const f = construirFactura({ ...base, costoBondCanada: 100, tasaIvaImportacion: 0 })!;
  assert.equal(f.renglones.length, 1);
  assert.equal(f.renglones[0].categoria, "2. Importación");
  assert.equal(f.renglones[0].producto, "Permiso");
});

test("Flete USA sin desglosar va en un solo renglón; nada en ceros", () => {
  const f = construirFactura({ ...base, costoFleteUSA: 1200 })!;
  assert.deepEqual(f.renglones.map((r) => [r.producto, r.total]), [["Flete USA", 1200]]);
});

test("gasto general sin unidad: fuera de costos, sin producto", () => {
  const f = construirFactura({
    ...base, shipmentId: null, tasaIvaGeneral: 16, montoIva: 160, gastosGenerales: [{ descripcion: "Renta", monto: 1160 }],
  })!;
  assert.deepEqual(f.renglones, [
    { categoria: "Gasto general", producto: null, concepto: "Renta", subtotal: 1000, tasaIva: 16, iva: 160, total: 1160 },
  ]);
});

test("órdenes anteriores al IVA no llevan factura", () => {
  assert.equal(construirFactura({ ...base, montoIva: null, costoImportacion: 100 }), null);
});

test("se pueden capturar todos los productos de la lista de Finanzas", () => {
  const gastos = FLETE_USA_SLOTS.map((s) => ({ concepto: s.label, monto: 10 }));
  const f = construirFactura({
    ...base,
    gastosFleteUSA: gastos, costoFleteUSA: gastos.length * 10, tasaIvaImportacion: 8, tasaIvaFleteMx: 16,
    ...Object.fromEntries([...SECCION_IMPORTACION.rubros, ...SECCION_FLETE_MX.rubros].map((r) => [r.campo, 10])),
  })!;
  assert.deepEqual([...new Set(f.renglones.map((r) => `${r.categoria} > ${r.producto}`))].sort(), [
    "1. Flete USA > Flete USA", "1. Flete USA > Viáticos efectivo", "1. Flete USA > Vuelos",
    "1. Flete USA > Seguro/Permiso/Placas", "1. Flete USA > Gastos generales",
    "1. Flete USA > Reparación/Refacción", "1. Flete USA > Pago operador",
    "2. Importación > Importación", "2. Importación > Permiso", "2. Importación > Maniobra/Reparación",
    "2. Importación > Repuve/Título", "2. Importación > Parking/Cruce",
    "3. Flete MX > Flete MX", "3. Flete MX > Reparación/Refacción", "3. Flete MX > Pago operador", "3. Flete MX > Otros Gastos",
  ].sort());
});

test("el monto previo al desglose es Flete USA, no gastos generales", () => {
  const f = construirFactura({ ...base, costoFleteUSA: 900, gastosFleteUSA: [{ concepto: CONCEPTO_MONTO_PREVIO, monto: 900 }] })!;
  assert.equal(f.renglones[0].producto, "Flete USA");
});
