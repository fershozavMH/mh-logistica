import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verificarPeticionERP, leerJSON, respuestaError, mensajeValidacion, ipDe } from "@/lib/erp-auth";
import { solicitudSchema } from "@/lib/solicitud-estimacion";
import { normalizarFoto } from "@/lib/imagenes";
import { registrarAuditoria } from "@/lib/audit";
import { codigoEquipo } from "@/lib/erp-equipo";
import { clasificacionDelERP } from "@/lib/categorias";
import { getCatalogo } from "@/lib/categorias-server";

// POST /api/erp/solicitudes-estimacion
// El ERP lo llama cuando Compras pulsa "Solicitar estimación a Logística" en
// el equipo (todavía sin comprar). Jaime y Raúl la ven en "Por cotizar".
// Requiere: Authorization: Bearer <MH_LOGISTICA_TOKEN>
//
// {
//   "erpEquipoId": "EQUI-002077",              // obligatorio — equipo en el ERP
//   "equipoDescripcion": "Trompo Revolvedor 2007 Peterbilt 357",
//   "serie": "9698",
//   "proveedor": "RITCHIE BROS AUCTIONEERS",
//   "anio": "2017",                             // número o texto
//   "modelo": "450AJ",
//   "fotoUrl": "data:image/jpeg;base64,..."     // o link http(s)
//   "origenCiudad": "Houston, TX",
//   "fronteraCiudad": "Mexicali / Calexico",    // aduana / frontera de cruce
//   "destinoEstado": "Baja California Norte",
//   "destinoCiudad": "Mexicali",
//   "fechaDisponibilidad": "2026-12-05",
//   "precioCompra": 21025.00,
//   "comprador": "Josue Acosta",
//   "solicitadoPor": "Nombre de quien la pidió",
//   "usuarioErp": "usuario@machineryhunters.com", // usuario del ERP; se regresa en log_estimacion
//   "notas": "Comentarios para Logística",
//   "categoria": "GRUA",                        // MH Categoria Equipo
//   "subcategoria": "TITAN",                    // MH Sub Categoria Equipo
//   "cancelar": false                           // true = Compras canceló la solicitud
// }
//
// Sourcing renombra el documento del equipo en el ERP, así que erpEquipoId
// puede llegar como "(EQUI-002077) - 2007 Peterbilt 357" o "EQUI-002077 -
// Trompo...". La llave de la solicitud es solo el código EQUI-######; el texto
// completo se guarda en erpEquipoNombre y es el que se regresa al ERP.
//
// Upsert por código de equipo: un reenvío (o un renombre) no duplica. Si el equipo ya estaba
// estimado y Compras vuelve a pedir, la solicitud se reabre (queda
// Pendiente, conservando el estimado anterior a la vista). Con
// "cancelar": true pasa a Cancelada.
//
// Respuesta: { "ok": true, "id": "<id interno>", "estatus": "Pendiente", "creada": true }


