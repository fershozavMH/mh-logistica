import { ClipboardList, Clock, CheckCircle2, MapPin, CalendarDays } from "lucide-react";
import TopBar from "@/components/TopBar";
import { Card, CardHeader, EmptyState, StatCard, Pill } from "@/components/ui";
import FormEstimacion from "@/components/FormEstimacion";
import type { ReferenciaImportacion } from "@/components/AvisoRangoImportacion";
import SubmitButton from "@/components/SubmitButton";
import { capturarEstimacion, reenviarEstimacion } from "@/lib/actions";
import { prisma } from "@/lib/prisma";
import { esSoloLectura } from "@/lib/auth-server";
import { formatMXN, formatFecha } from "@/lib/constants";
import SeccionVentas, { getSolicitudesVenta } from "./SeccionVentas";
import { BarraDescartar, BotonDescartar, CasillaDescartar, Clasificacion } from "./Limpieza";
import { getCatalogo, getRangos, getSubcategorias, referenciaImportacion } from "@/lib/categorias-server";

const usd = (n: number | null | undefined) =>
  (n ?? 0).toLocaleString("es-MX", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const mxn = (n: number | null | undefined) =>
  (n ?? 0).toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 });

// "Flete MX $125,000.00 MXN (TC 18.20 = $6,868.13 USD)" o "Flete MX $7,000.00 USD"
function textoFleteMX(s: { estFleteMX: number | null; estFleteMXMoneda: string | null; estTipoCambio: number | null; estFleteMXUSD: number | null }) {
  if (s.estFleteMXUSD == null) return "Flete MX sin capturar";
  if (s.estFleteMXMoneda === "MXN") return `Flete MX ${mxn(s.estFleteMX)} MXN (TC ${s.estTipoCambio} = ${usd(s.estFleteMXUSD)})`;
  return `Flete MX ${usd(s.estFleteMXUSD)}`;
}

export const dynamic = "force-dynamic";

type Solicitud = Awaited<ReturnType<typeof getSolicitudes>>[number];

// Ids de las solicitudes que traen foto, sin cargar la imagen (fotoUrl se
// omite por defecto en Prisma para no inflar la página).
async function getIdsConFoto() {
  const filas = await prisma.solicitudEstimacion.findMany({
    where: { estatus: { not: "Cancelada" }, descartadaAt: null, fotoUrl: { not: null } },
    select: { id: true },
  });
  return new Set(filas.map((f) => f.id));
}

