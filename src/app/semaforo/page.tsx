import { redirect } from "next/navigation";
import TopBar from "@/components/TopBar";
import { Card, CardHeader } from "@/components/ui";
import SubmitButton from "@/components/SubmitButton";
import { getSesion } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getEstadoCategorias } from "@/lib/erp";
import { getSubcategorias, getHistoricoImportacion } from "@/lib/categorias-server";
import { agruparPorCategoria, CATEGORIAS_ERP, etiquetaCategoria, normalizar } from "@/lib/categorias";
import { sugerirRango } from "@/lib/semaforo";
import { actualizarCatalogoCategorias, guardarRangoImportacion } from "@/lib/cotizacion-actions";

export const dynamic = "force-dynamic";

const usd = (n: number | null | undefined) => (n == null ? "—" : `$${n.toLocaleString("es-MX", { maximumFractionDigits: 0 })}`);
const fecha = (d: Date | null | undefined) =>
  d && d.getTime() > 0
    ? new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Hermosillo" }).format(d)
    : "nunca";

// Rangos del semáforo de importación por categoría y subcategoría del ERP
// (los define Jaime con el histórico; los captura el administrador). Junto a
// cada uno se ve el promedio real de los últimos 3 meses y un rango sugerido.
export default async function SemaforoPage({ searchParams }: { searchParams: Promise<{ sync?: string; n?: string }> }) {
  const sesion = await getSesion();
  if (!sesion) redirect("/login");
  const admin = sesion.rol === "total";
  const q = await searchParams;

  const [subcategorias, rangos, historico, estado] = await Promise.all([
    getSubcategorias(),
    prisma.rangoImportacion.findMany(),
    getHistoricoImportacion(90),
    getEstadoCategorias(),
  ]);
  const grupos = agruparPorCategoria(subcategorias);
  const ordenados = [
    ...CATEGORIAS_ERP.map((c) => grupos.find((g) => g.categoria === c) ?? { categoria: c, subcategorias: [] as string[] }),
    ...grupos.filter((g) => !(CATEGORIAS_ERP as readonly string[]).includes(g.categoria)),
  ];
  const rangoDe = (categoria: string, sub: string) => rangos.find((r) => r.categoria === categoria && r.subcategoria === sub);
  const montosDe = (categoria: string, sub: string) =>
    historico.filter((h) => h.categoria === categoria && (!sub || normalizar(h.subcategoria) === normalizar(sub))).map((h) => h.monto);

  const Fila = ({ categoria, sub }: { categoria: string; sub: string }) => {
    const r = rangoDe(categoria, sub);
    const sugerido = sugerirRango(montosDe(categoria, sub));
    return (
      <tr className="border-b border-border last:border-0">
        <td className={`px-5 py-2 ${sub ? "pl-10 text-ink-secondary" : "font-medium text-ink-primary"}`}>
          {sub || `${etiquetaCategoria(categoria)} (toda la categoría)`}
        </td>
        <td className="px-3 py-2 text-xs text-ink-muted whitespace-nowrap">
          {sugerido ? (
            <>
              {sugerido.n} u · prom. {usd(sugerido.promedio)}
              <br />
              sugerido {usd(sugerido.verdeHasta)} / {usd(sugerido.amarilloHasta)}
            </>
          ) : (
            "sin datos"
          )}
        </td>
        <td className="px-3 py-2">
          {admin ? (
            <form action={guardarRangoImportacion} className="flex items-center gap-2">
              <input type="hidden" name="categoria" value={categoria} />
              <input type="hidden" name="subcategoria" value={sub} />
              <input
                name="verdeHasta"
                inputMode="decimal"
                defaultValue={r?.verdeHasta ?? ""}
                placeholder="Verde hasta"
                aria-label="Verde hasta (USD)"
                className="w-28 rounded-md border border-green-300 px-2 py-1 text-right text-sm"
              />
              <input
                name="amarilloHasta"
                inputMode="decimal"
                defaultValue={r?.amarilloHasta ?? ""}
                placeholder="Amarillo hasta"
                aria-label="Amarillo hasta (USD)"
                className="w-28 rounded-md border border-yellow-300 px-2 py-1 text-right text-sm"
              />
              <SubmitButton pendingText="…" className="rounded-md border border-border px-2 py-1 text-xs hover:bg-surface-muted">
                Guardar
              </SubmitButton>
            </form>
          ) : r ? (
            <span className="text-sm">
              verde hasta {usd(r.verdeHasta)} · amarillo hasta {usd(r.amarilloHasta)}
            </span>
          ) : (
            <span className="text-xs text-ink-muted">{sub ? "usa el de la categoría" : "sin rango"}</span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <>
      <TopBar title="Semáforo de importación" subtitle="Rangos de costo de importación (USD) por categoría y subcategoría del ERP" />
      <main className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6">
        <Card>
          <CardHeader
            title="Cómo funciona"
            subtitle="Al generar una orden de pago con Importación se compara el costo de importación de la unidad (USD, sin Bond/Canadá) con su rango"
          />
          <div className="p-5 text-sm text-ink-secondary space-y-1">
            <p>
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-green-500 mr-1" /> Verde: hasta el primer monto.{" "}
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-yellow-400 mx-1" /> Amarillo: hasta el segundo (avisa).{" "}
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500 mx-1" /> Rojo: arriba del segundo, pide justificación
              obligatoria.
            </p>
            <p>
              Si la subcategoría no tiene rango propio se usa el de la categoría. Sin rango o sin categoría queda &quot;sin
              referencia&quot; y no bloquea. Deja los dos montos vacíos y guarda para quitar un rango.
            </p>
            <p className="text-xs text-ink-muted">
              El sugerido sale de las unidades con orden de importación de los últimos 3 meses: verde = promedio + ½ desviación,
              amarillo = promedio + 1½ desviaciones.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Catálogo de categorías del ERP"
            subtitle={`${subcategorias.length} subcategorías activas · última sincronización: ${fecha(estado?.ultimaVez)}`}
          />
          <div className="p-5 space-y-2 text-sm">
            {q.sync === "ok" && <p className="text-green-700">Catálogo actualizado ({q.n} subcategorías del ERP).</p>}
            {(q.sync === "error" || estado?.ultimoError) && (
              <p className="text-red-600">No se pudo traer el catálogo: {estado?.ultimoError ?? "error desconocido"}</p>
            )}
            {admin && (
              <form action={actualizarCatalogoCategorias}>
                <SubmitButton pendingText="Sincronizando…" className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-surface-muted">
                  Sincronizar categorías del ERP
                </SubmitButton>
              </form>
            )}
          </div>
        </Card>

        {ordenados.map((g) => (
          <Card key={g.categoria}>
            <CardHeader title={etiquetaCategoria(g.categoria)} subtitle={`${g.subcategorias.length} subcategorías`} />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-ink-muted border-b border-border">
                    <th className="px-5 py-2 font-normal">Subcategoría</th>
                    <th className="px-3 py-2 font-normal">Últimos 3 meses</th>
                    <th className="px-3 py-2 font-normal">Rango (USD)</th>
                  </tr>
                </thead>
                <tbody>
                  <Fila categoria={g.categoria} sub="" />
                  {g.subcategorias.map((s) => (
                    <Fila key={s} categoria={g.categoria} sub={s} />
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </main>
    </>
  );
}
