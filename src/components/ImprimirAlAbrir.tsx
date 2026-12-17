"use client";

import { useEffect } from "react";

// Abre el diálogo de imprimir (Guardar como PDF) en cuanto carga la página.
// Se usa con ?pdf=1 en la vista de equipos en operación.
export default function ImprimirAlAbrir() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, []);
  return null;
}
