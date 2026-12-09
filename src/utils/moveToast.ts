// Textos del aviso al mover una tarea o reunión de fecha: siempre la fecha real.

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function parse(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}

function dayDiff(a: string, b: string): number {
  return Math.round((parse(a).getTime() - parse(b).getTime()) / 86400000);
}

/** "a hoy", "a mañana", "a ayer", "al jueves 11", "al lunes 4 de enero". */
export function moveTargetPhrase(target: string, today: string): string {
  const diff = dayDiff(target, today);
  if (diff === 0) return 'a hoy';
  if (diff === 1) return 'a mañana';
  if (diff === -1) return 'a ayer';
  const d = parse(target);
  const t = parse(today);
  const sameMonth = d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear();
  const base = `${WEEKDAYS[d.getDay()]} ${d.getDate()}`;
  if (sameMonth) return `al ${base}`;
  const sameYear = d.getFullYear() === t.getFullYear();
  return `al ${base} de ${MONTHS[d.getMonth()]}${sameYear ? '' : ` de ${d.getFullYear()}`}`;
}

/** "Movida al jueves 11" o "5 tareas movidas a hoy". */
export function moveToastText(count: number, target: string, today: string, kind: 'tarea' | 'reunion' = 'tarea'): string {
  const phrase = moveTargetPhrase(target, today);
  if (count <= 1) return `${kind === 'reunion' ? 'Reunión movida' : 'Movida'} ${phrase}`;
  return `${count} ${kind === 'reunion' ? 'reuniones movidas' : 'tareas movidas'} ${phrase}`;
}
