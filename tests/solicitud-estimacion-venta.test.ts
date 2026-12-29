// Pruebas del contrato de POST /api/erp/solicitudes-estimacion-venta.
// Correr con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { solicitudVentaSchema, valorDelEquipo } from "@/lib/solicitud-estimacion-venta";

const ejemplo = JSON.parse(readFileSync(new URL("./fixtures/solicitud-estimacion-venta-ejemplo.json", import.meta.url), "utf8"));

test("acepta el objeto que propuso el ERP", () => {
  const r = solicitudVentaSchema.safeParse(ejemplo);
  assert.ok(r.success, r.success ? "" : JSON.stringify(r.error.issues));
  assert.equal(r.data.erpFilaId, "a1b2c3d4e5");
  assert.equal(r.data.equipo?.nombre, "2017 JLG 450AJ");
  assert.equal(r.data.equipo?.territorio, "Estados Unidos");
  assert.equal(r.data.cliente?.ciudadDestino, "Hermosillo");
  assert.equal(r.data.cliente?.codigoPostal, "83000");
  assert.equal(r.data.cliente?.nombreContacto, "Juan Pérez");
  assert.equal(r.data.solicitadoPor, "Vendedor de prueba");
  assert.match(r.data.notas ?? "", /obra/);
  assert.match(r.data.equipo?.fotoUrl ?? "", /^data:image\/png;base64,/);
});

test("exige erpEquipoId y erpFilaId", () => {
  const r = solicitudVentaSchema.safeParse({ equipo: { nombre: "Retro" } });
  assert.ok(!r.success);
  const rutas = r.error.issues.map((i) => i.path.join("."));
  assert.ok(rutas.includes("erpEquipoId"));
  assert.ok(rutas.includes("erpFilaId"));
});

test("exige equipo.nombre si no es cancelación", () => {
  const r = solicitudVentaSchema.safeParse({ erpEquipoId: "EQUI-1", erpFilaId: "fila-1", equipo: {} });
  assert.ok(!r.success);
  assert.deepEqual(r.error.issues.map((i) => i.path.join(".")), ["equipo.nombre"]);
});

test("null y vacíos cuentan como 'no vino', también dentro de equipo y cliente", () => {
  const r = solicitudVentaSchema.safeParse({
    erpEquipoId: "EQUI-1",
    erpFilaId: "fila-1",
    equipo: { nombre: "Retro", fotoUrl: null, categoria: "" },
    cliente: null,
  });
  assert.ok(r.success, r.success ? "" : JSON.stringify(r.error.issues));
  assert.equal(r.data.equipo?.fotoUrl, undefined);
  assert.equal(r.data.equipo?.categoria, undefined);
  assert.equal(r.data.cliente, undefined);
});

test("para cancelar basta erpEquipoId y erpFilaId", () => {
  const r = solicitudVentaSchema.safeParse({ erpEquipoId: "EQUI-1", erpFilaId: "fila-1", cancelar: true });
  assert.ok(r.success);
});

test("rechaza una foto que no es data URL de imagen ni link", () => {
  const r = solicitudVentaSchema.safeParse({ ...ejemplo, equipo: { ...ejemplo.equipo, fotoUrl: "/files/foto.jpg" } });
  assert.ok(!r.success);
});

test("estimarFleteMx: 1/0, \"1\"/\"0\" o true/false; si no viene queda sin definir", () => {
  const base = { erpEquipoId: "EQUI-1", erpFilaId: "fila-1", equipo: { nombre: "Retro" } };
  for (const [v, esperado] of [[1, true], [0, false], ["1", true], ["0", false], [true, true], [false, false]] as const) {
    const r = solicitudVentaSchema.safeParse({ ...base, estimarFleteMx: v });
    assert.ok(r.success, `valor ${JSON.stringify(v)}`);
    assert.equal(r.data.estimarFleteMx, esperado);
  }
  const sin = solicitudVentaSchema.safeParse(base);
  assert.ok(sin.success);
  assert.equal(sin.data.estimarFleteMx, undefined);
  const nulo = solicitudVentaSchema.safeParse({ ...base, estimarFleteMx: null });
  assert.ok(nulo.success);
  assert.equal(nulo.data.estimarFleteMx, undefined);
  assert.ok(!solicitudVentaSchema.safeParse({ ...base, estimarFleteMx: 2 }).success);
});

test("guarda usuarioErp (para regresarlo en log_estimacion_venta)", () => {
  const r = solicitudVentaSchema.safeParse({
    erpEquipoId: "EQUI-1",
    erpFilaId: "fila-1",
    equipo: { nombre: "Retro" },
    usuarioErp: "vendedor@machineryhunters.com",
  });
  assert.ok(r.success, r.success ? "" : JSON.stringify(r.error.issues));
  assert.equal(r.data.usuarioErp, "vendedor@machineryhunters.com");
});

test("precioCompra: valor del equipo, opcional, como número o texto", () => {
  const con = (precioCompra: unknown) =>
    solicitudVentaSchema.safeParse({ erpEquipoId: "EQUI-1", erpFilaId: "fila-1", equipo: { nombre: "Retro", precioCompra } });
  for (const [v, esperado] of [[21025, 21025], ["21025.50", 21025.5], [21025.123456, 21025.12], [null, undefined], ["", undefined]] as const) {
    const r = con(v);
    assert.ok(r.success, `valor ${JSON.stringify(v)}`);
    assert.equal(r.data.equipo?.precioCompra, esperado);
  }
  assert.ok(!con(-1).success);
  assert.ok(!con("abc").success);
});

test("valorDelEquipo: primero el de Ventas, luego el de Compras; 0 es sin dato", () => {
  assert.equal(valorDelEquipo(30000, 21025), 30000);
  assert.equal(valorDelEquipo(null, 21025), 21025);
  assert.equal(valorDelEquipo(0, 21025), 21025);
  assert.equal(valorDelEquipo(0, 0), null);
  assert.equal(valorDelEquipo(undefined, undefined), null);
});
