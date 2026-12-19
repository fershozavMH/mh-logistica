"use client";

import { useState } from "react";
import SubmitButton from "@/components/SubmitButton";
import { textoEnvioMX } from "@/components/FormEstimacion";

// Formulario de "Por cotizar → Ventas": por concepto (flete USA, importación,
// flete MX) Logística captura el COSTO real esperado y un PRECIO sugerido para
// que el vendedor negocie con el cliente. Antes de enviar valida los montos y
// pide confirmación con el resumen.

const CONCEPTOS = [
  { clave: "FleteUSA", label: "Flete USA", usd: true },
  { clave: "Importacion", label: "Importación", usd: true },
  { clave: "FleteMX", label: "Flete MX", usd: false },
] as const;

const MONTO_ALTO_USD = 100_000;
const claseInput = "rounded-lg border border-border px-3 py-2 text-sm w-full";

function leerMonto(v: FormDataEntryValue | null): number | null {
  if (typeof v !== "string" || v.trim() === "") return 0;
  const limpio = v.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(limpio)) return null;
  return Number(limpio);
}

const fmt = (n: number, moneda: "USD" | "MXN") =>
  n.toLocaleString("es-MX", { style: "currency", currency: moneda, minimumFractionDigits: 2 });

type Valores = Record<`costo${(typeof CONCEPTOS)[number]["clave"]}` | `precio${(typeof CONCEPTOS)[number]["clave"]}`, number | null>;

