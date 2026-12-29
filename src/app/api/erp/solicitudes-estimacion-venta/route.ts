import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verificarPeticionERP, leerJSON, respuestaError, mensajeValidacion, ipDe } from "@/lib/erp-auth";
import { camposRecibidos, precioYAduana, solicitudVentaSchema } from "@/lib/solicitud-estimacion-venta";
import { normalizarFoto } from "@/lib/imagenes";
import { registrarAuditoria } from "@/lib/audit";
import { codigoEquipo } from "@/lib/erp-equipo";
import { clasificacionDelERP } from "@/lib/categorias";
import { getCatalogo } from "@/lib/categorias-server";

// POST /api/erp/solicitudes-estimacion-venta
// El ERP lo llama cuando Ventas pide a Logística cuánto cuesta llevar un
// equipo a un cliente. Jaime y Raúl la ven en "Por cotizar" → Ventas, y
// capturan costo y precio sugerido de flete USA, importación y flete MX.
// Requiere: Authorization: Bearer <MH_LOGISTICA_TOKEN>
//
// {
//   "erpEquipoId": "<name del equipo>",            // obligatorio
//   "erpFilaId": "<name del row>",                  // obligatorio — llave de la solicitud
//   "equipo": {
//     "nombre": "...",                               // obligatorio
//     "categoria": "<custom_categoria_equipo>",
//     "subcategoria": "<MH Sub Categoria Equipo>",
//     "fotoUrl": "data:image/jpeg;base64,...",      // o link http(s)
//     "ciudad": "...", "territorio": "...", "ciudadImportacion": "...",
//     "precioVenta": 25000.00,                      // "Precio de la Unidad" de la fila, USD; es el valor que ve Logística
//     "precioCompra": 21025.00                      // USD
//   },
//   "cliente": {
//     "customer": "...", "nombre": "...", "nombreContacto": "...",
//     "direccionPostal": "...", "ciudadDestino": "...", "codigoPostal": "...",
//     "ciudadImportacion": "MEXICALI / CALEXICO"     // aduana a cotizar (también se acepta en equipo)
//   },
//   "precioCompra": 7500.00,                       // así manda el ERP el "Precio de la Unidad" (venta), USD
//   "notas": "<Notas de la Cotización>",
//   "solicitadoPor": "<vendedor>",
//   "usuarioErp": "<usuario del ERP>",              // se regresa en log_estimacion_venta
//   "estimarFleteMx": 1,                             // 1 = también flete MX, 0 = no (si no viene: 1)
//   "cancelar": false                                // true = Ventas canceló la solicitud
// }
//
// Upsert por erpFilaId: un reenvío no duplica. Si ya estaba estimada y Ventas
// vuelve a mandarla, se reabre (Pendiente, con el estimado anterior a la vista).
// Respuesta: { "ok": true, "id": "<id interno>", "estatus": "Pendiente", "creada": true }

