// El camino de PAF: los pasos grandes del método, en orden, para saber siempre "cuál es el próximo".
// Es una guía, no una regla: cualquier paso se marca a mano (hecho, ahora, después o no va),
// y entre medio se suman las tareas que hagan falta sin cambiar el camino.
import { safeHttpsUrl, type PafTask } from './model';
import { tipoDeLink, type PafBloque } from './bloques';
import type { Etapa, Servicio, TemaEstado, TemaId } from './presencia';
import { PRESENCIA_TEMAS, faseDelTema } from './presencia';
import type { Recurso } from '../biblioteca/model';

export type EstadoPaso = 'hecho' | 'ahora' | 'despues' | 'no';
export const ESTADO_PASO_LABEL: Record<EstadoPaso, string> = { hecho: 'Hecho', ahora: 'Ahora', despues: 'Después', no: 'No va' };

export type LetraEtapa = 'P' | 'A' | 'F';
export const LETRA_ETAPA: Record<LetraEtapa, { etapa: Etapa; nombre: string }> = {
  P: { etapa: 'presencia', nombre: 'Presencia' },
  A: { etapa: 'adquisicion', nombre: 'Adquisición' },
  F: { etapa: 'conversion', nombre: 'Conversión' },
};

export interface PasoCamino {
  id: string;
  n: number;
  etapa: LetraEtapa;
  titulo: string;
  /** Lo que hace Juan */
  vos: string[];
  /** Lo que hace el estudio */
  ellos: string[];
  /** Cuándo se da por hecho */
  listo: string;
  /** Tema del plan de Presencia al que corresponde */
  tema?: TemaId;
  /** Otros temas cuyos pedidos también van en este paso (ej. Contenido junto con Instagram) */
  temasExtra?: TemaId[];
  /** Hito del portal que ve el estudio (1 a 5, solo en P) */
  hito?: number;
  /** Servicio que tiene que estar contratado (si no, no va) */
  servicio?: Servicio;
}

export const PASOS_CAMINO: PasoCamino[] = [
  { id: 'alta', n: 1, etapa: 'P', titulo: 'Alta y bienvenida', hito: 1, tema: 'arranque', vos: ['Lo creás en el CRM', 'Le mandás el link de alta'], ellos: ['Completan el alta', 'Suben proyectos y logo'], listo: 'Carpetas creadas y proyectos subidos' },
  { id: 'onboarding', n: 2, etapa: 'P', titulo: 'Onboarding', hito: 1, tema: 'arranque', vos: ['Reunión de arranque', 'Mandás el "Hoy acordamos"'], ellos: ['Vienen y cuentan', 'Pasan accesos'], listo: '"Hoy acordamos" enviado' },
  { id: 'cliente_ideal', n: 3, etapa: 'P', titulo: 'Cliente ideal', hito: 2, tema: 'cliente_ideal', vos: ['Explicás el Excel y lo habilitás', 'Mientras, mirás la competencia'], ellos: ['Excel de cliente ideal', '3 a 5 competidores'], listo: 'Tocaron "Terminé"' },
  { id: 'kit', n: 4, etapa: 'P', titulo: 'Kit y devolución', hito: 2, tema: 'cliente_ideal', vos: ['/paf-kit', 'Reunión de devolución', 'Kit v02 a Resultados'], ellos: ['Deciden nicho y oferta'], listo: 'Kit aprobado' },
  { id: 'diagnostico', n: 5, etapa: 'P', titulo: 'Diagnóstico', hito: 2, tema: 'diagnostico', vos: ['/paf-diagnostico', 'Informe con el "antes"'], ellos: ['Pasan sus números'], listo: 'Informe entregado' },
  { id: 'mensaje', n: 6, etapa: 'P', titulo: 'Mensaje', hito: 3, tema: 'mensaje', vos: ['Hoja de mensaje'], ellos: ['La validan'], listo: 'Mensaje aprobado' },
  { id: 'instagram', n: 7, etapa: 'P', titulo: 'Contenido e Instagram', hito: 4, tema: 'instagram', temasExtra: ['contenido'], vos: ['Brief para la CM y plan del mes', 'Perfil, bio y destacadas'], ellos: ['Aprueban', 'Pasan material'], listo: 'Perfil nuevo y plan del mes' },
  { id: 'google', n: 8, etapa: 'P', titulo: 'Google', hito: 4, tema: 'google', servicio: 'google', vos: ['Perfil de Google Business'], ellos: ['Datos, fotos y reseñas'], listo: 'Perfil trabajado' },
  { id: 'web', n: 9, etapa: 'P', titulo: 'Web', hito: 4, tema: 'web', servicio: 'web', vos: ['Textos, publicación y prueba de contacto'], ellos: ['Validan textos'], listo: 'Web publicada y probada' },
  { id: 'cierre', n: 10, etapa: 'P', titulo: 'Cierre de Presencia', hito: 5, tema: 'cierre', vos: ['Informe de cierre'], ellos: ['Deciden seguir, pausar o terminar'], listo: 'Decisión tomada' },
  { id: 'a_preparar', n: 11, etapa: 'A', titulo: 'Preparar la pauta', vos: ['Campaña armada en pausa', 'Planilla de consultas'], ellos: ['Acceso a Meta', 'Cargan la tarjeta'], listo: 'Cumple los mínimos para invertir' },
  { id: 'a_prender', n: 12, etapa: 'A', titulo: 'Prender', vos: ['Prendés y mirás a diario'], ellos: ['Atienden las consultas'], listo: 'Campaña activa' },
  { id: 'a_reporte', n: 13, etapa: 'A', titulo: 'Primer reporte', vos: ['Reporte con números'], ellos: ['Lo leen'], listo: 'Reporte entregado' },
  { id: 'f_consultas', n: 14, etapa: 'F', titulo: 'Seguir consultas', vos: ['Protocolo de respuesta'], ellos: ['Registran cada consulta'], listo: 'La usan solos' },
  { id: 'f_informe', n: 15, etapa: 'F', titulo: 'Informe final', vos: ['Informe final'], ellos: ['Deciden continuidad'], listo: 'Cerrado' },
];

