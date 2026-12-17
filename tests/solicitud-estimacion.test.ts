// Pruebas del contrato de POST /api/erp/solicitudes-estimacion.
// Correr con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { solicitudSchema } from "@/lib/solicitud-estimacion";
import { normalizarFoto } from "@/lib/imagenes";
import { codigoEquipo } from "@/lib/erp-equipo";

const ejemplo = JSON.parse(readFileSync(new URL("./fixtures/solicitud-estimacion-ejemplo.json", import.meta.url), "utf8"));

test("acepta el JSON de ejemplo del ERP con los campos nuevos", () => {
  const r = solicitudSchema.safeParse(ejemplo);
  assert.ok(r.success, r.success ? "" : JSON.stringify(r.error.issues));
  const d = r.data;
  assert.equal(codigoEquipo(d.erpEquipoId), "EQUI-002710");
  assert.equal(d.anio, 2017);
  assert.equal(d.modelo, "450AJ");
  assert.equal(d.fronteraCiudad, "Mexicali / Calexico");
  assert.equal(d.destinoEstado, "Baja California Norte");
  assert.equal(d.destinoCiudad, "Mexicali");
  assert.equal(d.origenCiudad, "Fullerton");
  assert.equal(d.fechaDisponibilidad?.toISOString(), "2026-12-05T00:00:00.000Z");
  assert.equal(d.precioCompra, 22500);
  assert.equal(d.comprador, "Josue Acosta");
  assert.match(d.fotoUrl ?? "", /^data:image\/png;base64,/);
});

test("sigue aceptando una solicitud vieja sin los campos nuevos", () => {
  const r = solicitudSchema.safeParse({ erpEquipoId: "EQUI-002077", equipoDescripcion: "Trompo 2007", precioCompra: 21025 });
  assert.ok(r.success);
  assert.equal(r.data.anio, undefined);
  assert.equal(r.data.fechaDisponibilidad, undefined);
  assert.equal(r.data.fotoUrl, undefined);
});

test("trata null y vacíos como 'no vino'", () => {
  const r = solicitudSchema.safeParse({ erpEquipoId: "EQUI-1", anio: null, fechaDisponibilidad: "", fotoUrl: null, destinoCiudad: "" });
  assert.ok(r.success);
  assert.equal(r.data.anio, undefined);
  assert.equal(r.data.fechaDisponibilidad, undefined);
  assert.equal(r.data.destinoCiudad, undefined);
});

test("acepta año y precio como número o texto", () => {
  const r = solicitudSchema.safeParse({ erpEquipoId: "EQUI-1", anio: 2019, precioCompra: "22500.50" });
  assert.ok(r.success);
  assert.equal(r.data.anio, 2019);
  assert.equal(r.data.precioCompra, 22500.5);
});

test("rechaza datos inválidos con mensaje claro", () => {
  for (const malo of [{ anio: "dos mil" }, { anio: 1800 }, { fechaDisponibilidad: "05/12/2026" }, { fechaDisponibilidad: "2026-02-30" }, { fotoUrl: "foto.jpg" }, { precioCompra: -1 }]) {
    const r = solicitudSchema.safeParse({ erpEquipoId: "EQUI-1", ...malo });
    assert.equal(r.success, false, `debió rechazar ${JSON.stringify(malo)}`);
  }
  assert.equal(solicitudSchema.safeParse({}).success, false);
});

test("la foto del ejemplo se normaliza a WebP antes de guardarse", async () => {
  const webp = await normalizarFoto(ejemplo.fotoUrl);
  assert.match(webp ?? "", /^data:image\/webp;base64,/);
  await assert.rejects(normalizarFoto("data:image/jpeg;base64,bm8gZXMgdW5hIGltYWdlbg=="));
});

test("acepta categoria opcional", () => {
  const r = solicitudSchema.safeParse({ erpEquipoId: "(EQUI-1) - X", categoria: "Retroexcavadora" });
  assert.ok(r.success);
  assert.equal(r.data.categoria, "Retroexcavadora");
});

test("guarda usuarioErp (para regresarlo en log_estimacion); null o vacío = no vino", () => {
  const r = solicitudSchema.safeParse({ erpEquipoId: "EQUI-002077", usuarioErp: " comprador@machineryhunters.com " });
  assert.ok(r.success);
  assert.equal(r.data.usuarioErp, "comprador@machineryhunters.com");
  for (const usuarioErp of [null, ""]) {
    const v = solicitudSchema.safeParse({ erpEquipoId: "EQUI-002077", usuarioErp });
    assert.ok(v.success);
    assert.equal(v.data.usuarioErp, undefined);
  }
});
