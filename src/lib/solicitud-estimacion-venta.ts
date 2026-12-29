import { z } from "zod";
import { redondear2, textoCorto } from "@/lib/validacion";
import { foto, montoFlexible, sinNulos } from "@/lib/solicitud-estimacion";

// Contrato de POST /api/erp/solicitudes-estimacion-venta: lo que manda el ERP
// cuando Ventas pide a Logística cuánto cuesta llevar un equipo a un cliente.
// Obligatorios: erpEquipoId, erpFilaId y equipo.nombre (salvo al cancelar).
// Lo demás es opcional; null o "" cuentan como "no vino" (Frappe manda null).

const objeto = <T extends z.ZodRawShape>(shape: T) => z.preprocess(sinNulos, z.object(shape));

const id = (max = 140) => z.string({ message: "es obligatorio" }).trim().min(1, "es obligatorio").max(max);

// Montos solo informativos: si traen más de 2 decimales (conversión de moneda en
// el ERP) se redondean en vez de rechazar la solicitud.
const montoInformativo = z.preprocess((v) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? redondear2(n) : v;
}, montoFlexible);

export const solicitudVentaSchema = objeto({
  erpEquipoId: id(),
  erpFilaId: id(),
  equipo: objeto({
    nombre: textoCorto(300),
    categoria: textoCorto(100),
    subcategoria: textoCorto(140),
    fotoUrl: foto,
    ciudad: textoCorto(150),
    territorio: textoCorto(150),
    ciudadImportacion: textoCorto(150),
    // Valor del equipo al cotizar: "Precio de la Unidad" que captura el vendedor
    // en la fila (USD). Es el que se muestra en Por cotizar.
    precioVenta: montoInformativo,
    // Precio de compra (USD): se guarda, no se muestra a quien cotiza Ventas.
    precioCompra: montoInformativo,
  }).optional(),
  cliente: objeto({
    customer: textoCorto(140),
    nombre: textoCorto(300),
    nombreContacto: textoCorto(300),
    direccionPostal: textoCorto(1000),
    ciudadDestino: textoCorto(150),
    codigoPostal: textoCorto(20),
  }).optional(),
  // "Notas de la Cotización" de la fila y el vendedor que la pide
  notas: textoCorto(2000),
  solicitadoPor: textoCorto(150),
  // Usuario del ERP que pidió la cotización. Se regresa tal cual en
  // log_estimacion_venta para que el ERP le avise con un comentario.
  usuarioErp: textoCorto(150),
  // Casilla del ERP: 1 = Logística también estima el flete MX, 0 = no.
  // Acepta 1/0, "1"/"0" o true/false; si no viene, se estima (como antes).
  estimarFleteMx: z
    .union([z.literal(0), z.literal(1), z.literal("0"), z.literal("1"), z.boolean()], {
      message: "debe ser 1 o 0",
    })
    .transform((v) => v === true || v === 1 || v === "1")
    .optional(),
  cancelar: z.boolean().optional(),
}).superRefine((d, ctx) => {
  if (!d.cancelar && !d.equipo?.nombre) {
    ctx.addIssue({ code: "custom", path: ["equipo", "nombre"], message: "es obligatorio" });
  }
});

export type SolicitudVentaEntrante = z.infer<typeof solicitudVentaSchema>;
