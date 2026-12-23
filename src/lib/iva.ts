import { redondear2 } from "@/lib/validacion";

// IVA de las órdenes de pago (lo pidió Finanzas, 15-dic-2026).
//   - El monto que captura Logística YA incluye IVA: se desglosa hacia atrás.
//     Ej. 5,000 al 8% → subtotal 4,629.63 + IVA 370.37.
//   - Una orden de unidad tiene dos secciones con IVA independiente:
//     Importación (con Permiso/Bond, Maniobra, Repuve y Parking) y Flete México
//     (con su reparación, operador y otros gastos). Flete USA no
//     lleva IVA. Una orden general (sin unidad) lleva una sola tasa.
//   - Escoger tasa es obligatorio en cada sección con monto; "Sin IVA" es una
//     opción más, así nunca sale una orden sin IVA por olvido.

export const TASAS_IVA = [
  { tasa: 0, label: "Sin IVA" },
  { tasa: 8, label: "8% frontera" },
  { tasa: 16, label: "16% general" },
] as const;

export type TasaIva = (typeof TASAS_IVA)[number]["tasa"];

export const etiquetaTasa = (tasa: number) => TASAS_IVA.find((t) => t.tasa === tasa)?.label ?? `${tasa}%`;

// `categoria` y `producto` son los nombres de la lista de productos de Finanzas
// (ver src/lib/factura.ts).
export const SECCION_IMPORTACION = {
  titulo: "Importación",
  categoria: "2. Importación",
  campoTasa: "tasaIvaImportacion",
  rubros: [
    { check: "incluirImportacion", campo: "costoImportacion", label: "Importación / Aduana", producto: "Importación" },
    // Finanzas pidió que el producto se llame Permiso, para que también sirva
    // si sale un permiso, impuesto o trámite distinto al bond de Canadá
    { check: "incluirBondCanada", campo: "costoBondCanada", label: "Permiso (Bond/Canadá)", producto: "Permiso" },
    { check: "incluirManiobras", campo: "costoManiobras", label: "Maniobra/Reparación", producto: "Maniobra/Reparación" },
    { check: "incluirRepuveTitulo", campo: "costoRepuveTitulo", label: "Repuve/Título", producto: "Repuve/Título" },
    { check: "incluirParkingCruce", campo: "costoParkingCruce", label: "Parking/Cruce", producto: "Parking/Cruce" },
  ],
} as const;

export const SECCION_FLETE_MX = {
  titulo: "Flete México",
  categoria: "3. Flete MX",
  campoTasa: "tasaIvaFleteMx",
  rubros: [
    { check: "incluirFleteMx", campo: "costoFleteMx", label: "Flete México", producto: "Flete MX" },
    { check: "incluirFleteMxReparacion", campo: "costoFleteMxReparacion", label: "Reparación/Refacción MX", producto: "Reparación/Refacción" },
    { check: "incluirFleteMxOperador", campo: "costoFleteMxOperador", label: "Pago operador MX", producto: "Pago operador" },
    { check: "incluirFleteMxOtros", campo: "costoFleteMxOtros", label: "Otros gastos MX", producto: "Otros Gastos" },
  ],
} as const;

export const CAMPO_TASA_GENERAL = "tasaIvaGeneral";

export interface DesgloseIva {
  subtotal: number;
  iva: number;
  total: number;
}

// `total` ya incluye IVA. El IVA sale por diferencia para que subtotal + IVA
// siempre dé exactamente el total.
export function desglosarIva(total: number, tasa: TasaIva): DesgloseIva {
  const t = redondear2(total);
  const subtotal = redondear2(t / (1 + tasa / 100));
  return { subtotal, iva: redondear2(t - subtotal), total: t };
}

export interface SeccionConIva extends DesgloseIva {
  tasa: TasaIva;
}

// Lee la tasa del formulario y desglosa la sección. null si la sección no
// trae monto (no lleva IVA aunque llegue una tasa). Truena si trae monto y
// nadie escogió tasa, o si llega una tasa que no existe.
export function resolverSeccionIva(titulo: string, total: number, tasaTexto: unknown): SeccionConIva | null {
  if (!(total > 0)) return null;
  const elegida = TASAS_IVA.find((t) => String(t.tasa) === tasaTexto);
  if (!elegida) {
    throw new Error(`Escoge el IVA de ${titulo} (Sin IVA, 8% frontera o 16% general) para generar la orden.`);
  }
  return { tasa: elegida.tasa, ...desglosarIva(total, elegida.tasa) };
}
