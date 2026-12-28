import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import SubmitButton from "@/components/SubmitButton";
import SubcategoriaSelect from "@/components/SubcategoriaSelect";
import { Pill } from "@/components/ui";
import { descartarSolicitudes, asignarSubcategoria } from "@/lib/cotizacion-actions";
import { clasificar, etiquetaClasificacion, valorClasificacion, type Catalogo, type Subcategoria } from "@/lib/categorias";

// Piezas de Por cotizar para la junta del 16-dic-2026: descartar solicitudes
// de prueba (varias a la vez) y clasificar por subcategoría del ERP.

type Tipo = "compra" | "venta";
const formId = (tipo: Tipo) => `descartar-${tipo}`;

// Barra con el botón; las casillas de cada solicitud se ligan a este
// formulario con el atributo form=, así pueden estar en tarjetas distintas.
export function BarraDescartar({ tipo, total }: { tipo: Tipo; total: number }) {
  if (total === 0) return null;
  return (
    <form id={formId(tipo)} action={descartarSolicitudes} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2 border-b border-border bg-surface-muted text-xs text-ink-secondary">
      <input type="hidden" name="tipo" value={tipo} />
      <span>Marca las solicitudes de prueba y descártalas: dejan de verse aquí y no cuentan en Reportes. Si el ERP la vuelve a mandar, reaparece.</span>
      <ConfirmSubmitButton
        confirmText="¿Descartar las solicitudes marcadas como pruebas? Se ocultan de Por cotizar y de los tiempos de Reportes. La unidad que se haya creado en Operaciones no se borra."
        className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
      >
        Descartar marcadas
      </ConfirmSubmitButton>
    </form>
  );
}

export function CasillaDescartar({ tipo, id }: { tipo: Tipo; id: string }) {
  return (
    <label className="inline-flex items-center gap-1 text-xs text-ink-muted" title="Marcar como prueba para descartar">
      <input type="checkbox" name="ids" value={id} form={formId(tipo)} />
      Prueba
    </label>
  );
}

// Botón de cada tarjeta: descarta solo esa solicitud, con confirmación. Usa la
// misma acción que "Descartar marcadas" (borrado lógico, no cuenta en Reportes).
export function BotonDescartar({ tipo, id, nombre }: { tipo: Tipo; id: string; nombre: string }) {
  return (
    <form action={descartarSolicitudes} className="ml-auto">
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="ids" value={id} />
      <ConfirmSubmitButton
        confirmText={`¿Descartar "${nombre}"? Deja de verse en Por cotizar y no cuenta en los tiempos de Reportes. No se avisa al ERP; si el ERP la vuelve a mandar, reaparece. La unidad que se haya creado en Operaciones no se borra.`}
        title="Descartar esta solicitud (prueba o duplicada)"
        className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
      >
        Descartar
      </ConfirmSubmitButton>
    </form>
  );
}

// Categoría del ERP de la solicitud y, para quien puede editar, una lista para
// elegir o corregir la subcategoría.
export function Clasificacion({
  tipo,
  s,
  catalogo,
  subcategorias,
  soloLectura,
}: {
  tipo: Tipo;
  s: { id: string; categoria: string | null; subcategoria: string | null };
  catalogo: Catalogo;
  subcategorias: Subcategoria[];
  soloLectura: boolean;
}) {
  const c = clasificar(s, catalogo);
  const texto = c.categoria ? etiquetaClasificacion(c) : null;
  if (soloLectura) return texto ? <Pill tone="gray">{texto}</Pill> : null;
  return (
    <details className="group inline-block">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
        {texto ? <Pill tone="gray">{texto}</Pill> : <Pill tone="orange">Sin categoría · elegir</Pill>}
      </summary>
      <form action={asignarSubcategoria} className="mt-2 flex flex-wrap items-center gap-2">
        <input type="hidden" name="tipo" value={tipo} />
        <input type="hidden" name="id" value={s.id} />
        <SubcategoriaSelect
          subcategorias={subcategorias}
          valor={valorClasificacion(c)}
          conCategoria
          className="rounded-md border border-border px-2 py-1 text-xs"
          vacio="Elige subcategoría…"
        />
        <SubmitButton pendingText="Guardando…" className="rounded-md border border-border px-2 py-1 text-xs hover:bg-surface-muted">
          Guardar
        </SubmitButton>
      </form>
    </details>
  );
}
