import { redirect } from "next/navigation";
import TopBar from "@/components/TopBar";
import { Card, CardHeader } from "@/components/ui";
import SubmitButton from "@/components/SubmitButton";
import { getSesion } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getEstadoCategorias } from "@/lib/erp";
import { getSubcategorias, getHistoricoImportacion } from "@/lib/categorias-server";
import { agruparPorCategoria, CATEGORIAS_ERP, etiquetaCategoria, normalizar } from "@/lib/categorias";
import { FRONTERAS, sugerirRango } from "@/lib/semaforo";
import { actualizarCatalogoCategorias, guardarRangoImportacion } from "@/lib/cotizacion-actions";

export const dynamic = "force-dynamic";

const TODAS = "Todas las fronteras";

const usd = (n: number | null | undefined) => (n == null ? "—" : `$${n.toLocaleString("es-MX", { maximumFractionDigits: 0 })}`);
const fecha = (d: Date | null | undefined) =>
  d && d.getTime() > 0
    ? new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Hermosillo" }).format(d)
    : "nunca";

// Rangos del semáforo de importación por categoría y subcategoría del ERP, y
// por frontera cuando el costo cambia según por dónde cruza. Los define
// Logística con el histórico y los ajusta ahí mismo (rol operación); el
// catálogo de categorías solo lo sincroniza el administrador. Junto a cada uno
// se ve el promedio real de los últimos 3 meses y un rango sugerido.
export default async function SemaforoPage({ searchParams }: { searchParams: Promise<{ sync?: string; n?: string }> }) {
  const sesion = await getSesion();
  if (!sesion) redirect("/login");
  const admin = sesion.rol === "total";
  const puedeEditar = sesion.rol !== "lectura";
  const q = await searchParams;

  const [subcategorias, rangos, historico, estado] = await Promise.all([
    getSubcategorias(),
    prisma.rangoImportacion.findMany(),
    getHistoricoImportacion(90),
    getEstadoCategorias(),
  ]);
  // Un rango de una subcategoría que el ERP dio de baja se sigue mostrando,
  // para poder pasarlo a otra o quitarlo.
  const vigentes = new Set(subcategorias.map((s) => normalizar(s.nombre)));
  const deBaja = rangos.filter((r) => r.subcategoria && !vigentes.has(normalizar(r.subcategoria)));
  const grupos = agruparPorCategoria([
    ...subcategorias,
    ...[...new Map(deBaja.map((r) => [normalizar(r.subcategoria), { nombre: r.subcategoria, categoria: r.categoria }])).values()],
  ]);
  const conRango = subcategorias.filter((s) => rangos.some((r) => normalizar(r.subcategoria) === normalizar(s.nombre))).length;
  const ordenados = [
    ...CATEGORIAS_ERP.map((c) => grupos.find((g) => g.categoria === c) ?? { categoria: c, subcategorias: [] as string[] }),
    ...grupos.filter((g) => !(CATEGORIAS_ERP as readonly string[]).includes(g.categoria)),
  ];
  const rangosDe = (categoria: string, sub: string) =>
    rangos
      .filter((r) => r.categoria === categoria && normalizar(r.subcategoria) === normalizar(sub))
      .sort((a, b) => a.frontera.localeCompare(b.frontera));
  const montosDe = (categoria: string, sub: string, frontera: string) =>
    historico
      .filter(
        (h) =>
          h.categoria === categoria &&
          (!sub || normalizar(h.subcategoria) === normalizar(sub)) &&
          (!frontera || h.frontera === frontera)
      )
      .map((h) => h.monto);

  const Historico = ({ categoria, sub, frontera }: { categoria: string; sub: string; frontera: string }) => {
    const sugerido = sugerirRango(montosDe(categoria, sub, frontera));
    return (
      <p>
        {frontera && <span className="text-ink-secondary">{frontera}: </span>}
        {sugerido
          ? `${sugerido.n} u · prom. ${usd(sugerido.promedio)} · sugerido ${usd(sugerido.verdeHasta)} / ${usd(sugerido.amarilloHasta)}`
          : "sin datos"}
      </p>
    );
  };

  // Un rango ya capturado (frontera fija) o el renglón para agregar otro, donde
  // se escoge la frontera entre las que faltan.
  const FormRango = ({ categoria, sub, rango, libres }: { categoria: string; sub: string; rango?: (typeof rangos)[number]; libres?: string[] }) => (
    <form action={guardarRangoImportacion} className="flex items-center gap-2">
      <input type="hidden" name="categoria" value={categoria} />
      <input type="hidden" name="subcategoria" value={rango?.subcategoria ?? sub} />
      {rango ? (
        <>
          <input type="hidden" name="frontera" value={rango.frontera} />
          <span className="w-36 text-xs text-ink-secondary">{rango.frontera || TODAS}</span>
        </>
      ) : (
        <select name="frontera" aria-label="Frontera" className="w-36 rounded-md border border-border px-1 py-1 text-xs">
          {libres?.map((f) => (
            <option key={f} value={f}>
              {f || TODAS}
            </option>
          ))}
        </select>
      )}
      <input
        name="verdeDesde"
        inputMode="decimal"
        defaultValue={rango?.verdeDesde ?? ""}
        placeholder="Promedio desde"
        aria-label="Promedio desde (USD, opcional)"
        className="w-32 rounded-md border border-border px-2 py-1 text-right text-sm"
      />
      <input
        name="verdeHasta"
        inputMode="decimal"
        defaultValue={rango?.verdeHasta ?? ""}
        placeholder="Verde hasta"
        aria-label="Verde hasta (USD)"
        className="w-28 rounded-md border border-green-300 px-2 py-1 text-right text-sm"
      />
      <input
        name="amarilloHasta"
        inputMode="decimal"
        defaultValue={rango?.amarilloHasta ?? ""}
        placeholder="Amarillo hasta"
        aria-label="Amarillo hasta (USD)"
        className="w-28 rounded-md border border-yellow-300 px-2 py-1 text-right text-sm"
      />
      <SubmitButton pendingText="…" className="rounded-md border border-border px-2 py-1 text-xs hover:bg-surface-muted">
        {rango ? "Guardar" : "Agregar"}
      </SubmitButton>
    </form>
  );

  const Fila = ({ categoria, sub }: { categoria: string; sub: string }) => {
    const propios = rangosDe(categoria, sub);
    const libres = ["", ...FRONTERAS].filter((f) => !propios.some((r) => r.frontera === f));
    const fronterasPropias = propios.map((r) => r.frontera).filter(Boolean);
    return (
      <tr className="border-b border-border last:border-0 align-top">
        <td className={`px-5 py-2 ${sub ? "pl-10 text-ink-secondary" : "font-medium text-ink-primary"}`}>
          {(sub && (vigentes.has(normalizar(sub)) ? sub : `${sub} (ya no está en el ERP)`)) || `${etiquetaCategoria(categoria)} (toda la categoría)`}
        </td>
        <td className="px-3 py-2 text-xs text-ink-muted whitespace-nowrap">
          {(fronterasPropias.length > 0 ? fronterasPropias : [""]).map((f) => (
            <Historico key={f} categoria={categoria} sub={sub} frontera={f} />
          ))}
        </td>
        <td className="px-3 py-2 space-y-1.5">
          {puedeEditar ? (
            <>
              {propios.map((r) => (
                <FormRango key={`${r.id}-${r.verdeDesde}-${r.verdeHasta}-${r.amarilloHasta}`} categoria={categoria} sub={sub} rango={r} />
              ))}
              {libres.length > 0 && <FormRango key={libres.join()} categoria={categoria} sub={sub} libres={libres} />}
            </>
          ) : propios.length > 0 ? (
            propios.map((r) => (
              <p key={r.id} className="text-sm">
                {r.frontera || TODAS}: {r.verdeDesde != null && `promedio desde ${usd(r.verdeDesde)} · `}verde hasta {usd(r.verdeHasta)} · amarillo hasta {usd(r.amarilloHasta)}
              </p>
            ))
          ) : (
            <span className="text-xs text-ink-muted">{sub ? "usa el de la categoría" : "sin rango"}</span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <>
      <TopBar title="Semáforo de importación" subtitle="Rangos de costo de importación (USD) por categoría, subcategoría del ERP y frontera" />
      <main className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6">
        <Card>
          <CardHeader
            title="Cómo funciona"
            subtitle="Al generar una orden de pago con Importación se compara el costo de importación de la unidad (USD, sin Bond/Canadá) con su rango"
          />
          <div className="p-5 text-sm text-ink-secondary space-y-1">
            <p>
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-green-500 mr-1" /> Verde: hasta el tope del promedio.{" "}
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-yellow-400 mx-1" /> Amarillo: hasta el último monto (avisa).{" "}
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500 mx-1" /> Rojo: arriba de ese, pide justificación
              obligatoria.
            </p>
            <p>
              La frontera sale de la aduana de la unidad: gana el rango de esa frontera y, si no hay, el de todas las fronteras. Si
              la subcategoría no tiene rango propio se usa el de la categoría. Sin rango o sin categoría queda &quot;sin
              referencia&quot; y no bloquea. &quot;Promedio desde&quot; es opcional: abajo de ese monto
              sigue en verde, pero avisa que viene más barato que el promedio. Deja los montos vacíos y guarda para quitar un rango.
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
            subtitle={`${subcategorias.length} subcategorías activas · ${conRango} con rango, ${subcategorias.length - conRango} sin rango · última sincronización: ${fecha(estado?.ultimaVez)}`}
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
