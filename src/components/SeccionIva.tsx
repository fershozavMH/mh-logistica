"use client";

import { useEffect, useRef, useState } from "react";
import { useCostosOrden } from "@/components/CostosSync";
import { TASAS_IVA, desglosarIva, type TasaIva } from "@/lib/iva";
import { formatUSDCentavos } from "@/lib/constants";

// Botones Sin IVA / 8% / 16% y el desglose Subtotal / IVA / Total de una
// sección de la orden. Empieza sin nada escogido y es obligatorio (el servidor
// lo vuelve a revisar). `total` ya incluye IVA.
export function BotonesIva({ name, titulo, total }: { name: string; titulo: string; total: number }) {
  const [tasa, setTasa] = useState<TasaIva | null>(null);
  const d = tasa === null ? null : desglosarIva(total, tasa);

  return (
    <fieldset className="rounded-lg border border-border bg-surface-muted px-3 py-2.5 text-sm">
      <legend className="sr-only">IVA de {titulo}</legend>
      <p className="text-xs text-ink-muted mb-2">
        IVA de {titulo}: <span className="text-ink-secondary">el monto capturado ya lo incluye</span>
      </p>
      <div className="grid grid-cols-3 gap-1.5">
        {TASAS_IVA.map((t) => (
          <label
            key={t.tasa}
            className={`relative cursor-pointer rounded-lg border px-2 py-2 text-center text-xs font-medium transition-colors focus-within:ring-2 focus-within:ring-brand-blue-700 ${
              tasa === t.tasa
                ? "bg-brand-navy text-white border-brand-navy"
                : "bg-white border-border text-ink-secondary hover:border-brand-navy"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={t.tasa}
              checked={tasa === t.tasa}
              onChange={() => setTasa(t.tasa)}
              required
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
            {t.label}
          </label>
        ))}
      </div>
      {d ? (
        <dl className="mt-2.5 space-y-1">
          <div className="flex justify-between text-ink-secondary">
            <dt>Subtotal sin IVA</dt>
            <dd>{formatUSDCentavos(d.subtotal)}</dd>
          </div>
          <div className="flex justify-between text-ink-secondary">
            <dt>IVA{tasa ? ` ${tasa}%` : ""}</dt>
            <dd>{formatUSDCentavos(d.iva)}</dd>
          </div>
          <div className="flex justify-between font-medium text-ink-primary border-t border-border pt-1">
            <dt>Total {titulo}</dt>
            <dd>{formatUSDCentavos(d.total)}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-2 text-xs text-brand-orange-700">Escoge una opción para poder generar la orden.</p>
      )}
    </fieldset>
  );
}

// IVA de una sección de la orden de una unidad: aparece solo cuando hay algún
// rubro de la sección marcado y con monto.
export default function SeccionIva({
  name,
  titulo,
  rubros,
}: {
  name: string;
  titulo: string;
  rubros: readonly { check: string; campo: string }[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const montoDe = useCostosOrden();

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const leer = () =>
      setMarcados(
        rubros
          .filter((r) => form.querySelector<HTMLInputElement>(`input[name="${r.check}"]`)?.checked)
          .map((r) => r.campo)
      );
    leer();
    form.addEventListener("change", leer);
    return () => form.removeEventListener("change", leer);
  }, [rubros]);

  const total = marcados.reduce((a, campo) => a + montoDe(campo), 0);

  return <div ref={ref}>{total > 0 && <BotonesIva name={name} titulo={titulo} total={total} />}</div>;
}