export async function POST(req: NextRequest) {
  const bloqueo = verificarPeticionERP(req);
  if (bloqueo) return bloqueo;

  const leido = await leerJSON(req);
  if (!leido.ok) return leido.res;

  const parsed = solicitudSchema.safeParse(leido.body);
  if (!parsed.success) {
    return respuestaError(400, `Datos inválidos — ${mensajeValidacion(parsed.error.issues)}`);
  }
  const { cancelar, ...datos } = parsed.data;
  const erpEquipoNombre = datos.erpEquipoId;
  const d = { ...datos, erpEquipoId: codigoEquipo(datos.erpEquipoId) };

  try {
    const existente = await prisma.solicitudEstimacion.findUnique({ where: { erpEquipoId: d.erpEquipoId } });

    if (cancelar) {
      if (!existente) return respuestaError(404, `No hay solicitud para el equipo ${d.erpEquipoId}.`);
      const s = await prisma.solicitudEstimacion.update({
        where: { erpEquipoId: d.erpEquipoId },
        data: { estatus: "Cancelada", erpEquipoNombre },
      });
      await registrarAuditoria({
        accion: "erp.entrante.estimacion.cancelar",
        entidad: "SolicitudEstimacion",
        entidadId: d.erpEquipoId,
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
      erpEquipoNombre,
      equipoDescripcion: d.equipoDescripcion,
      serie: d.serie,
      proveedor: d.proveedor,
      origenCiudad: d.origenCiudad,
      precioCompra: d.precioCompra,
      comprador: d.comprador,
      solicitadoPor: d.solicitadoPor,
      usuarioErp: d.usuarioErp,
      notas: d.notas,
      anio: d.anio,
      modelo: d.modelo,
      ...clasificacionDelERP(d, await getCatalogo()),
      fronteraCiudad: d.fronteraCiudad,
      destinoEstado: d.destinoEstado,
      destinoCiudad: d.destinoCiudad,
      fechaDisponibilidad: d.fechaDisponibilidad,
      fotoUrl: await fotoParaGuardar(d.fotoUrl, d.erpEquipoId),
    };

    const solicitud = existente
      ? await prisma.solicitudEstimacion.update({
          where: { erpEquipoId: d.erpEquipoId },
          // Si ya estaba cotizada, Compras la está pidiendo otra vez: empieza
          // un ciclo nuevo para el tiempo de respuesta. Si seguía pendiente,
          // se respeta la hora del primer pedido.
          data: {
            ...campos,
            estatus: "Pendiente",
            // si se había descartado como prueba y el ERP la vuelve a mandar, reaparece
            descartadaAt: null,
            descartadaPor: null,
            ...(existente.estatus !== "Pendiente" ? { solicitadaAt: new Date() } : {}),
          },
        })
      : await prisma.solicitudEstimacion.create({
          data: {
            ...campos,
            erpEquipoId: d.erpEquipoId,
            equipoDescripcion: d.equipoDescripcion ?? d.nombre ?? "Equipo sin descripción",
          },
        });

    await registrarAuditoria({
      accion: existente ? "erp.entrante.estimacion.reabrir" : "erp.entrante.estimacion.crear",
      entidad: "SolicitudEstimacion",
      entidadId: d.erpEquipoId,
      usuario: "ERP",
      httpStatus: existente ? 200 : 201,
      detalle: `desde ${ipDe(req)}`,
    });

    revalidatePath("/por-cotizar");

    return NextResponse.json(
      { ok: true, id: solicitud.id, estatus: solicitud.estatus, creada: !existente },
      { status: existente ? 200 : 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[api/erp/solicitudes-estimacion]", err);
    await registrarAuditoria({
      accion: "erp.entrante.estimacion.error",
      entidad: "SolicitudEstimacion",
      entidadId: d.erpEquipoId,
      usuario: "ERP",
      httpStatus: 500,
      detalle: err instanceof Error ? err.message : "Error desconocido",
    });
    return respuestaError(500, "Error interno al guardar la solicitud en MH Logística.");
  }
}

// Data URL → WebP normalizado (máx. 1200 px, sin EXIF). Un link http(s) se
// guarda tal cual. Si la foto no es una imagen válida no se rechaza la
// solicitud: se guarda sin foto y queda en la bitácora. undefined = no se
// toca la foto que ya tenía (Prisma ignora undefined).
async function fotoParaGuardar(foto: string | undefined, equipo: string): Promise<string | undefined> {
  if (!foto) return undefined;
  if (/^https?:\/\//i.test(foto)) return foto;
  try {
    return (await normalizarFoto(foto)) ?? undefined;
  } catch (err) {
    await registrarAuditoria({
      accion: "erp.entrante.estimacion.foto_invalida",
      entidad: "SolicitudEstimacion",
      entidadId: equipo,
      usuario: "ERP",
      detalle: err instanceof Error ? err.message : "Foto inválida",
    });
    return undefined;
  }
}
