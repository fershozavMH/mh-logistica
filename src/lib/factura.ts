import { CONCEPTO_MONTO_PREVIO, desglosarFleteUSA, type RenglonFleteUSA } from "@/lib/constants";
import type { CostosDeUnidad } from "@/lib/costos";
import { SECCION_FLETE_MX, SECCION_IMPORTACION, desglosarIva, type TasaIva } from "@/lib/iva";
import { redondear2 } from "@/lib/validacion";

// Bloque `factura` de una orden de pago: un renglón por línea de la factura de
// compra que genera el ERP, con los montos ya calculados. `categoria` y
// `producto` son los nombres exactos de la lista de productos de Finanzas
// (COMPRA - LOGÍSTICA, 23-dic-2026); el producto se busca con los dos juntos,
// porque "Reparación/Refacción" y "Pago operador" existen en Flete USA y en
// Flete MX.

export interface RenglonFactura {
  categoria: string;
  // null = gasto general sin unidad: Finanzas lo lleva fuera de costos y no
  // tiene producto en la lista
  producto: string | null;
  concepto: string;
  subtotal: number;
  tasaIva: number;
  iva: number;
  total: number;
}

export interface Factura {
  renglones: RenglonFactura[];
  subtotal: number;
  iva: number;
  total: number;
}

export const CATEGORIA_FLETE_USA = "1. Flete USA";
export const CATEGORIA_GASTO_GENERAL = "Gasto general";

const PRODUCTO_FLETE_USA: Record<RenglonFleteUSA["clave"], string> = {
  viaticos: "Viáticos efectivo",
  vuelos: "Vuelos",
  // se capturan por separado, pero para Finanzas son un solo producto
  seguro: "Seguro/Permiso/Placas",
  permiso: "Seguro/Permiso/Placas",
  placas: "Seguro/Permiso/Placas",
  seguro_permiso_placas: "Seguro/Permiso/Placas",
  generales: "Gastos generales",
  otros: "Gastos generales",
  reparacion: "Reparación/Refacción",
  operador: "Pago operador",
  flete_usa: "Flete USA",
};

interface Linea {
  categoria: string;
  producto: string | null;
  concepto: string;
  total: number;
}

// Reparte el IVA de una sección entre sus renglones. El último absorbe el
// centavo de redondeo, para que los renglones sumen exacto lo que ya se guardó
// y se imprimió en la orden.
function conIva(lineas: Linea[], tasa: TasaIva): RenglonFactura[] {
  const seccion = desglosarIva(lineas.reduce((a, l) => a + l.total, 0), tasa);
  let ivaRestante = seccion.iva;
  return lineas.map((l, i) => {
    const iva = i === lineas.length - 1 ? redondear2(ivaRestante) : desglosarIva(l.total, tasa).iva;
    ivaRestante -= iva;
    const total = redondear2(l.total);
    return { categoria: l.categoria, producto: l.producto, concepto: l.concepto, subtotal: redondear2(total - iva), tasaIva: tasa, iva, total };
  });
}

export interface OrdenParaFactura extends CostosDeUnidad {
  shipmentId: string | null;
  montoIva: number | null;
  tasaIvaImportacion: number | null;
  tasaIvaFleteMx: number | null;
  tasaIvaGeneral: number | null;
  gastosFleteUSA: { concepto: string; monto: number }[];
  gastosGenerales: { descripcion: string; monto: number }[];
}

// null en órdenes anteriores al IVA: nadie les capturó tasa.
export function construirFactura(o: OrdenParaFactura): Factura | null {
  if (o.montoIva === null) return null;

  const deSeccion = (seccion: typeof SECCION_IMPORTACION | typeof SECCION_FLETE_MX, tasa: number | null) =>
    conIva(
      seccion.rubros
        .map((r) => ({ categoria: seccion.categoria, producto: r.producto, concepto: r.label, total: o[r.campo] ?? 0 }))
        .filter((l) => l.total > 0),
      (tasa ?? 0) as TasaIva
    );

  const renglones = o.shipmentId
    ? [
        ...conIva(
          [
            ...desglosarFleteUSA(o.gastosFleteUSA, o.costoFleteUSA).map((g) => ({
              categoria: CATEGORIA_FLETE_USA,
              producto: PRODUCTO_FLETE_USA[g.concepto === CONCEPTO_MONTO_PREVIO ? "flete_usa" : g.clave],
              concepto: g.concepto,
              total: g.monto,
            })),
            // montos sueltos de unidades viejas, fuera del desglose de Flete USA
            ...[
              { concepto: "Permiso", total: o.costoPermiso },
              { concepto: "Seguro", total: o.costoSeguro },
              { concepto: "Placas", total: o.costoPlacas },
            ].map((l) => ({ categoria: CATEGORIA_FLETE_USA, producto: PRODUCTO_FLETE_USA.seguro_permiso_placas, ...l })),
          ].filter((l) => l.total > 0),
          0
        ),
        ...deSeccion(SECCION_IMPORTACION, o.tasaIvaImportacion),
        ...deSeccion(SECCION_FLETE_MX, o.tasaIvaFleteMx),
      ]
    : conIva(
        o.gastosGenerales.map((g) => ({ categoria: CATEGORIA_GASTO_GENERAL, producto: null, concepto: g.descripcion, total: g.monto })),
        (o.tasaIvaGeneral ?? 0) as TasaIva
      );

  const suma = (campo: "subtotal" | "iva" | "total") => redondear2(renglones.reduce((a, r) => a + r[campo], 0));
  return { renglones, subtotal: suma("subtotal"), iva: suma("iva"), total: suma("total") };
}
