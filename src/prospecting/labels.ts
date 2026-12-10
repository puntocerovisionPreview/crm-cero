/**
 * Un solo nombre para cada acción de Prospección, en todas las pantallas
 * (antes había "Respondió", "Sí, me respondió", "Ahora sí respondió", "Ya envié el mensaje",
 * "Mensaje enviado", "Aceptó: es cliente", "Cerrado: es cliente", "Pasar a cliente"…).
 */
export const LABELS = {
  respondio: 'Me respondió',
  enviado: 'Ya lo mandé',
  llamada: 'Agendar llamada',
  cliente: 'Es cliente',
  noInteresa: 'No le interesa',
  noContactar: 'No contactar nunca más',
} as const;