export async function POST(req: NextRequest) {
  const bloqueo = verificarPeticionERP(req);
  if (bloqueo) return bloqueo;

  const leido = await leerJSON(req);
  if (!leido.ok) return leido.res;

  console.info("[api/erp/solicitudes-estimacion-venta] campos", camposRecibidos(leido.body));
  const parsed = solicitudVentaSchema.safeParse(leido.body);
  if (!parsed.success) {
    return respuestaError(400, `Datos inválidos — ${mensajeValidacion(parsed.error.issues)}`);
  }
  const { cancelar, erpFilaId, erpEquipoId, equipo, cliente, notas, solicitadoPor, usuarioErp, estimarFleteMx } = parsed.data;

  try {
    const existente = await prisma.solicitudEstimacionVenta.findUnique({ where: { erpFilaId } });

    if (cancelar) {
      if (!existente) return respuestaError(404, `No hay solicitud de venta para la fila ${erpFilaId}.`);
      const s = await prisma.solicitudEstimacionVenta.update({ where: { erpFilaId }, data: { estatus: "Cancelada" } });
      await registrarAuditoria({
        accion: "erp.entrante.estimacion_venta.cancelar",
        entidad: "SolicitudEstimacionVenta",
        entidadId: erpFilaId,
        usuario: "ERP",
        httpStatus: 200,
        detalle: `desde ${ipDe(req)}`,
      });
      revalidatePath("/por-cotizar");
      return NextResponse.json(
        { ok: true, id: s.id, estatus: s.estatus, creada: false },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const campos = {
      erpEquipoId,
      equipoCodigo: /EQUI-\d+/i.test(erpEquipoId) ? codigoEquipo(erpEquipoId) : null,
      equipoNombre: equipo!.nombre!,
      ...clasificacionDelERP({ categoria: equipo?.categoria, subcategoria: equipo?.subcategoria }, await getCatalogo()),
      ciudad: equipo?.ciudad,
      territorio: equipo?.territorio,
      ...precioYAduana(parsed.data),
      precioCompra: equipo?.precioCompra,
      fotoUrl: await fotoParaGuardar(equipo?.fotoUrl, erpFilaId),
      clienteCustomer: cliente?.customer,
      clienteNombre: cliente?.nombre,
      nombreContacto: cliente?.nombreContacto,
      direccionPostal: cliente?.direccionPostal,
      ciudadDestino: cliente?.ciudadDestino,
      codigoPostal: cliente?.codigoPostal,
      notas,
      solicitadoPor,
      usuarioErp,
      estimarFleteMX: estimarFleteMx ?? true,
    };

    const solicitud = existente
      ? await prisma.solicitudEstimacionVenta.update({
          where: { erpFilaId },
          data: {
            ...campos,
            estatus: "Pendiente",
            descartadaAt: null,
            descartadaPor: null,
            ...(existente.estatus !== "Pendiente" ? { solicitadaAt: new Date() } : {}),
          },
        })
      : await prisma.solicitudEstimacionVenta.create({ data: { ...campos, erpFilaId } });

    await registrarAuditoria({
      accion: existente ? "erp.entrante.estimacion_venta.reabrir" : "erp.entrante.estimacion_venta.crear",
      entidad: "SolicitudEstimacionVenta",
      entidadId: erpFilaId,
      usuario: "ERP",
      httpStatus: existente ? 200 : 201,
      detalle: `${erpEquipoId} · desde ${ipDe(req)}`,
    });

    revalidatePath("/por-cotizar");

    return NextResponse.json(
      { ok: true, id: solicitud.id, estatus: solicitud.estatus, creada: !existente },
      { status: existente ? 200 : 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[api/erp/solicitudes-estimacion-venta]", err);
    await registrarAuditoria({
      accion: "erp.entrante.estimacion_venta.error",
      entidad: "SolicitudEstimacionVenta",
      entidadId: erpFilaId,
      usuario: "ERP",
      httpStatus: 500,
      detalle: err instanceof Error ? err.message : "Error desconocido",
    });
    return respuestaError(500, "Error interno al guardar la solicitud de venta en MH Logística.");
  }
}

// Data URL → WebP normalizado; link http(s) tal cual. Una foto inválida no
// rechaza la solicitud: se guarda sin foto y queda en la bitácora.
async function fotoParaGuardar(foto: string | undefined, fila: string): Promise<string | undefined> {
  if (!foto) return undefined;
  if (/^https?:\/\//i.test(foto)) return foto;
  try {
    return (await normalizarFoto(foto)) ?? undefined;
  } catch (err) {
    await registrarAuditoria({
      accion: "erp.entrante.estimacion_venta.foto_invalida",
      entidad: "SolicitudEstimacionVenta",
      entidadId: fila,
      usuario: "ERP",
      detalle: err instanceof Error ? err.message : "Foto inválida",
    });
    return undefined;
  }
}
