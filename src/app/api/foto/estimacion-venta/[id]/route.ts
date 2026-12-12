import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthRole } from "@/lib/auth-server";
import { respuestaFoto } from "@/lib/imagenes";

// Foto del equipo de una solicitud de estimación de venta (requiere sesión).
// Si el ERP mandó un link en vez de la imagen, se redirige a ese link.
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await getAuthRole())) return new Response("No autorizado", { status: 401 });
  const { id } = await ctx.params;
  const tamano = req.nextUrl.searchParams.get("t") === "thumb" ? "thumb" : "full";
  const s = await prisma.solicitudEstimacionVenta.findUnique({ where: { id }, select: { fotoUrl: true } });
  if (s?.fotoUrl && /^https?:\/\//i.test(s.fotoUrl)) return Response.redirect(s.fotoUrl, 302);
  return respuestaFoto(s?.fotoUrl, tamano, "corta");
}
