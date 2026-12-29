import { DollarSign, MapPin, User } from "lucide-react";
import { Card, CardHeader, EmptyState, Pill } from "@/components/ui";
import FormEstimacionVenta from "@/components/FormEstimacionVenta";
import SubmitButton from "@/components/SubmitButton";
import { capturarEstimacionVenta, reenviarEstimacionVenta } from "@/lib/actions";
import { prisma } from "@/lib/prisma";
import { formatFecha } from "@/lib/constants";
import { BarraDescartar, BotonDescartar, CasillaDescartar, Clasificacion } from "./Limpieza";
import { valorDelEquipo } from "@/lib/solicitud-estimacion-venta";
import type { Catalogo, Subcategoria } from "@/lib/categorias";
import { referenciaImportacion } from "@/lib/categorias-server";
import type { Rango } from "@/lib/semaforo";
import type { ReferenciaImportacion } from "@/components/AvisoRangoImportacion";

// Solicitudes que manda Ventas desde el ERP: cuánto cuesta llevar un equipo a
// un cliente. Logística captura costo real y precio sugerido por concepto.

export function getSolicitudesVenta() {
  return prisma.solicitudEstimacionVenta.findMany({
    where: { estatus: { not: "Cancelada" }, descartadaAt: null },
    orderBy: { createdAt: "desc" },
  });
}

type SolicitudVenta = Awaited<ReturnType<typeof getSolicitudesVenta>>[number];

async function getIdsConFoto() {
  const filas = await prisma.solicitudEstimacionVenta.findMany({
    where: { estatus: { not: "Cancelada" }, descartadaAt: null, fotoUrl: { not: null } },
    select: { id: true },
  });
  return new Set(filas.map((f) => f.id));
}

// Precio de compra que mandó Compras por equipo (código EQUI), para las
// solicitudes de Ventas que no lo traen. No importa si aquella ya se cotizó o
// se canceló: el valor del equipo es el mismo. Las descartadas son pruebas.
async function getPreciosDeCompras(solicitudes: SolicitudVenta[]) {
  const codigos = [...new Set(solicitudes.flatMap((s) => (s.equipoCodigo && !s.precioCompra ? [s.equipoCodigo] : [])))];
  if (codigos.length === 0) return new Map<string, number | null>();
  const filas = await prisma.solicitudEstimacion.findMany({
    where: { erpEquipoId: { in: codigos }, descartadaAt: null },
    select: { erpEquipoId: true, precioCompra: true },
  });
  return new Map(filas.map((f) => [f.erpEquipoId, f.precioCompra]));
}

const dinero = (n: number | null, moneda: string) =>
  (n ?? 0).toLocaleString("es-MX", { style: "currency", currency: moneda, minimumFractionDigits: 2 });

function Datos({ s, conFoto, valor }: { s: SolicitudVenta; conFoto: boolean; valor: number | null }) {
  const cliente = [s.clienteNombre, s.clienteCustomer && s.clienteCustomer !== s.clienteNombre && `(${s.clienteCustomer})`]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex gap-3">
      {conFoto && (
        <a href={`/api/foto/estimacion-venta/${s.id}`} target="_blank" rel="noopener noreferrer" className="shrink-0" title="Ver foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/foto/estimacion-venta/${s.id}?t=thumb`}
            alt={`Foto de ${s.equipoNombre}`}
            loading="lazy"
            className="h-16 w-16 rounded-lg object-cover border border-border bg-surface-muted"
          />
        </a>
      )}
      <div className="space-y-1 text-sm">
        <p className="flex flex-wrap items-center gap-x-2 text-ink-secondary">
          <MapPin size={14} className="text-ink-muted" />
          <span>
            <span className="text-ink-muted">Equipo en:</span> {[s.ciudad, s.territorio].filter(Boolean).join(", ") || "—"}
          </span>
          <span className="text-ink-muted">→</span>
          <span>
            <span className="text-ink-muted">Importación:</span> {s.ciudadImportacion ?? "—"}
          </span>
          <span className="text-ink-muted">→</span>
          <span>
            <span className="text-ink-muted">Destino:</span>{" "}
            {[s.ciudadDestino, s.codigoPostal && `CP ${s.codigoPostal}`].filter(Boolean).join(", ") || "—"}
          </span>
        </p>
        <p className="flex flex-wrap items-center gap-2 text-ink-secondary">
          <DollarSign size={14} className="text-ink-muted" />
          <span className="text-ink-muted">Valor del equipo:</span>
          {valor != null ? (
            <>
              <span className="font-semibold text-ink-primary">{dinero(valor, "USD")}</span>
              <span className="text-xs text-ink-muted">(precio de compra)</span>
            </>
          ) : (
            <span>Sin dato del ERP</span>
          )}
        </p>
        <p className="flex flex-wrap items-center gap-2 text-ink-secondary">
          <User size={14} className="text-ink-muted" />
          <span className="text-ink-muted">Cliente:</span> {cliente || "—"}
          {s.nombreContacto && <span className="text-xs text-ink-muted">· Contacto: {s.nombreContacto}</span>}
          {s.direccionPostal && <span className="text-xs text-ink-muted">· {s.direccionPostal}</span>}
        </p>
        <p className="text-xs text-ink-muted">
          {[s.solicitadoPor && `Pidió: ${s.solicitadoPor}`, `Pedida ${formatFecha(s.createdAt)}`].filter(Boolean).join(" · ")}
        </p>
        {s.notas && <p className="text-sm text-ink-secondary">“{s.notas}”</p>}
      </div>
    </div>
  );
}

