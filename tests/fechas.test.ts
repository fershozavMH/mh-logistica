import { test } from "node:test";
import assert from "node:assert/strict";
import { caeEnDias, diaCalendario, enDias, hoyNegocio, inicioDelDia } from "../src/lib/fechas";
import { formatFecha } from "../src/lib/constants";

const dia = (s: string) => new Date(`${s}T00:00:00Z`);

test("hoyNegocio: después de las 4 p.m. sigue siendo hoy en Baja California", () => {
  assert.deepEqual(hoyNegocio(new Date("2026-12-24T01:30:00Z")), dia("2026-12-23"));
  assert.deepEqual(hoyNegocio(new Date("2026-12-24T08:00:00Z")), dia("2026-12-24"));
  assert.deepEqual(hoyNegocio(new Date("2027-01-01T05:00:00Z")), dia("2026-12-31"));
});

test("inicioDelDia: horario de invierno, de verano y los días del cambio", () => {
  assert.equal(inicioDelDia(dia("2026-12-23")).toISOString(), "2026-12-23T08:00:00.000Z");
  assert.equal(inicioDelDia(dia("2026-07-01")).toISOString(), "2026-07-01T07:00:00.000Z");
  assert.equal(inicioDelDia(dia("2026-03-08")).toISOString(), "2026-03-08T08:00:00.000Z");
  assert.equal(inicioDelDia(dia("2026-11-01")).toISOString(), "2026-11-01T07:00:00.000Z");
  assert.equal(inicioDelDia(dia("2026-11-02")).toISOString(), "2026-11-02T08:00:00.000Z");
});

// aplica las condiciones de enDias() como lo haría la base
const cumple = (d: Date, desde: Date, hasta: Date) =>
  enDias(desde, hasta).some((c) =>
    "equals" in c && c.equals
      ? d.getTime() === c.equals.getTime()
      : "gte" in c && c.gte !== undefined && d >= c.gte && d < c.lt && d.getTime() !== c.not.getTime()
  );

test("enDias y caeEnDias: 'solo día' y hora real caen en el mismo día del calendario", () => {
  const casos: [string, boolean][] = [
    ["2026-12-23T00:00:00Z", true], // capturado con fecha 23
    ["2026-12-24T00:00:00Z", false], // capturado con fecha 24
    ["2026-12-24T01:00:00Z", true], // 23 a las 5 p.m.
    ["2026-12-23T07:59:59Z", false], // 22 a las 11:59 p.m.
    ["2026-12-24T07:59:59Z", true], // 23 a las 11:59 p.m.
    ["2026-12-24T08:00:00Z", false],
  ];
  for (const [f, esperado] of casos) {
    assert.equal(cumple(new Date(f), dia("2026-12-23"), dia("2026-12-23")), esperado, f);
    assert.equal(caeEnDias(new Date(f), dia("2026-12-23"), dia("2026-12-23")), esperado, f);
  }
  // periodo cuyo "hasta" viene como 23:59:59.999 UTC
  const fin = new Date("2026-12-31T23:59:59.999Z");
  assert.equal(cumple(new Date("2027-01-01T02:00:00Z"), dia("2026-12-01"), fin), true);
  assert.equal(cumple(dia("2027-01-01"), dia("2026-12-01"), fin), false);
  assert.equal(cumple(dia("2026-12-01"), dia("2026-12-01"), fin), true);
});

test("formatFecha: mismo día sin importar la zona del servidor", () => {
  assert.equal(diaCalendario(new Date("2026-12-24T01:00:00Z")).toISOString().slice(0, 10), "2026-12-23");
  assert.match(formatFecha(new Date("2026-12-24T01:00:00Z")), /^23/);
  assert.match(formatFecha(dia("2026-12-23")), /^23/);
});
