/** Cuántas veces el cliente web pidió cambios en una entrega (cada "con ajustes" queda en el historial) */
export function rondasWeb(p: { pafHistorial?: { texto: string }[] }): number {
  return (p.pafHistorial || []).filter((h) => h.texto.startsWith('Entrega con ajustes')).length;
}
