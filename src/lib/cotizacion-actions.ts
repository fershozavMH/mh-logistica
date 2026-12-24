"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSesion } from "@/lib/auth-server";
import { registrarAuditoria } from "@/lib/audit";
import { sincronizarCategorias } from "@/lib/erp";
import { CATEGORIAS_ERP } from "@/lib/categorias";
import { FRONTERAS, validarRango } from "@/lib/semaforo";

// Acciones de la junta del 16-dic-2026: descartar solicitudes de prueba,
// clasificar por subcategoría, catálogo de categorías y rangos del semáforo.

async function sesionConEscritura() {
  const s = await getSesion();
  if (!s || s.rol === "lectura") throw new Error("Tu acceso es de solo lectura — no puedes hacer cambios.");
  return s;
}

async function sesionAdmin() {
  const s = await getSesion();
  if (!s || s.rol !== "total") throw new Error("Solo el administrador puede hacer este cambio.");
  return s;
}

const tipoDe = (v: FormDataEntryValue | null) => (v === "venta" ? "venta" : "compra");

function idsDe(formData: FormData): string[] {
  return [...new Set(formData.getAll("ids").filter((v): v is string => typeof v === "string" && v.length > 0))].slice(0, 500);
}

// Descarta solicitudes de prueba de Por cotizar (Compras o Ventas). Borrado
// lógico: la fila queda con quién y cuándo, deja de verse y sus vueltas no
// cuentan en "Tiempo para cotizar". Si el ERP la vuelve a mandar, reaparece.
// No toca la unidad que se haya creado en Operaciones al cotizarla.
export async function descartarSolicitudes(formData: FormData) {
  const sesion = await sesionConEscritura();
  const tipo = tipoDe(formData.get("tipo"));
  const ids = idsDe(formData);
  if (ids.length === 0) throw new Error("Marca al menos una solicitud para descartar.");
  const data = { descartadaAt: new Date(), descartadaPor: sesion.nombre };

  if (tipo === "venta") {
    await prisma.$transaction([
      prisma.solicitudEstimacionVenta.updateMany({ where: { id: { in: ids }, descartadaAt: null }, data }),
      prisma.estimacionCiclo.updateMany({ where: { solicitudVentaId: { in: ids } }, data: { descartado: true } }),
    ]);
  } else {
    await prisma.$transaction([
      prisma.solicitudEstimacion.updateMany({ where: { id: { in: ids }, descartadaAt: null }, data }),
      prisma.estimacionCiclo.updateMany({ where: { solicitudId: { in: ids } }, data: { descartado: true } }),
    ]);
  }
  await registrarAuditoria({
    accion: tipo === "venta" ? "estimacion_venta.descartar" : "estimacion.descartar",
    entidad: tipo === "venta" ? "SolicitudEstimacionVenta" : "SolicitudEstimacion",
    usuario: `${sesion.nombre} <${sesion.email}>`,
    detalle: `${ids.length} solicitud(es): ${ids.join(", ").slice(0, 400)}`,
  });
  revalidatePath("/por-cotizar");
  revalidatePath("/reportes");
}

