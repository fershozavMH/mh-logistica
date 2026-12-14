// Pruebas del contrato de POST /api/erp/solicitudes-estimacion-venta.
// Correr con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { solicitudVentaSchema } from "@/lib/solicitud-estimacion-venta";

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