export const pasoPorId = (id: string) => PASOS_CAMINO.find((p) => p.id === id);

/** Lo que se guarda en el proyecto: solo lo que Juan tocó a mano */
export interface PafCamino {
  estados?: Record<string, EstadoPaso>;
  /** Tareas sueltas entre pasos (no cambian el camino) */
  extras?: Record<string, { id: string; texto: string; hecha?: boolean }[]>;
}

type ProyectoCamino = {
  pafCamino?: PafCamino;
  pafTemas?: Partial<Record<TemaId, TemaEstado>>;
  pafTareas?: PafTask[];
  pafAlcance?: Servicio[];
  pafEtapasContratadas?: Etapa[];
  pafEtapa?: Etapa;
  pafDrive?: object;
  pafResumenes?: unknown[];
};

const temaCompleto = (p: ProyectoCamino, tema?: TemaId) => {
  const plantilla = tema && PRESENCIA_TEMAS.find((t) => t.id === tema);
  return !!plantilla && faseDelTema(plantilla, p.pafTemas?.[tema!], p.pafTareas || []) === 'completo';
};

/** Lo que el sistema supone si Juan no tocó nada (lo que marca Juan siempre gana) */
function estadoSupuesto(p: ProyectoCamino, paso: PasoCamino): Exclude<EstadoPaso, 'ahora'> {
  if (paso.servicio && !(p.pafAlcance || []).includes(paso.servicio)) return 'no';
  if (paso.etapa !== 'P') {
    const e = LETRA_ETAPA[paso.etapa].etapa;
    return (p.pafEtapasContratadas || []).includes(e) || p.pafEtapa === e ? 'despues' : 'no';
  }
  if (p.pafTemas?.[paso.tema!]?.omitido) return 'no';
  if (paso.id === 'alta') return Object.values(p.pafDrive || {}).some(Boolean) || temaCompleto(p, 'arranque') ? 'hecho' : 'despues';
  if (paso.id === 'onboarding') return (p.pafResumenes || []).length > 0 || temaCompleto(p, 'arranque') ? 'hecho' : 'despues';
  // El Kit cierra el tema de cliente ideal; el paso del Excel se da por hecho cuando ya no hay tareas suyas abiertas
  if (paso.id === 'cliente_ideal') {
    // Lo que se habilitó desde la Biblioteca (recursoId) no mueve el camino: solo cuentan las tareas del tema
    const delTema = (p.pafTareas || []).filter((t) => t.tema === 'cliente_ideal' && !t.recursoId);
    const abiertas = delTema.some((t) => t.estado === 'habilitada');
    const enviadas = delTema.some((t) => t.estado === 'enviada' || t.estado === 'aprobada');
    return temaCompleto(p, 'cliente_ideal') || (enviadas && !abiertas) ? 'hecho' : 'despues';
  }
  return temaCompleto(p, paso.tema) ? 'hecho' : 'despues';
}

