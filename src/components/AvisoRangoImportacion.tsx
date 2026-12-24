"use client";

import { useEffect, useRef, useState } from "react";
import { bajoPromedio, evaluar, textoBajoPromedio, ETIQUETA_SEMAFORO, type ColorSemaforo, type Rango } from "@/lib/semaforo";

export interface ReferenciaImportacion {
  rango: Rango | null;
  motivo: string; // por qué no hay rango, si no lo hay
}

const PUNTO: Record<ColorSemaforo, string> = {
  verde: "bg-green-500",
  amarillo: "bg-yellow-400",
  rojo: "bg-red-500",
  "sin-referencia": "bg-gray-300",
};

const usd = (n: number) => n.toLocaleString("es-MX", { maximumFractionDigits: 0 });

// Semáforo de importación en Por cotizar: solo avisa mientras se escribe el
// monto, nunca impide mandar la cotización. `campo` es el nombre del input de
// importación dentro del mismo formulario.
export default function AvisoRangoImportacion({ campo, referencia: { rango, motivo } }: { campo: string; referencia: ReferenciaImportacion }) {
  const ref = useRef<HTMLDivElement>(null);
  const [monto, setMonto] = useState(0);

  useEffect(() => {
    const input = ref.current?.closest("form")?.querySelector<HTMLInputElement>(`input[name="${campo}"]`);
    if (!input) return;
    const leer = () => setMonto(Number(input.value.replace(/[$,\s]/g, "")) || 0);
    leer();
    input.addEventListener("input", leer);
    return () => input.removeEventListener("input", leer);
  }, [campo]);

  const color = evaluar(monto, rango);
  return (
    <div ref={ref} className="col-span-full text-xs text-ink-secondary" aria-live="polite">
      {monto > 0 && (
        <p>
          <span className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-full ${PUNTO[color]}`} />
          Importación: {rango ? ETIQUETA_SEMAFORO[color] : motivo}
          {rango && ` · verde hasta $${usd(rango.verdeHasta)} · amarillo hasta $${usd(rango.amarilloHasta)} USD${rango.frontera ? ` (${rango.frontera})` : ""}`}
          {rango && bajoPromedio(monto, rango) && <span className="font-medium text-blue-700"> · {textoBajoPromedio(rango)}</span>}
        </p>
      )}
    </div>
  );
}
