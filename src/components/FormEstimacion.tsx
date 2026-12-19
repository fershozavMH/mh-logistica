"use client";

import { useState } from "react";
import SubmitButton from "@/components/SubmitButton";

// Formulario de "Por cotizar": captura flete USA, importación y flete MX
// estimados y los manda al ERP (log_estimacion). El flete MX se puede
// capturar en pesos (con el tipo de cambio del día) o en dólares. Antes de enviar:
//   - valida que los montos sean números válidos y que haya al menos uno
//   - pide confirmación mostrando lo que se va a mandar (con advertencia si
//     un monto parece demasiado alto, p. ej. por escribir encima de otro)
// Mientras se envía, el botón se bloquea y muestra "Enviando al ERP…".

const MONTO_ALTO_USD = 100_000;

function leerMonto(v: FormDataEntryValue | null): number | null {
  if (typeof v !== "string" || v.trim() === "") return 0;
  const limpio = v.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(limpio)) return null;
  return Number(limpio);
}

const usd = (n: number) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

const mxn = (n: number) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 });

function leerTipoCambio(v: FormDataEntryValue | null): number | null {
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 5 && n <= 50 ? n : null;
}

// Texto "Flete MX al ERP: ..." con la conversión a USD; null si no aplica.
export function textoEnvioMX(monto: string, moneda: "USD" | "MXN", tipoCambio: string): string | null {
  const mx = leerMonto(monto);
  if (!mx) return null;
  if (moneda === "USD") return `Flete MX al ERP: ${usd(mx)} (capturado en dólares).`;
  const tc = leerTipoCambio(tipoCambio);
  if (tc === null) return `Flete MX en pesos: captura el tipo de cambio; al ERP se manda en dólares.`;
  return `Flete MX al ERP: ${mxn(mx)} ÷ ${tc} = ${usd(Math.round((mx / tc) * 100) / 100)} (el ERP recibe dólares). Si el monto ya es en dólares, cambia la moneda a USD.`;
}

const claseInput = "rounded-lg border border-border px-3 py-2 text-sm";

export default function FormEstimacion({
  id,
  equipo,
  fleteUSA,
  importacion,
  fleteMX,
  monedaMX,
  tipoCambio,
  estimada,
  accion,
}: {
  id: string;
  equipo: string;
  fleteUSA: number | null;
  importacion: number | null;
  fleteMX: number | null;
  monedaMX: string | null;
  tipoCambio: number | null;
  estimada: boolean;
  accion: (formData: FormData) => Promise<void>;
}) {
  // Lo que realmente llega al ERP por el flete MX (siempre en USD), para que
  // no sorprenda ver p. ej. 141 en el ERP después de capturar 2,850 pesos.
  const [avisoMX, setAvisoMX] = useState<string | null>(() =>
    textoEnvioMX(fleteMX != null ? String(fleteMX) : "", monedaMX === "USD" ? "USD" : "MXN", tipoCambio != null ? String(tipoCambio) : "")
  );
  return (
    <form
      action={accion}
      className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 items-end"
      onChange={(e) => {
        const fd = new FormData(e.currentTarget);
        setAvisoMX(
          textoEnvioMX(
            String(fd.get("estFleteMX") ?? ""),
            fd.get("estFleteMXMoneda") === "USD" ? "USD" : "MXN",
            String(fd.get("estTipoCambio") ?? "")
          )
        );
      }}
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
        const flete = leerMonto(fd.get("estFleteUSA"));
        const imp = leerMonto(fd.get("estImportacion"));
        const mx = leerMonto(fd.get("estFleteMX"));
        const enPesos = fd.get("estFleteMXMoneda") !== "USD";
        if (flete === null || imp === null || mx === null) {
          e.preventDefault();
          window.alert("Revisa los montos: solo números, con hasta 2 decimales (ej. 6500 o 6,500.00).");
          return;
        }
        if (flete === 0 && imp === 0 && mx === 0) {
          e.preventDefault();
          window.alert("Captura al menos un monto: flete USA, importación o flete MX.");
          return;
        }
        const tc = leerTipoCambio(fd.get("estTipoCambio"));
        if (mx > 0 && enPesos && tc === null) {
          e.preventDefault();
          window.alert("Captura el tipo de cambio del día (pesos por dólar, ej. 18.25) para el flete MX en pesos.");
          return;
        }
        const mxUSD = mx === 0 ? 0 : enPesos ? Math.round((mx / tc!) * 100) / 100 : mx;
        const alto = flete > MONTO_ALTO_USD || imp > MONTO_ALTO_USD || mxUSD > MONTO_ALTO_USD;
        const mensaje = [
          `${estimada ? "Corregir y reenviar" : "Enviar"} al ERP el estimado de ${equipo}:`,
          "",
          `Flete USA: ${usd(flete)}`,
          `Importación: ${usd(imp)}${imp === 0 ? " (se manda como 0)" : ""}`,
          mx > 0
            ? `Flete MX: ${enPesos ? `${mxn(mx)} ÷ ${tc} = ${usd(mxUSD)} (al ERP se manda ${usd(mxUSD)})` : usd(mx)}`
            : "Flete MX: sin capturar",
          `Total: ${usd(flete + imp + mxUSD)}`,
          ...(alto ? ["", `⚠ Un monto pasa de ${usd(MONTO_ALTO_USD)}. Revisa que no tenga dígitos de más.`] : []),
        ].join("\n");
        if (!window.confirm(mensaje)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Flete USA (USD)</span>
        <input
          type="text"
          inputMode="decimal"
          name="estFleteUSA"
          defaultValue={fleteUSA ?? ""}
          placeholder="0.00"
          onFocus={(e) => e.currentTarget.select()}
          className={claseInput}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Importación (USD)</span>
        <input
          type="text"
          inputMode="decimal"
          name="estImportacion"
          defaultValue={importacion ?? ""}
          placeholder="0.00"
          onFocus={(e) => e.currentTarget.select()}
          className={claseInput}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Flete MX</span>
        <input
          type="text"
          inputMode="decimal"
          name="estFleteMX"
          defaultValue={fleteMX ?? ""}
          placeholder="0.00"
          onFocus={(e) => e.currentTarget.select()}
          className={claseInput}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Moneda flete MX</span>
        <select name="estFleteMXMoneda" defaultValue={monedaMX === "USD" ? "USD" : "MXN"} className={claseInput}>
          <option value="MXN">Pesos (MXN)</option>
          <option value="USD">Dólares (USD)</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Tipo de cambio</span>
        <input
          type="text"
          inputMode="decimal"
          name="estTipoCambio"
          defaultValue={tipoCambio ?? ""}
          placeholder="Solo si es en pesos"
          onFocus={(e) => e.currentTarget.select()}
          className={claseInput}
        />
      </label>
      {avisoMX && <p className="col-span-full text-xs text-ink-muted">{avisoMX}</p>}
      <SubmitButton
        pendingText="Enviando al ERP…"
        className="rounded-lg bg-brand-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-orange-600"
      >
        {estimada ? "Guardar corrección y enviar" : "Actualizar y enviar"}
      </SubmitButton>
    </form>
  );
}