/** El estado de cada paso: lo marcado a mano, o lo supuesto. Siempre hay como mucho uno en "Ahora". */
export function estadosDelCamino(p: ProyectoCamino): Record<string, EstadoPaso> {
  const manual = p.pafCamino?.estados || {};
  const out: Record<string, EstadoPaso> = {};
  for (const paso of PASOS_CAMINO) out[paso.id] = manual[paso.id] || estadoSupuesto(p, paso);
  const ahoras = PASOS_CAMINO.filter((x) => out[x.id] === 'ahora');
  if (ahoras.length > 1) ahoras.slice(1).forEach((x) => { out[x.id] = 'despues'; });
  if (ahoras.length === 0) {
    const sig = PASOS_CAMINO.find((x) => out[x.id] === 'despues');
    if (sig) out[sig.id] = 'ahora';
  }
  return out;
}

export function pasoAhora(p: ProyectoCamino): PasoCamino | undefined {
  const e = estadosDelCamino(p);
  return PASOS_CAMINO.find((x) => e[x.id] === 'ahora');
}

/** Los que vienen después del actual (sin los que no van) */
export function pasosSiguientes(p: ProyectoCamino, cuantos = 3): PasoCamino[] {
  const e = estadosDelCamino(p);
  const ahora = PASOS_CAMINO.findIndex((x) => e[x.id] === 'ahora');
  return PASOS_CAMINO.slice(ahora + 1).filter((x) => e[x.id] === 'despues').slice(0, cuantos);
}

/** Cambia el estado de un paso. Si pasa a "Ahora", el que estaba en "Ahora" vuelve a "Después". */
export function ponerEstado(p: ProyectoCamino, id: string, estado: EstadoPaso): PafCamino {
  const actuales = estadosDelCamino(p);
  const estados = { ...(p.pafCamino?.estados || {}) };
  if (estado === 'ahora') for (const x of PASOS_CAMINO) if (actuales[x.id] === 'ahora' && x.id !== id) estados[x.id] = 'despues';
  estados[id] = estado;
  return { ...(p.pafCamino || {}), estados };
}

/** "Listo, pasar al siguiente": el actual queda hecho y el próximo que va pasa a "Ahora" */
export function avanzarCamino(p: ProyectoCamino): { camino: PafCamino; siguiente?: PasoCamino } {
  const actual = pasoAhora(p);
  if (!actual) return { camino: p.pafCamino || {} };
  const e = estadosDelCamino(p);
  const siguiente = PASOS_CAMINO.slice(PASOS_CAMINO.indexOf(actual) + 1).find((x) => e[x.id] === 'despues');
  const estados = { ...(p.pafCamino?.estados || {}), [actual.id]: 'hecho' as EstadoPaso };
  if (siguiente) estados[siguiente.id] = 'ahora';
  return { camino: { ...(p.pafCamino || {}), estados }, siguiente };
}

export function sumarExtra(c: PafCamino | undefined, pasoId: string, texto: string, id: string): PafCamino {
  const t = texto.trim();
  if (!t) return c || {};
  const extras = { ...(c?.extras || {}) };
  extras[pasoId] = [...(extras[pasoId] || []), { id, texto: t.slice(0, 120) }];
  return { ...(c || {}), extras };
}

export function cambiarExtra(c: PafCamino | undefined, pasoId: string, id: string, cambio: 'tildar' | 'borrar'): PafCamino {
  const extras = { ...(c?.extras || {}) };
  const lista = extras[pasoId] || [];
  extras[pasoId] = cambio === 'borrar' ? lista.filter((x) => x.id !== id) : lista.map((x) => (x.id === id ? { ...x, hecha: !x.hecha } : x));
  if (!extras[pasoId].length) delete extras[pasoId];
  return { ...(c || {}), extras };
}