// Logística elige la subcategoría cuando el ERP no la mandó (o la corrige).
// También se corrige en sus vueltas de tiempo para cotizar.
export async function asignarSubcategoria(formData: FormData) {
  const sesion = await sesionConEscritura();
  const tipo = tipoDe(formData.get("tipo"));
  const id = String(formData.get("id") ?? "");
  const nombre = String(formData.get("subcategoria") ?? "").trim();
  if (!id) throw new Error("Falta la solicitud.");
  const sub = nombre ? await prisma.subcategoriaEquipo.findUnique({ where: { nombre } }) : null;
  if (nombre && !sub) throw new Error("Esa subcategoría no está en el catálogo; sincroniza las categorías del ERP.");
  const data = { subcategoria: sub?.nombre ?? null, categoria: sub?.categoria ?? null };

  if (tipo === "venta") {
    await prisma.$transaction([
      prisma.solicitudEstimacionVenta.update({ where: { id }, data }),
      prisma.estimacionCiclo.updateMany({ where: { solicitudVentaId: id }, data }),
    ]);
  } else {
    const s = await prisma.solicitudEstimacion.update({ where: { id }, data });
    await prisma.estimacionCiclo.updateMany({ where: { solicitudId: id }, data });
    // la unidad que nació de esta solicitud, si no tiene subcategoría
    await prisma.shipment.updateMany({ where: { erpEquipoId: s.erpEquipoId, subcategoria: null }, data: { subcategoria: data.subcategoria } });
  }
  await registrarAuditoria({
    accion: "categoria.asignar",
    entidad: tipo === "venta" ? "SolicitudEstimacionVenta" : "SolicitudEstimacion",
    entidadId: id,
    usuario: `${sesion.nombre} <${sesion.email}>`,
    detalle: nombre ? `${data.categoria} / ${data.subcategoria}` : "sin subcategoría",
  });
  revalidatePath("/por-cotizar");
  revalidatePath("/reportes");
}

export async function actualizarCatalogoCategorias() {
  await sesionAdmin();
  const r = await sincronizarCategorias();
  revalidatePath("/semaforo");
  redirect(r.ok ? `/semaforo?sync=ok&n=${r.actualizadas ?? 0}` : `/semaforo?sync=error`);
}

// Guarda (o borra, si los dos montos quedan vacíos) el rango de una
// categoría o subcategoría, en una frontera o en todas ("").
// Lo pueden hacer los usuarios de operación (Logística ajusta sus topes); cada
// cambio queda en la bitácora.
export async function guardarRangoImportacion(formData: FormData) {
  const sesion = await sesionConEscritura();
  const categoria = String(formData.get("categoria") ?? "");
  const subcategoria = String(formData.get("subcategoria") ?? "").trim();
  const frontera = String(formData.get("frontera") ?? "");
  if (!(CATEGORIAS_ERP as readonly string[]).includes(categoria)) throw new Error("Categoría inválida.");
  if (frontera && !(FRONTERAS as readonly string[]).includes(frontera)) throw new Error("Frontera inválida.");
  if (subcategoria && !(await prisma.subcategoriaEquipo.findUnique({ where: { nombre: subcategoria } }))) {
    throw new Error("Esa subcategoría no está en el catálogo.");
  }
  const leer = (k: string) => {
    const t = String(formData.get(k) ?? "").replace(/[^0-9.]/g, "");
    return t === "" ? NaN : Number(t);
  };
  const desde = leer("verdeDesde");
  const verdeDesde = Number.isNaN(desde) ? null : desde;
  const verde = leer("verdeHasta");
  const amarillo = leer("amarilloHasta");
  const llave = { categoria_subcategoria_frontera: { categoria, subcategoria, frontera } };

  if (Number.isNaN(verde) && Number.isNaN(amarillo)) {
    await prisma.rangoImportacion.deleteMany({ where: { categoria, subcategoria, frontera } });
  } else {
    const error = validarRango(verdeDesde, verde, amarillo);
    if (error) throw new Error(error);
    await prisma.rangoImportacion.upsert({
      where: llave,
      create: { categoria, subcategoria, frontera, verdeDesde, verdeHasta: verde, amarilloHasta: amarillo, actualizadoPor: sesion.nombre },
      update: { verdeDesde, verdeHasta: verde, amarilloHasta: amarillo, actualizadoPor: sesion.nombre },
    });
  }
  await registrarAuditoria({
    accion: "semaforo.rango",
    entidad: "RangoImportacion",
    entidadId: `${categoria}/${subcategoria || "*"}/${frontera || "*"}`,
    usuario: `${sesion.nombre} <${sesion.email}>`,
    detalle: Number.isNaN(verde) && Number.isNaN(amarillo) ? "borrado" : `${verdeDesde === null ? "" : `promedio desde ${verdeDesde} · `}verde ≤ ${verde} · amarillo ≤ ${amarillo}`,
  });
  revalidatePath("/semaforo");
}
