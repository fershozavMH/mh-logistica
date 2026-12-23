// Días y periodos en la zona horaria del negocio (Baja California). Vercel
// corre en UTC, así que "hoy" nunca se calcula con la hora del servidor.
//
// En la base hay dos clases de fecha en los mismos campos (StatusEvent.fecha,
// Shipment.fechaEntrega...):
//   - con hora real (new Date()): cuenta para el día que era en Baja California;
//   - "solo día", de un <input type="date">: se guarda como medianoche UTC y ES
//     ese día. Leída como hora real caería a las 4-5 p.m. del día anterior, y
//     el movimiento de hoy aparecería en el cierre de ayer.

export const ZONA_HORARIA_NEGOCIO = "America/Tijuana";

const DIA_MS = 24 * 60 * 60 * 1000;

function partesEnZona(d: Date) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_HORARIA_NEGOCIO,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(d);
  const valor = (tipo: string) => Number(partes.find((p) => p.type === tipo)!.value);
  return { y: valor("year"), m: valor("month"), d: valor("day"), h: valor("hour"), min: valor("minute"), s: valor("second") };
}

export const esSoloDia = (d: Date) => d.getTime() % DIA_MS === 0;

// Día del calendario al que pertenece una fecha, como medianoche UTC.
export function diaCalendario(d: Date): Date {
  if (esSoloDia(d)) return d;
  const p = partesEnZona(d);
  return new Date(Date.UTC(p.y, p.m - 1, p.d));
}

// Hoy en Baja California, como medianoche UTC (igual que un "solo día").
export function hoyNegocio(ahora: Date = new Date()): Date {
  const p = partesEnZona(ahora);
  return new Date(Date.UTC(p.y, p.m - 1, p.d));
}

// Instante real en que empieza ese día en Baja California.
export function inicioDelDia(dia: Date): Date {
  const medianocheUtc = Date.UTC(dia.getUTCFullYear(), dia.getUTCMonth(), dia.getUTCDate());
  const desfase = (t: number) => {
    const p = partesEnZona(new Date(t));
    return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - t;
  };
  // la segunda pasada corrige los días en que cambia el horario de verano
  const intento = medianocheUtc - desfase(medianocheUtc);
  return new Date(medianocheUtc - desfase(intento));
}

const masDias = (dia: Date, n: number) =>
  new Date(Date.UTC(dia.getUTCFullYear(), dia.getUTCMonth(), dia.getUTCDate() + n));

// Condiciones de Prisma para "la fecha cae entre estos días" (ambos incluidos),
// con las dos clases de fecha. Uso: OR: enDias(desde, hasta).map((fecha) => ({ fecha }))
export function enDias(desde: Date, hasta: Date) {
  const siguiente = masDias(hasta, 1);
  return [
    { equals: masDias(desde, 0) },
    { gte: inicioDelDia(desde), lt: inicioDelDia(siguiente), not: siguiente },
  ];
}

// Lo mismo para filas que ya están en memoria.
export function caeEnDias(d: Date, desde: Date, hasta: Date): boolean {
  const dia = diaCalendario(d).getTime();
  return dia >= masDias(desde, 0).getTime() && dia <= masDias(hasta, 0).getTime();
}