/** Recursos de la Biblioteca que van con un paso: los de su hito (en P) o los de su etapa (A y F) */
export function recursosDelPaso(items: Recurso[], paso: PasoCamino): Recurso[] {
  return items
    .filter((r) => r.estado !== 'archivado')
    .filter((r) => (paso.etapa === 'P' ? r.etapa === 'P' && (!r.hito || r.hito === paso.hito) : r.etapa === paso.etapa))
    .sort((a, b) => Number(!!b.hito) - Number(!!a.hito) || Number(b.estado === 'probado') - Number(a.estado === 'probado'));
}

/** Qué clientes tienen habilitado un recurso (en su portal o como tarea) */
export function clientesConRecurso(
  projects: { clientName: string; archived?: boolean; pafBloques?: { recursoId?: string }[]; pafTareas?: { recursoId?: string; link?: string }[] }[],
  r: Pick<Recurso, 'id' | 'url'>
): string[] {
  return projects
    .filter((p) => !p.archived)
    .filter((p) => (p.pafBloques || []).some((b) => b.recursoId === r.id) || (p.pafTareas || []).some((t) => t.recursoId === r.id))
    .map((p) => p.clientName);
}

export type ModoHabilitar = 'ver' | 'completar';

/** Cómo lo tiene hoy un cliente: en su portal, como tarea, o nada */
export function modoDeRecurso(p: { pafBloques?: PafBloque[]; pafTareas?: PafTask[] }, recursoId: string): ModoHabilitar | null {
  if ((p.pafTareas || []).some((t) => t.recursoId === recursoId && t.estado !== 'borrador')) return 'completar';
  if ((p.pafBloques || []).some((b) => b.recursoId === recursoId && b.visible)) return 'ver';
  return null;
}

/**
 * "Te habilito esto": un recurso de la Biblioteca pasa al cliente.
 * Para ver → un bloque visible en su portal. Para completar → una tarea habilitada con "Terminé".
 * Si ya lo tenía del mismo modo, se lo saca (el botón funciona como interruptor).
 */
export function habilitarRecurso(
  p: { pafBloques?: PafBloque[]; pafTareas?: PafTask[] },
  r: Pick<Recurso, 'id' | 'titulo' | 'url' | 'textoPortal'>,
  modo: ModoHabilitar,
  opts: { id: string; ahora: string; tema?: TemaId; grupo?: string; fecha?: string }
): { pafBloques?: PafBloque[]; pafTareas?: PafTask[] } {
  const url = safeHttpsUrl(r.url);
  if (!url) throw new Error(`"${r.titulo}" no tiene un link https válido.`);
  const actual = modoDeRecurso(p, r.id);
  const bloques = p.pafBloques || [];
  const tareas = p.pafTareas || [];
  const sinBloque = bloques.filter((b) => b.recursoId !== r.id);
  const sinTarea = tareas.filter((t) => !(t.recursoId === r.id && t.estado === 'habilitada'));
  const out: { pafBloques?: PafBloque[]; pafTareas?: PafTask[] } = {};
  if (sinBloque.length !== bloques.length) out.pafBloques = sinBloque;
  if (sinTarea.length !== tareas.length) out.pafTareas = sinTarea;
  if (actual === modo) return out;
  if (modo === 'ver') {
    out.pafBloques = [...sinBloque, {
      id: opts.id, tipo: tipoDeLink(url), titulo: r.titulo, url, recursoId: r.id, visible: true, creadoEn: opts.ahora,
      ...(r.textoPortal?.trim() ? { texto: r.textoPortal.trim() } : {}), ...(opts.grupo ? { grupo: opts.grupo } : {}),
    }];
  } else {
    out.pafTareas = [...sinTarea, {
      id: opts.id, titulo: r.titulo, link: url, estado: 'habilitada', habilitadaEn: opts.ahora, recursoId: r.id,
      ...(r.textoPortal?.trim() ? { paraQue: r.textoPortal.trim().slice(0, 300) } : {}),
      ...(opts.tema ? { tema: opts.tema } : {}), ...(opts.fecha ? { fecha: opts.fecha } : {}),
    }];
  }
  return out;
}