// La fecha de disponibilidad es un día (columna DATE): se muestra en UTC para
// que no se recorra un día atrás en la hora de México.
function formatDia(d: Date | null) {
  if (!d) return null;
  return new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

// Ruta, disponibilidad y ficha del equipo: lo que Logística necesita para cotizar.
function DatosParaCotizar({ s, conFoto }: { s: Solicitud; conFoto: boolean }) {
  const destino = [s.destinoCiudad, s.destinoEstado].filter(Boolean).join(", ");
  const disponible = formatDia(s.fechaDisponibilidad);
  const ficha = [s.anio && `Año ${s.anio}`, s.modelo && `Modelo ${s.modelo}`, s.solicitadoPor && `Pidió: ${s.solicitadoPor}`].filter(Boolean);
  return (
    <div className="flex gap-3">
      {conFoto && (
        <a href={`/api/foto/estimacion/${s.id}`} target="_blank" rel="noopener noreferrer" className="shrink-0" title="Ver foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/foto/estimacion/${s.id}?t=thumb`}
            alt={`Foto de ${s.equipoDescripcion}`}
            loading="lazy"
            className="h-16 w-16 rounded-lg object-cover border border-border bg-surface-muted"
          />
        </a>
      )}
      <div className="space-y-1 text-sm">
        <p className="flex flex-wrap items-center gap-x-2 text-ink-secondary">
          <MapPin size={14} className="text-ink-muted" />
          <span>
            <span className="text-ink-muted">Origen:</span> {s.origenCiudad ?? "—"}
          </span>
          <span className="text-ink-muted">→</span>
          <span>
            <span className="text-ink-muted">Frontera:</span> {s.fronteraCiudad ?? "—"}
          </span>
          <span className="text-ink-muted">→</span>
          <span>
            <span className="text-ink-muted">Destino:</span> {destino || "—"}
          </span>
        </p>
        <p className="flex items-center gap-2 text-ink-secondary">
          <CalendarDays size={14} className="text-ink-muted" />
          <span className="text-ink-muted">Disponible:</span> {disponible ?? "—"}
        </p>
        {ficha.length > 0 && <p className="text-xs text-ink-muted">{ficha.join(" · ")}</p>}
      </div>
    </div>
  );
}

function getSolicitudes() {
  return prisma.solicitudEstimacion.findMany({
    where: { estatus: { not: "Cancelada" }, descartadaAt: null },
    orderBy: { createdAt: "desc" },
  });
}

function FormularioEstimacion({ s, soloLectura, referencia }: { s: Solicitud; soloLectura: boolean; referencia: ReferenciaImportacion }) {
  if (soloLectura) return null;
  return (
    <FormEstimacion
      id={s.id}
      equipo={s.erpEquipoId}
      fleteUSA={s.estFleteUSA}
      importacion={s.estImportacion}
      fleteMX={s.estFleteMX}
      estimada={s.estatus === "Estimada"}
      accion={capturarEstimacion}
      referencia={referencia}
    />
  );
}

export default async function PorCotizarPage() {
  const [solicitudes, soloLectura, idsConFoto, solicitudesVenta, catalogo, subcategorias, rangos] = await Promise.all([
    getSolicitudes(),
    esSoloLectura(),
    getIdsConFoto(),
    getSolicitudesVenta(),
    getCatalogo(),
    getSubcategorias(),
    getRangos(),
  ]);
  const referencia = (s: Solicitud) => referenciaImportacion({ ...s, aduana: s.fronteraCiudad }, catalogo, rangos);
  const extras = { catalogo, subcategorias, soloLectura };
  const pendientes = solicitudes.filter((s) => s.estatus === "Pendiente");
  const pendientesVenta = solicitudesVenta.filter((s) => s.estatus === "Pendiente").length;
  const estimadas = solicitudes.filter((s) => s.estatus === "Estimada");
  const sinEnviar = estimadas.filter((s) => !s.erpEnviado).length;

  return (
    <>
      <TopBar title="Por cotizar" subtitle="Equipos que Compras pidió estimar antes de comprarlos y fletes que pide Ventas" />
      <main className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          <StatCard label="Por cotizar" value={pendientes.length + pendientesVenta} icon={Clock} tone="orange" hint={pendientesVenta ? `${pendientesVenta} de Ventas` : undefined} />
          <StatCard label="Estimadas" value={estimadas.length} icon={CheckCircle2} tone="blue" />
          <StatCard
            label="Sin confirmar en el ERP"
            value={sinEnviar}
            icon={ClipboardList}
            tone="navy"
            hint={sinEnviar ? "Reenvíalas abajo" : undefined}
          />
        </div>

        {!soloLectura && <BarraDescartarCard tipo="compra" total={solicitudes.length} />}

        <Card>
          <CardHeader
            title="Pendientes de estimar"
            subtitle="Captura flete USA, importación y flete MX; se mandan al ERP al darle Actualizar y enviar"
          />
          {pendientes.length === 0 ? (
            <EmptyState text="No hay equipos por cotizar." />
          ) : (
            <div className="divide-y divide-border">
              {pendientes.map((s) => (
                <div key={s.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-sm">{s.equipoDescripcion}</p>
                    <Pill tone="blue">{s.erpEquipoId}</Pill>
                    {s.estimadoAt && <Pill tone="orange">Reabierta por Compras</Pill>}
                    <Clasificacion tipo="compra" s={s} {...extras} />
                    {!soloLectura && <CasillaDescartar tipo="compra" id={s.id} />}
                    {!soloLectura && <BotonDescartar tipo="compra" id={s.id} nombre={s.equipoDescripcion} />}
                  </div>
                  <p className="text-xs text-ink-muted">
                    {[
                      s.serie && `Serie ${s.serie}`,
                      s.proveedor,
                      s.precioCompra != null && `Compra ${formatMXN(s.precioCompra)}`,
                      s.comprador && `Comprador: ${s.comprador}`,
                      `Pedida ${formatFecha(s.createdAt)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <DatosParaCotizar s={s} conFoto={idsConFoto.has(s.id)} />
                  {s.notas && <p className="text-sm text-ink-secondary">“{s.notas}”</p>}
                  <FormularioEstimacion s={s} soloLectura={soloLectura} referencia={referencia(s)} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <SeccionVentas solicitudes={solicitudesVenta} soloLectura={soloLectura} catalogo={catalogo} subcategorias={subcategorias} rangos={rangos} />

        <Card>
          <CardHeader title="Cotizadas" subtitle="Ya enviadas al ERP. Si hubo un error, usa Corregir y vuelve a enviar" />
          {estimadas.length === 0 ? (
            <EmptyState text="Todavía no hay estimaciones enviadas." />
          ) : (
            <div className="divide-y divide-border">
              {estimadas.map((s) => (
                <div key={s.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-sm">{s.equipoDescripcion}</p>
                    <Pill tone="blue">{s.erpEquipoId}</Pill>
                    {s.erpEnviado ? <Pill tone="green">✓ Cotizado</Pill> : <Pill tone="orange">No confirmada por el ERP</Pill>}
                    <Clasificacion tipo="compra" s={s} {...extras} />
                    {!soloLectura && <CasillaDescartar tipo="compra" id={s.id} />}
                    {!soloLectura && <BotonDescartar tipo="compra" id={s.id} nombre={s.equipoDescripcion} />}
                  </div>
                  <DatosParaCotizar s={s} conFoto={idsConFoto.has(s.id)} />
                  <p className="text-xs text-ink-muted">
                    Estimó {s.estimadoPor} el {formatFecha(s.estimadoAt)} · Flete USA {usd(s.estFleteUSA)} · Importación{" "}
                    {usd(s.estImportacion)} · {textoFleteMX(s)}
                  </p>
                  {!s.erpEnviado && s.erpError && <p className="text-xs text-red-600">{s.erpError}</p>}
                  {!soloLectura && !s.erpEnviado && (
                    <form action={reenviarEstimacion}>
                      <input type="hidden" name="id" value={s.id} />
                      <SubmitButton pendingText="Reenviando…" className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-gray-50">
                        Reenviar al ERP
                      </SubmitButton>
                    </form>
                  )}
                  {!soloLectura && (
                    <details className="group">
                      <summary className="inline-flex cursor-pointer list-none items-center rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 group-open:bg-gray-500 [&::-webkit-details-marker]:hidden">
                        <span className="group-open:hidden">Corregir</span>
                        <span className="hidden group-open:inline">Cancelar corrección</span>
                      </summary>
                      <div className="pt-3">
                        <FormularioEstimacion s={s} soloLectura={soloLectura} referencia={referencia(s)} />
                      </div>
                    </details>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </main>
    </>
  );
}

function BarraDescartarCard({ tipo, total }: { tipo: "compra" | "venta"; total: number }) {
  if (total === 0) return null;
  return (
    <Card>
      <BarraDescartar tipo={tipo} total={total} />
    </Card>
  );
}

