import { etiquetaCategoria, type Subcategoria, agruparPorCategoria } from "@/lib/categorias";

// Lista desplegable del catálogo del ERP: categorías (Grúas, Concreto...) como
// grupos y sus subcategorías como opciones. Al guardar se manda la
// subcategoría; la categoría sale del catálogo.
export default function SubcategoriaSelect({
  subcategorias,
  valor,
  name = "subcategoria",
  className = "rounded-lg border border-border px-3 py-2 text-sm",
  vacio = "Sin subcategoría",
}: {
  subcategorias: Subcategoria[];
  valor?: string | null;
  name?: string;
  className?: string;
  vacio?: string;
}) {
  const grupos = agruparPorCategoria(subcategorias);
  const conocido = !valor || subcategorias.some((s) => s.nombre === valor);
  return (
    <select name={name} defaultValue={valor ?? ""} className={className}>
      <option value="">{vacio}</option>
      {!conocido && <option value={valor!}>{valor} (no está en el catálogo)</option>}
      {grupos.map((g) => (
        <optgroup key={g.categoria} label={etiquetaCategoria(g.categoria)}>
          {g.subcategorias.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
