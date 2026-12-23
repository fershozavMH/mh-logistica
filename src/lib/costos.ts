// Suma de los costos de una unidad (o de una orden) por categoría de Finanzas.
// Un solo lugar para sumarlos: así un concepto nuevo no se queda fuera del
// total en alguna pantalla. Los campos opcionales no los traen todas las filas.
export interface CostosDeUnidad {
  costoFleteUSA: number;
  costoImportacion: number;
  costoBondCanada?: number;
  costoParkingCruce?: number;
  costoManiobras: number;
  costoFleteMx: number;
  costoFleteMxReparacion?: number;
  costoFleteMxOperador?: number;
  costoFleteMxOtros?: number;
  costoPermiso: number;
  costoSeguro: number;
  costoPlacas: number;
  costoRepuveTitulo: number;
}

// Flete México con su reparación, pago al operador y otros gastos.
export const totalFleteMx = (s: CostosDeUnidad) =>
  s.costoFleteMx + (s.costoFleteMxReparacion ?? 0) + (s.costoFleteMxOperador ?? 0) + (s.costoFleteMxOtros ?? 0);

// Importación con el permiso (Bond/Canadá) y Parking/Cruce. Maniobra y Repuve
// se reportan aparte.
export const totalImportacion = (s: CostosDeUnidad) =>
  s.costoImportacion + (s.costoBondCanada ?? 0) + (s.costoParkingCruce ?? 0);

export const totalCostos = (s: CostosDeUnidad) =>
  s.costoFleteUSA +
  totalImportacion(s) +
  s.costoManiobras +
  totalFleteMx(s) +
  s.costoPermiso +
  s.costoSeguro +
  s.costoPlacas +
  s.costoRepuveTitulo;
