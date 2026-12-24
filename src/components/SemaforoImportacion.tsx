"use client";

import { useEffect, useRef, useState } from "react";
import { useCostoSincronizado } from "@/components/CostosSync";
import { bajoPromedio, evaluar, textoBajoPromedio, ETIQUETA_SEMAFORO, type ColorSemaforo, type Rango } from "@/lib/semaforo";

const ESTILO: Record<ColorSemaforo, { punto: string; caja: string }> = {
  verde: { punto: "bg-green-500", caja: "border-green-200 bg-green-50 text-green-800" },
  amarillo: { punto: "bg-yellow-400", caja: "border-yellow-200 bg-yellow-50 text-yellow-800" },
  rojo: { punto: "bg-red-500", caja: "border-red-200 bg-red-50 text-red-800" },
  "sin-referencia": { punto: "bg-gray-300", caja: "border-border bg-surface-muted text-ink-secondary" },
};

const usd = (n: number) => n.toLocaleString("es-MX", { maximumFractionDigits: 0 });

// Semáforo de importación dentro del formulario de orden de pago: el color
// cambia mientras se escribe el monto. Solo aplica si la casilla de
// Importación está marcada; en rojo la justificación es obligatoria (el
// servidor lo vuelve a revisar).
export default function SemaforoImportacion({
  rango,
  clasificacion,
  motivo,
}: {
  rango: Rango | null;
  clasificacion: string;
  motivo: string; // por qué no hay rango, si no lo hay
}) {
  const monto = useCostoSincronizado("costoImportacion");
  const ref = useRef<HTMLDivElement>(null);
  const [incluida, setIncluida] = useState(false);

  useEffect(() => {
    const form = ref.current?.closest("form");
    const casilla = form?.querySelector<HTMLInputElement>('input[name="incluirImportacion"]');
    if (!casilla) return;
    const leer = () => setIncluida(casilla.checked);
    leer();
    casilla.addEventListener("change", leer);
    return () => casilla.removeEventListener("change", leer);
  }, []);

  const color = evaluar(monto, rango);
  const e = ESTILO[color];

  return (
    <div ref={ref} className={incluida ? "" : "hidden"}>
      <div className={`rounded-lg border px-3 py-2 text-sm ${e.caja}`}>
        <p className="flex items-center gap-2 font-medium">
          <span className={`inline-block h-3 w-3 rounded-full ${e.punto}`} />
          Semáforo de importación: {ETIQUETA_SEMAFORO[color]}
        </p>
        <p className="text-xs mt-0.5">
          {rango
            ? `${clasificacion}${rango.frontera ? ` · ${rango.frontera}` : ""} · verde hasta $${usd(rango.verdeHasta)} · amarillo hasta $${usd(rango.amarilloHasta)} USD`
            : `${clasificacion} · ${motivo}`}
        </p>
        {rango && bajoPromedio(monto, rango) && (
          <p className="mt-1 text-xs font-medium text-blue-700">{textoBajoPromedio(rango)}. Revisa que no falte nada.</p>
        )}
        {(color === "rojo" || color === "amarillo") && (
          <label className="mt-2 flex flex-col gap-1">
            <span className="text-xs">
              {color === "rojo" ? "Justificación (obligatoria)" : "Comentario (opcional)"}
            </span>
            <textarea
              name="justificacionSemaforo"
              required={incluida && color === "rojo"}
              minLength={color === "rojo" ? 10 : undefined}
              maxLength={1000}
              rows={2}
              placeholder="Por qué la importación sale fuera del rango (aduana, valor declarado, maniobras extra...)"
              className="rounded-md border border-border bg-white px-2 py-1 text-sm text-ink-primary"
            />
          </label>
        )}
      </div>
    </div>
  );
}
