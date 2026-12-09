import { aplicarNovedad, leerNovedad, type ProyectoNovedad } from './novedad';
import { sumarDias, PLAZO_TAREA } from './fechas';
import type { PafDelivery, PafTask } from './model';

/**
 * La mesa de trabajo de la ficha (dic 2026): Entregarle, Pedirle algo o Contarle, en un gesto.
 * Arma los cambios del cliente y el WhatsApp listo para mandar. Funciones puras.
 */
export type ModoMesa = 'entregar' | 'pedir' | 'contar';

export type OpcionesMesa = {
  /** Entregar: pedirle que lo apruebe (queda "para revisar" con fecha) */
  aprobar?: boolean;
  /** Pedir o aprobar: hasta cuándo (YYYY-MM-DD). Vacío = 7 días */
  fecha?: string;
  /** Entregar algo que ya estaba en "Nos toca" (en vez de crear una entrega nueva) */
  entregaId?: string;
  /** Contar: queda fijado arriba */
  fijar?: boolean;
  hoy: string;
  ahora?: string;
  newId: () => string;
  /** Link del portal, para el WhatsApp */
  portal: string;
};

const ddmm = (f: string) => f.slice(5, 10).split('-').reverse().join('/');

/** Nombre corto para el saludo: el contacto, si no el estudio */
export const nombreContacto = (p: { ownerName?: string; clientName?: string }) => {
  const n = (p.ownerName || p.clientName || '').trim().split(' ')[0];
  return n.charAt(0).toUpperCase() + n.slice(1);
};

/** El WhatsApp que acompaña lo que hiciste en la mesa (se ve mientras escribís) */
export function whatsappMesa(modo: ModoMesa, raw: string, d: { nombre: string; portal: string; aprobar?: boolean; fecha?: string; hoy: string }): string {
  const { texto, link } = leerNovedad(raw);
  const titulo = texto.split('\n')[0].slice(0, 140);
  if (!titulo) return '';
  const hasta = d.fecha || sumarDias(d.hoy, PLAZO_TAREA);
  if (modo === 'entregar') {
    return [
      `¡Hola ${d.nombre}! Te dejé en tu portal: ${titulo}.`,
      link ? `También lo abrís directo acá: ${link}` : '',
      // El portal no tiene botón de aprobar: la respuesta vuelve por WhatsApp
      d.aprobar ? `Miralo con calma y contestame por acá si va así o qué cambiarías, hasta el ${ddmm(hasta)}.` : 'Cualquier cosa que quieras cambiar, decime por acá.',
      `Tu portal: ${d.portal}`,
    ].filter(Boolean).join('\n');
  }
  if (modo === 'pedir') {
    return [
      `¡Hola ${d.nombre}! Te sumé algo en tu portal: ${titulo}.`,
      `Con tiempo hasta el ${ddmm(hasta)}. Cuando lo tengas, tocá "Terminé" ahí mismo y me llega el aviso.`,
      `Tu portal: ${d.portal}`,
    ].join('\n');
  }
  return [`¡Hola ${d.nombre}! Te dejé una novedad en tu portal:`, texto.slice(0, 400), `Lo ves acá: ${d.portal}`].join('\n');
}

/** Aplica lo de la mesa al cliente. Devuelve los cambios y el WhatsApp, o un error en palabras. */
export function aplicarMesa<P extends ProyectoNovedad & { ownerName?: string; clientName?: string }>(project: P, modo: ModoMesa, raw: string, o: OpcionesMesa): { updates: Partial<P>; whatsapp: string } | { error: string } {
  const ahora = o.ahora || new Date().toISOString();
  const nombre = nombreContacto(project);
  const whatsapp = whatsappMesa(modo, raw, { nombre, portal: o.portal, aprobar: o.aprobar, fecha: o.fecha, hoy: o.hoy });
  const hasta = o.fecha || sumarDias(o.hoy, PLAZO_TAREA);

  // Entregar algo que ya estaba en "Nos toca": se completa esa misma entrega
  if (modo === 'entregar' && o.entregaId) {
    const antes = (project.pafEntregas || []).find((d) => d.id === o.entregaId);
    if (!antes) return { error: 'No encontré esa entrega.' };
    const { link } = leerNovedad(raw);
    const entrega: PafDelivery = { ...antes, publicada: true, fecha: o.hoy, ...(link ? { enlace: link } : {}), estado: o.aprobar ? 'en_revision' : 'entregada', ...(o.aprobar ? { hasta } : {}) };
    // Si pegó solo el link, el mensaje lleva el nombre de la entrega
    const conTitulo = leerNovedad(raw).texto ? raw : `${antes.titulo} ${raw}`;
    const w = whatsappMesa('entregar', conTitulo, { nombre, portal: o.portal, aprobar: o.aprobar, fecha: o.fecha, hoy: o.hoy });
    return { updates: { pafEntregas: (project.pafEntregas || []).map((d) => (d.id === antes.id ? entrega : d)) } as Partial<P>, whatsapp: w };
  }

  const tipo = modo === 'entregar' ? 'entrega' : modo === 'pedir' ? 'pedido' : 'novedad';
  const r = aplicarNovedad(project, raw, { tipo, fijar: modo === 'contar' && !!o.fijar, now: ahora, newId: o.newId });
  if ('error' in r) return r;
  const updates = r.updates as Partial<P> & { pafEntregas?: PafDelivery[]; pafTareas?: PafTask[] };
  if (modo === 'entregar' && updates.pafEntregas) {
    const ultima = updates.pafEntregas[updates.pafEntregas.length - 1];
    updates.pafEntregas = [...updates.pafEntregas.slice(0, -1), { ...ultima, estado: o.aprobar ? 'en_revision' : 'entregada', ...(o.aprobar ? { hasta } : {}) }];
  }
  if (modo === 'pedir' && updates.pafTareas) {
    const ultima = updates.pafTareas[updates.pafTareas.length - 1];
    updates.pafTareas = [...updates.pafTareas.slice(0, -1), { ...ultima, fecha: hasta }];
  }
  return { updates, whatsapp };
}

/**
 * Si Juan escribe sin elegir pestaña, la mesa se da cuenta sola (como la caja "Contale algo" de antes):
 * un pedido ("necesito…", "pasame…") va a Pedirle; un link, a Entregarle; si no hay pista, queda donde está.
 */
export function adivinarModo(raw: string, actual: ModoMesa): ModoMesa {
  if (!raw.trim()) return actual;
  const { link, tipo } = leerNovedad(raw);
  if (tipo === 'pedido') return 'pedir';
  if (link) return 'entregar';
  return actual;
}
