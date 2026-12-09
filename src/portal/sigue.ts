import type { AgendaMeeting, Project } from '../types';
import { enPausa, esClientePaf } from '../types';

/**
 * "Lo que sigue" con un cliente: UNA cosa, la más importante hoy, con el botón que la resuelve.
 * Reemplaza a la "próxima acción" escrita a mano en PAF y web (dic 2026). Función pura.
 */
export type AccionSigue = 'revisar' | 'reporte' | 'recordar' | 'reunion' | 'entregar' | null;
export type LoQueSigue = { texto: string; detalle?: string; accion: AccionSigue; boton?: string; id?: string };

type ProyectoSigue = Pick<Project, 'id' | 'pafTareas' | 'pafEntregas' | 'pafReportes' | 'serviceType' | 'projectType' | 'pafStage' | 'pafMilestones' | 'status' | 'pafPortal'>;

const ddmm = (f: string) => f.slice(5, 10).split('-').reverse().join('/');

/** Lunes de la semana de `hoy` (YYYY-MM-DD) */
function lunesDe(hoy: string): string {
  const d = new Date(`${hoy}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toLocaleDateString('en-CA');
}

export function loQueSigue(p: ProyectoSigue, meetings: Pick<AgendaMeeting, 'projectId' | 'date' | 'time' | 'completed' | 'proposed'>[], hoy: string): LoQueSigue {
  const tareas = p.pafTareas || [];
  const entregas = p.pafEntregas || [];
  const paf = esClientePaf(p);
  if (enPausa(p, hoy)) {
    const hasta = p.pafPortal?.pausa?.hasta;
    return { texto: 'En pausa', detalle: hasta ? `Como acordaron, vuelve el ${ddmm(hasta)}. No se le reclama nada.` : 'Como acordaron. No se le reclama nada hasta que vuelva.', accion: null };
  }

  const terminadas = tareas.filter((t) => t.estado === 'enviada');
  if (terminadas.length) {
    return terminadas.length === 1
      ? { texto: `Terminó «${terminadas[0].titulo}»`, detalle: 'Revisala y marcala lista o pedile ajustes.', accion: 'revisar', boton: 'Revisarla', id: terminadas[0].id }
      : { texto: `Terminó ${terminadas.length} tareas`, detalle: 'Revisalas y marcalas listas o pedile ajustes.', accion: 'revisar', boton: 'Revisarlas' };
  }

  const dia = new Date(`${hoy}T12:00:00`).getDay();
  if (paf && (dia === 5 || dia === 6) && !(p.pafReportes || []).some((r) => r.hasta >= lunesDe(hoy))) {
    return { texto: 'Falta el reporte de esta semana', detalle: 'Se arma con lo que cargaste; los números los ponés vos.', accion: 'reporte', boton: 'Armar el reporte' };
  }

  const vencidas = tareas.filter((t) => t.estado === 'habilitada' && (t.responsable || 'estudio') === 'estudio' && t.fecha && t.fecha < hoy)
    .sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
  if (vencidas.length) {
    return { texto: `Se le pasó «${vencidas[0].titulo}»`, detalle: `Era para el ${ddmm(vencidas[0].fecha!)}${vencidas.length > 1 ? ` (y ${vencidas.length - 1} más)` : ''}. Un WhatsApp y listo.`, accion: 'recordar', boton: 'Recordárselo' };
  }

  // Una reunión propuesta (esperando que la confirme) también cuenta: no pide agendar otra
  const proxima = meetings.filter((m) => m.projectId === p.id && !m.completed && m.date >= hoy)
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0];
  if (!proxima) {
    return { texto: 'No hay reunión agendada', detalle: 'Dejá la próxima en agenda así nadie se cuelga.', accion: 'reunion', boton: 'Agendar la reunión' };
  }

  const porPreparar = entregas.find((d) => !d.estado && !d.publicada);
  if (porPreparar) {
    return { texto: `Preparar: ${porPreparar.titulo}`, detalle: 'Cuando la tengas, entregala en un gesto con el link.', accion: 'entregar', boton: 'Entregarla', id: porPreparar.id };
  }

  return { texto: 'Todo en marcha', detalle: proxima ? `Próxima reunión el ${ddmm(proxima.date)}${proxima.time ? ` a las ${proxima.time}` : ''}.` : undefined, accion: null };
}