function Formulario({ s, referencia }: { s: SolicitudVenta; referencia: ReferenciaImportacion }) {
  return (
    <FormEstimacionVenta
      id={s.id}
      cliente={s.clienteNombre ?? s.ciudadDestino ?? s.equipoNombre}
      valores={{
        costoFleteUSA: s.costoFleteUSA,
        costoImportacion: s.costoImportacion,
        costoFleteMX: s.costoFleteMX,
        precioFleteUSA: s.precioFleteUSA,
        precioImportacion: s.precioImportacion,
        precioFleteMX: s.precioFleteMX,
      }}
      comentarios={s.comentarios}
      estimada={s.estatus === "Estimada"}
      estimarFleteMX={s.estimarFleteMX}
      accion={capturarEstimacionVenta}
      referencia={referencia}
    />
  );
}

type Extras = { catalogo: Catalogo; subcategorias: Subcategoria[]; soloLectura: boolean };

function Encabezado({ s, extras }: { s: SolicitudVenta; extras: Extras }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="font-semibold text-sm">{s.equipoNombre}</p>
      <Pill tone="blue">{s.equipoCodigo ?? s.erpEquipoId}</Pill>
      <Pill tone="gray">Ventas</Pill>
      {!s.estimarFleteMX && <Pill tone="gray">Sin flete MX</Pill>}
      <Clasificacion tipo="venta" s={s} {...extras} />
      {!extras.soloLectura && <CasillaDescartar tipo="venta" id={s.id} />}
      {!extras.soloLectura && <BotonDescartar tipo="venta" id={s.id} nombre={s.equipoNombre} />}
    </div>
  );
}

export default async function SeccionVentas({
  solicitudes,
  soloLectura,
  catalogo,
  subcategorias,
  rangos,
}: {
  solicitudes: SolicitudVenta[];
  soloLectura: boolean;
  catalogo: Catalogo;
  subcategorias: Subcategoria[];
  rangos: Rango[];
}) {
  const extras = { catalogo, subcategorias, soloLectura };
  const referencia = (s: SolicitudVenta) => referenciaImportacion({ ...s, aduana: s.ciudadImportacion }, catalogo, rangos);
  const [idsConFoto, preciosDeCompras] = await Promise.all([getIdsConFoto(), getPreciosDeCompras(solicitudes)]);
  const valor = (s: SolicitudVenta) => valorDelEquipo(s.precioCompra, s.equipoCodigo ? preciosDeCompras.get(s.equipoCodigo) : null);
  const pendientes = solicitudes.filter((s) => s.estatus === "Pendiente");
  const estimadas = solicitudes.filter((s) => s.estatus === "Estimada");

  return (
    <>
      <Card>
        <CardHeader
          title="Solicitudes de Ventas"
          subtitle="Flete a la ciudad del cliente: el costo va al estimado del equipo (Compras, pasa al Trato) y el precio sugerido a la cotización del vendedor"
        />
        {!soloLectura && <BarraDescartar tipo="venta" total={solicitudes.length} />}
        {pendientes.length === 0 ? (
          <EmptyState text="No hay solicitudes de Ventas por cotizar." />
        ) : (
          <div className="divide-y divide-border">
            {pendientes.map((s) => (
              <div key={s.id} className="p-5 space-y-3">
                <Encabezado s={s} extras={extras} />
                {s.estimadoAt && <Pill tone="orange">Reabierta por Ventas</Pill>}
                <Datos s={s} conFoto={idsConFoto.has(s.id)} valor={valor(s)} />
                {!soloLectura && <Formulario s={s} referencia={referencia(s)} />}
              </div>
            ))}
          </div>
        )}
      </Card>

      {estimadas.length > 0 && (
        <Card>
          <CardHeader title="Cotizadas para Ventas" subtitle="Si hubo un error, usa Corregir y vuelve a enviar" />
          <div className="divide-y divide-border">
            {estimadas.map((s) => {
              const mx = s.fleteMXMoneda === "MXN" ? "MXN" : "USD";
              return (
                <div key={s.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Encabezado s={s} extras={extras} />
                    {s.erpEnviado ? <Pill tone="green">✓ Cotizado</Pill> : <Pill tone="orange">No confirmada por el ERP</Pill>}
                  </div>
                  <Datos s={s} conFoto={idsConFoto.has(s.id)} valor={valor(s)} />
                  <p className="text-xs text-ink-muted">
                    Estimó {s.estimadoPor} el {formatFecha(s.estimadoAt)} · Flete USA {dinero(s.costoFleteUSA, "USD")} /{" "}
                    {dinero(s.precioFleteUSA, "USD")} · Importación {dinero(s.costoImportacion, "USD")} /{" "}
                    {dinero(s.precioImportacion, "USD")}
                    {s.estimarFleteMX && (
                      <>
                        {" "}· Flete MX {dinero(s.costoFleteMX, mx)} / {dinero(s.precioFleteMX, mx)}
                        {mx === "MXN" && s.tipoCambio ? ` (TC ${s.tipoCambio})` : ""}
                      </>
                    )}{" "}
                    <span>(costo / precio sugerido)</span>
                  </p>
                  {s.comentarios && (
                    <p className="whitespace-pre-line text-sm text-ink-secondary">
                      <span className="text-ink-muted">Comentarios de Logística:</span> {s.comentarios}
                    </p>
                  )}
                  {!s.erpEnviado && s.erpError && <p className="text-xs text-red-600">{s.erpError}</p>}
                  {!soloLectura && !s.erpEnviado && (
                    <form action={reenviarEstimacionVenta}>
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
                        <Formulario s={s} referencia={referencia(s)} />
                      </div>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </>
  );
}
