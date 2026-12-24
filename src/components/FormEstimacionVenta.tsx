"use client";

import AvisoRangoImportacion, { type ReferenciaImportacion } from "@/components/AvisoRangoImportacion";
import SubmitButton from "@/components/SubmitButton";
import { MAX_COMENTARIOS_COTIZACION } from "@/lib/constants";

// Formulario de "Por cotizar → Ventas": por concepto (flete USA, importación,
// flete MX) Logística captura el COSTO real esperado y un PRECIO sugerido para
// que el vendedor negocie con el cliente. Antes de enviar valida los montos y
// pide confirmación con el resumen. Todo en dólares, flete MX incluido.

const CONCEPTOS = [
  { clave: "FleteUSA", label: "Flete USA", usd: true },
  { clave: "Importacion", label: "Importación", usd: true },
  { clave: "FleteMX", label: "Flete MX", usd: true },
] as const;

const MONTO_ALTO_USD = 100_000;
const claseInput = "rounded-lg border border-border px-3 py-2 text-sm w-full";

function leerMonto(v: FormDataEntryValue | null): number | null {
  if (typeof v !== "string" || v.trim() === "") return 0;
  const limpio = v.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(limpio)) return null;
  return Number(limpio);
}

const fmt = (n: number) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

type Valores = Record<`costo${(typeof CONCEPTOS)[number]["clave"]}` | `precio${(typeof CONCEPTOS)[number]["clave"]}`, number | null>;

export default function FormEstimacionVenta({
  id,
  cliente,
  valores,
  comentarios,
  estimada,
  estimarFleteMX,
  accion,
  referencia,
}: {
  id: string;
  cliente: string;
  valores: Valores;
  comentarios: string | null;
  estimada: boolean;
  // false = Ventas no pidió flete MX en el ERP: no se muestra ni se captura
  estimarFleteMX: boolean;
  accion: (formData: FormData) => Promise<void>;
  referencia: ReferenciaImportacion; // semáforo de importación (solo avisa)
}) {
  const conceptos = CONCEPTOS.filter((c) => estimarFleteMX || c.clave !== "FleteMX");
  return (
    <form
      action={accion}
      className="space-y-3"
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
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
          if (costo > MONTO_ALTO_USD || precio > MONTO_ALTO_USD) alto = true;
          lineas.push(`${c.label}: costo ${fmt(costo)} · precio sugerido ${fmt(precio)}`);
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
          ...(alto ? ["", `⚠ Un monto pasa de ${fmt(MONTO_ALTO_USD)}. Revisa que no tenga dígitos de más.`] : []),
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
                  {c.label} <span className="text-ink-muted">(USD)</span>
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
      <AvisoRangoImportacion campo="costoImportacion" referencia={referencia} />
      <label className="flex max-w-xl flex-col gap-1 text-sm">
        <span className="text-ink-secondary">
          Comentarios <span className="text-ink-muted">(opcional, solo se ven en MH Logística)</span>
        </span>
        <textarea
          name="comentarios"
          rows={2}
          maxLength={MAX_COMENTARIOS_COTIZACION}
          defaultValue={comentarios ?? ""}
          placeholder="Ej. requiere permiso por ancho, precio válido 15 días…"
          className={claseInput}
        />
      </label>
      <div className="flex flex-wrap items-end gap-3">
        {!estimarFleteMX && <p className="text-xs text-ink-muted">Ventas no pidió flete MX.</p>}
        <SubmitButton
          pendingText="Enviando al ERP…"
          className="rounded-lg bg-brand-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-orange-600"
        >
          {estimada ? "Guardar corrección y enviar" : "Actualizar y enviar"}
        </SubmitButton>
      </div>
    </form>
  );
}
