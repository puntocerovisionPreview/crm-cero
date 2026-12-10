import type { AgendaMeeting, Project } from '../types';
import { PASOS_CAMINO, estadosDelCamino } from '../portal/camino';

type ProyectoCamino = Parameters<typeof estadosDelCamino>[0];

/**
 * Lo de la ficha del cliente que se puede calcular sin pantalla (dic 2026).
 */

const DIA = 86400000;
const dias = (desde: string, hasta: string) => Math.floor((Date.parse(`${hasta.slice(0, 10)}T12:00:00`) - Date.parse(`${desde.slice(0, 10)}T12:00:00`)) / DIA);

export type UltimoContacto = { fecha: string | null; dias: number | null; texto: string; tono: 'ok' | 'atencion' | 'riesgo' | 'sin_dato' };

/**
 * Último contacto real: la fecha anotada a mano (lastContactDate) o la última reunión que ya pasó,
 * la más nueva de las dos. Reemplaza el "Al día" que estaba escrito fijo.
 */
export function ultimoContacto(p: Pick<Project, 'id' | 'clientName' | 'lastContactDate'>, meetings: Pick<AgendaMeeting, 'projectId' | 'projectName' | 'date' | 'proposed'>[], today: string): UltimoContacto {
  const reuniones = meetings
    .filter((m) => !m.proposed && (m.projectId === p.id || (!!m.projectName && m.projectName.toLowerCase() === p.clientName.toLowerCase())) && m.date && m.date <= today)
    .map((m) => m.date.slice(0, 10));
  const fechas = [...reuniones, ...(p.lastContactDate ? [p.lastContactDate.slice(0, 10)] : [])].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today).sort();
  const fecha = fechas[fechas.length - 1] || null;
  if (!fecha) return { fecha: null, dias: null, texto: 'Sin contacto registrado', tono: 'sin_dato' };
  const n = dias(fecha, today);
  const texto = n <= 0 ? 'Último contacto: hoy' : n === 1 ? 'Último contacto: ayer' : `Último contacto hace ${n} días`;
  return { fecha, dias: n, texto, tono: n <= 14 ? 'ok' : n <= 30 ? 'atencion' : 'riesgo' };
}

/** El avance PAF, uno solo para la ficha y la lista: el paso del Camino ("Paso 4 de 15 · Diagnóstico") */
export function avancePaf(p: ProyectoCamino): { label: string; hecho: number; total: number } {
  const e = estadosDelCamino(p);
  const total = PASOS_CAMINO.length;
  const ahora = PASOS_CAMINO.find((x) => e[x.id] === 'ahora');
  if (!ahora) {
    const hechos = PASOS_CAMINO.filter((x) => e[x.id] === 'hecho').length;
    return { label: hechos ? 'Camino completo' : 'Sin empezar', hecho: hechos ? total : 0, total };
  }
  return { label: `Paso ${ahora.n} de ${total} · ${ahora.titulo}`, hecho: ahora.n, total };
}
