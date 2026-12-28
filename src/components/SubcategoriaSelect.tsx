import { etiquetaCategoria, PREFIJO_CATEGORIA, type Subcategoria, agruparPorCategoria } from "@/lib/categorias";

// Lista desplegable del catálogo del ERP: categorías (Grúas, Concreto...) como
// grupos y sus subcategorías como opciones. Al guardar se manda la
// subcategoría; la categoría sale del catálogo. Con `conCategoria` también se
// puede dejar solo la categoría ("cat:ELEVACION", ver leerClasificacion).
export default function SubcategoriaSelect({
  subcategorias,
  valor,
  name = "subcategoria",
  className = "rounded-lg border border-border px-3 py-2 text-sm",
  vacio = "Sin subcategoría",
  conCategoria = false,
}: {
  subcategorias: Subcategoria[];
  valor?: string | null;
  name?: string;
  className?: string;
  vacio?: string;
  conCategoria?: boolean;
}) {
  const grupos = agruparPorCategoria(subcategorias);
  const conocido = !valor || subcategorias.some((s) => s.nombre === valor) || (conCategoria && valor.startsWith(PREFIJO_CATEGORIA));
  return (
    <select name={name} defaultValue={valor ?? ""} className={className}>
      <option value="">{vacio}</option>
      {!conocido && <option value={valor!}>{valor} (ya no está en el catálogo del ERP)</option>}
      {grupos.map((g) => (
        <optgroup key={g.categoria} label={etiquetaCategoria(g.categoria)}>
          {conCategoria && <option value={`${PREFIJO_CATEGORIA}${g.categoria}`}>{etiquetaCategoria(g.categoria)} (sin subcategoría)</option>}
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
