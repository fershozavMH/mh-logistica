import { z } from "zod";
import { textoCorto, monto } from "@/lib/validacion";

// Contrato de POST /api/erp/solicitudes-estimacion (lo que manda el ERP al
// pulsar "Solicitar estimación a Logística"). Todo es opcional salvo
// erpEquipoId, para no romper solicitudes que no traigan los campos nuevos.

// "2017" o 2017 → 2017. Vacío → undefined.
const anio = z
  .union([z.number(), z.string().trim()])
  .optional()
  .transform((v, ctx) => {
    if (v === undefined || v === "") return undefined;
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isInteger(n) || n < 1900 || n > 2100) {
      ctx.addIssue({ code: "custom", message: "debe ser un año entre 1900 y 2100" });
      return z.NEVER;
    }
    return n;
  });

// "2026-12-05" → Date a medianoche UTC (columna DATE). Vacío → undefined.
const fechaDia = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
    if (!d || Number.isNaN(d.getTime()) || d.getUTCDate() !== +m![3]) {
      ctx.addIssue({ code: "custom", message: "debe ser una fecha AAAA-MM-DD" });
      return z.NEVER;
    }
    return d;
  });

// La foto puede venir como data URL (base64) o como link http(s). Hasta ~4 MB
// (el límite del body). Que sea imagen válida se revisa después, al guardarla.
export const foto = z
  .string()
  .trim()
  .max(4 * 1024 * 1024)
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    if (/^data:image\//i.test(v) || /^https?:\/\//i.test(v)) return v;
    ctx.addIssue({ code: "custom", message: "debe ser un data URL de imagen o un link http(s)" });
    return z.NEVER;
  });

// Acepta número o texto numérico ("22500.00") para no depender del serializador del ERP.
export const montoFlexible = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v === "" || v === null ? undefined : v),
  monto.optional()
);

// Frappe manda null en campos vacíos: se tratan como "no vino".
export const sinNulos = (v: unknown) =>
  v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null))
    : v;

export const solicitudSchema = z.preprocess(sinNulos, z.object({
  erpEquipoId: z.string({ message: "es obligatorio" }).trim().min(1, "es obligatorio").max(100),
  equipoDescripcion: textoCorto(),
  nombre: textoCorto(),
  serie: textoCorto(100),
  proveedor: textoCorto(),
  anio,
  modelo: textoCorto(100),
  // tipo de máquina (retro, grúa, elevador...) para los tiempos por categoría
  categoria: textoCorto(100),
  // subcategoría del catálogo del ERP (MH Sub Categoria Equipo, ej. "TITAN")
  subcategoria: textoCorto(140),
  fotoUrl: foto,
  origenCiudad: textoCorto(150),
  fronteraCiudad: textoCorto(150),
  destinoEstado: textoCorto(100),
  destinoCiudad: textoCorto(150),
  fechaDisponibilidad: fechaDia,
  precioCompra: montoFlexible,
  comprador: textoCorto(150),
  solicitadoPor: textoCorto(150),
  // Usuario del ERP que pidió la cotización. Se regresa tal cual en
  // log_estimacion para que el ERP le avise con un comentario.
  usuarioErp: textoCorto(150),
  notas: textoCorto(1000),
  cancelar: z.boolean().optional(),
}));

export type SolicitudEntrante = z.infer<typeof solicitudSchema>;