export default function FormEstimacionVenta({
  id,
  cliente,
  valores,
  monedaMX,
  tipoCambio,
  estimada,
  estimarFleteMX,
  accion,
}: {
  id: string;
  cliente: string;
  valores: Valores;
  monedaMX: string | null;
  tipoCambio: number | null;
  estimada: boolean;
  // false = Ventas no pidió flete MX en el ERP: no se muestra ni se captura
  estimarFleteMX: boolean;
  accion: (formData: FormData) => Promise<void>;
}) {
  const conceptos = CONCEPTOS.filter((c) => estimarFleteMX || c.clave !== "FleteMX");
  // Lo que realmente llega al ERP por el flete MX (siempre en USD)
  const avisos = (costo: string, precio: string, moneda: "USD" | "MXN", tc: string) =>
    estimarFleteMX
      ? [textoEnvioMX(costo, moneda, tc)?.replace("Flete MX", "Costo flete MX"), textoEnvioMX(precio, moneda, tc)?.replace("Flete MX", "Precio flete MX")].filter(
          (t): t is string => !!t
        )
      : [];
  const [avisoMX, setAvisoMX] = useState<string[]>(() =>
    avisos(
      valores.costoFleteMX != null ? String(valores.costoFleteMX) : "",
      valores.precioFleteMX != null ? String(valores.precioFleteMX) : "",
      monedaMX === "USD" ? "USD" : "MXN",
      tipoCambio != null ? String(tipoCambio) : ""
    )
  );
  return (
    <form
      action={accion}
      className="space-y-3"
      onChange={(e) => {
        const fd = new FormData(e.currentTarget);
        setAvisoMX(
          avisos(
            String(fd.get("costoFleteMX") ?? ""),
            String(fd.get("precioFleteMX") ?? ""),
            fd.get("fleteMXMoneda") === "USD" ? "USD" : "MXN",
            String(fd.get("tipoCambio") ?? "")
          )
        );
      }}
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
        const enPesos = fd.get("fleteMXMoneda") !== "USD";
        const tcTxt = String(fd.get("tipoCambio") ?? "").replace(/[$,\s]/g, "");
        const tc = tcTxt ? Number(tcTxt) : NaN;
        const lineas: string[] = [];
        let alguno = false;
        let alto = false;
        for (const c of conceptos) {
          const costo = leerMonto(fd.get(`costo${c.clave}`));
          const precio = leerMonto(fd.get(`precio${c.clave}`));
          if (costo === null || precio === null) {
            e.preventDefault();
            window.alert("Revisa los montos: solo números, con hasta 2 decimales (ej. 6500 o 6,500.00).");
            return;
          }
          if (costo || precio) alguno = true;
          const moneda = c.usd || !enPesos ? "USD" : "MXN";
          if (!c.usd && (costo || precio) && enPesos && !(tc >= 5 && tc <= 50)) {
            e.preventDefault();
            window.alert("Captura el tipo de cambio del día (pesos por dólar, ej. 18.25) para el flete MX en pesos.");
            return;
          }
          const aUSD = (n: number) => (moneda === "MXN" ? n / tc : n);
          if (aUSD(costo) > MONTO_ALTO_USD || aUSD(precio) > MONTO_ALTO_USD) alto = true;
          lineas.push(
            `${c.label}: costo ${fmt(costo, moneda)} · precio sugerido ${fmt(precio, moneda)}` +
              (moneda === "MXN" && (costo || precio)
                ? ` → al ERP en dólares: costo ${fmt(Math.round(aUSD(costo) * 100) / 100, "USD")} · precio ${fmt(Math.round(aUSD(precio) * 100) / 100, "USD")}`
                : "")
          );
        }
        if (!alguno) {
          e.preventDefault();
          window.alert("Captura al menos un monto.");
          return;
        }
        const mensaje = [
          `${estimada ? "Corregir y reenviar" : "Enviar"} al ERP la estimación para ${cliente}:`,
          "",
          ...lineas,
          ...(enPesos && tcTxt ? [`Tipo de cambio: ${tc}`] : []),
          ...(alto ? ["", `⚠ Un monto pasa de ${fmt(MONTO_ALTO_USD, "USD")}. Revisa que no tenga dígitos de más.`] : []),
        ].join("\n");
        if (!window.confirm(mensaje)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr className="text-left text-ink-secondary">
              <th className="pr-3 pb-1 font-normal">Concepto</th>
              <th className="pr-3 pb-1 font-normal">Costo <span className="text-ink-muted">(al equipo / Trato)</span></th>
              <th className="pb-1 font-normal">Precio sugerido <span className="text-ink-muted">(al vendedor)</span></th>
            </tr>
          </thead>
          <tbody>
            {conceptos.map((c) => (
              <tr key={c.clave}>
                <td className="pr-3 py-1 whitespace-nowrap">
                  {c.label} <span className="text-ink-muted">{c.usd ? "(USD)" : ""}</span>
                </td>
                {(["costo", "precio"] as const).map((tipo) => (
                  <td key={tipo} className="pr-3 py-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      name={`${tipo}${c.clave}`}
                      defaultValue={valores[`${tipo}${c.clave}`] ?? ""}
                      placeholder="0.00"
                      onFocus={(e) => e.currentTarget.select()}
                      className={claseInput}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {estimarFleteMX ? (
          <>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-ink-secondary">Moneda flete MX</span>
              <select name="fleteMXMoneda" defaultValue={monedaMX === "USD" ? "USD" : "MXN"} className={claseInput}>
                <option value="MXN">Pesos (MXN)</option>
                <option value="USD">Dólares (USD)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-ink-secondary">Tipo de cambio</span>
              <input
                type="text"
                inputMode="decimal"
                name="tipoCambio"
                defaultValue={tipoCambio ?? ""}
                placeholder="Solo si es en pesos"
                onFocus={(e) => e.currentTarget.select()}
                className={claseInput}
              />
            </label>
          </>
        ) : (
          <p className="text-xs text-ink-muted">Ventas no pidió flete MX.</p>
        )}
        <SubmitButton
          pendingText="Enviando al ERP…"
          className="rounded-lg bg-brand-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-orange-600"
        >
          {estimada ? "Guardar corrección y enviar" : "Actualizar y enviar"}
        </SubmitButton>
      </div>
      {avisoMX.map((t) => (
        <p key={t} className="text-xs text-ink-muted">
          {t}
        </p>
      ))}
    </form>
  );
}
