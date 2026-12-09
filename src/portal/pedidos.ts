/**
 * "Lo que le pedís en este paso": una sola lista con todo lo que el estudio tiene que hacer o mirar,
 * venga del método (tareas del tema), de la Biblioteca o de un pedido suelto. Cada cosa tiene un
 * estado en palabras simples y un solo botón para moverla (diseño del 05/12/2026).
 */
import type { PafDelivery, PafDriveLinks, PafTask } from './model';
import { PRESENCIA_TEMAS, kitDelTema, type TemaId, type TemaPlantilla } from './presencia';
import { PASOS_CAMINO, habilitarRecurso, type PasoCamino } from './camino';
import { esInterno, type Recurso } from '../biblioteca/model';
import { tipoDeRecurso } from '../biblioteca/tipos';
import { linkDeTarea } from './altaLinks';
import type { PafBloque } from './bloques';

export type EstadoPedido = 'sin_mandar' | 'la_tiene' | 'termino' | 'lista' | 'lo_ve';
export const ESTADO_PEDIDO_LABEL: Record<EstadoPedido, string> = {
  sin_mandar: 'Sin mandar',
  la_tiene: 'La tiene',
  termino: 'Dice que terminó',
  lista: 'Lista',
  lo_ve: 'En su portal',
};

/** Los mismos nombres para las tareas en todo el panel */
export const estadoDeTarea = (t?: Pick<PafTask, 'estado'>): EstadoPedido =>
  !t || t.estado === 'borrador' ? 'sin_mandar' : t.estado === 'habilitada' ? 'la_tiene' : t.estado === 'enviada' ? 'termino' : 'lista';

type PlantillaTarea = TemaPlantilla['tareas'][number];

export interface Pedido {
  key: string;
  titulo: string;
  paraQue?: string;
  estado: EstadoPedido;
  atrasada?: boolean;
  /** De dónde sale */
  origen: 'metodo' | 'biblioteca' | 'suelto';
  tarea?: PafTask;
  plantilla?: PlantillaTarea;
  recurso?: Recurso;
  /** Recurso: si se manda como tarea (con "Terminé") o solo para mirar */
  modo?: 'completar' | 'ver';
}

type ProyectoPedidos = {
  pafTareas?: PafTask[];
  pafBloques?: PafBloque[];
  pafTemas?: Partial<Record<TemaId, { empezado?: string }>>;
  pafDrive?: PafDriveLinks;
  pafEntregas?: PafDelivery[];
};

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();

/** Los temas del método de este paso; cada uno se muestra solo en el primer paso que lo usa (el Kit no repite el Excel) */
const temasDelPaso = (paso: PasoCamino): TemaPlantilla[] => {
  const usa = (p: PasoCamino, id: TemaId) => p.tema === id || !!p.temasExtra?.includes(id);
  return [...(paso.temasExtra || []), ...(paso.tema ? [paso.tema] : [])]
    .filter((id) => PASOS_CAMINO.find((p) => usa(p, id))?.id === paso.id)
    .map((id) => PRESENCIA_TEMAS.find((t) => t.id === id))
    .filter((t): t is TemaPlantilla => !!t);
};

export function pedidosDelPaso(
  p: ProyectoPedidos,
  paso: PasoCamino,
  biblio: Recurso[],
  today: string,
  /** En el paso de ahora también van los pedidos sueltos que siguen abiertos */
  conSueltos = false
): Pedido[] {
  const tareas = p.pafTareas || [];
  const usadas = new Set<string>();
  const out: Pedido[] = [];
  const conEstado = (t?: PafTask) => {
    const estado = estadoDeTarea(t);
    return { estado, ...(estado === 'la_tiene' && t?.fecha && t.fecha < today ? { atrasada: true } : {}) };
  };

  // 1. Lo del método (Contenido e Instagram trae los dos temas)
  for (const tema of temasDelPaso(paso)) {
    const empezado = !!p.pafTemas?.[tema.id]?.empezado;
    for (const pl of tema.tareas) {
      const t = tareas.find((x) => !usadas.has(x.id) && x.tema === tema.id && !x.recursoId && norm(x.titulo) === norm(pl.titulo));
      // Si el tema ya empezó y no está, Juan la borró o la cambió: no se vuelve a ofrecer
      if (!t && empezado) continue;
      if (t) usadas.add(t.id);
      out.push({ key: t ? `t:${t.id}` : `pl:${tema.id}:${pl.titulo}`, titulo: t?.titulo || pl.titulo, paraQue: t?.paraQue || pl.paraQue, origen: 'metodo', tarea: t, plantilla: pl, ...conEstado(t) });
    }
    // Las del tema que Juan cambió o sumó
    for (const t of tareas) {
      if (usadas.has(t.id) || t.tema !== tema.id || t.recursoId) continue;
      usadas.add(t.id);
      out.push({ key: `t:${t.id}`, titulo: t.titulo, paraQue: t.paraQue, origen: 'metodo', tarea: t, ...conEstado(t) });
    }
  }

  // 2. Lo de la Biblioteca para este paso (sin lo interno ni lo que repite una tarea del método)
  const delMetodo = out.map((x) => norm(x.titulo));
  const recursos = biblio
    .filter((r) => r.estado !== 'archivado' && !esInterno(r))
    // En P, lo de cada hito va en el primer paso de ese hito (no se repite en los siguientes)
    .filter((r) => (paso.etapa === 'P' ? r.etapa === 'P' && r.hito === paso.hito && PASOS_CAMINO.find((x) => x.hito === r.hito)?.id === paso.id : r.etapa === paso.etapa))
    .filter((r) => !delMetodo.some((m) => m.includes(norm(r.titulo))));
  for (const r of recursos) {
    const modo = tipoDeRecurso(r) === 'Excel' ? 'completar' : 'ver';
    const t = [...tareas].reverse().find((x) => x.recursoId === r.id);
    if (t) usadas.add(t.id);
    const visto = (p.pafBloques || []).some((b) => b.recursoId === r.id && b.visible);
    const estado = t ? conEstado(t) : { estado: (visto ? 'lo_ve' : 'sin_mandar') as EstadoPedido };
    out.push({ key: `r:${r.id}`, titulo: r.titulo, paraQue: r.textoPortal || r.descripcion, origen: 'biblioteca', recurso: r, modo: t ? 'completar' : visto ? 'ver' : modo, tarea: t, ...estado });
  }

  // 3. Lo suelto que sigue abierto (pedidos a mano, o de otros pasos)
  if (conSueltos) {
    for (const t of tareas) {
      if (usadas.has(t.id) || t.estado === 'aprobada') continue;
      if (t.tema && t.tema !== paso.tema && t.estado === 'borrador') continue; // ocultas de otros temas: no son de ahora
      out.push({ key: `t:${t.id}`, titulo: t.titulo, paraQue: t.paraQue, origen: 'suelto', tarea: t, ...conEstado(t) });
    }
  }
  const orden: Record<EstadoPedido, number> = { termino: 0, sin_mandar: 1, la_tiene: 2, lo_ve: 3, lista: 4 };
  return out.sort((a, b) => orden[a.estado] - orden[b.estado]);
}

/**
 * "Mandárselo": la deja visible en su portal. Si el tema todavía no empezó, se cargan sus
 * tareas (ocultas) y sus entregas, igual que con "Empezar tema".
 */
export function mandarPedido(
  p: ProyectoPedidos,
  pedido: Pedido,
  paso: PasoCamino,
  opts: { ahora: string; hoy: string; newId: () => string }
): { pafTareas?: PafTask[]; pafBloques?: PafBloque[]; pafEntregas?: PafDelivery[]; pafTemas?: ProyectoPedidos['pafTemas'] } {
  const habilitar = (t: PafTask): PafTask => { const { motivo: _m, ...rest } = t; return { ...rest, estado: 'habilitada', habilitadaEn: opts.ahora }; };
  let tareas = p.pafTareas || [];
  if (pedido.tarea && pedido.tarea.estado === 'borrador') {
    return { pafTareas: tareas.map((t) => (t.id === pedido.tarea!.id ? habilitar(t) : t)) };
  }
  if (pedido.recurso) {
    return habilitarRecurso(p, pedido.recurso, pedido.modo || 'completar', { id: opts.newId(), ahora: opts.ahora, tema: paso.tema, grupo: 'Para esta etapa' });
  }
  if (pedido.plantilla) {
    const tema = PRESENCIA_TEMAS.find((t) => t.id === paso.tema)!;
    const out: ReturnType<typeof mandarPedido> = {};
    let elegida: PafTask | undefined;
    if (!p.pafTemas?.[tema.id]?.empezado) {
      const kit = kitDelTema(tema, { tareas, entregas: p.pafEntregas || [] }, opts.newId);
      if (kit.entregas.length) out.pafEntregas = [...(p.pafEntregas || []), ...(kit.entregas as PafDelivery[])];
      const nuevas = kit.tareas.map((x) => { const link = linkDeTarea(x.titulo, p.pafDrive); return (link ? { ...x, link } : x) as PafTask; });
      tareas = [...tareas, ...nuevas];
      elegida = nuevas.find((x) => norm(x.titulo) === norm(pedido.plantilla!.titulo));
      out.pafTemas = { ...p.pafTemas, [tema.id]: { ...p.pafTemas?.[tema.id], empezado: opts.hoy } };
    }
    if (!elegida) {
      const link = linkDeTarea(pedido.plantilla.titulo, p.pafDrive);
      elegida = { ...pedido.plantilla, id: opts.newId(), tema: tema.id, estado: 'borrador', ...(link ? { link } : {}) } as PafTask;
      tareas = [...tareas, elegida];
    }
    out.pafTareas = tareas.map((t) => (t.id === elegida!.id ? habilitar(t) : t));
    return out;
  }
  return {};
}

/** "Sacárselo": vuelve a quedar oculta (o se quita del portal si era para mirar) */
export function sacarPedido(p: ProyectoPedidos, pedido: Pedido, opts: { ahora: string; newId: () => string }): { pafTareas?: PafTask[]; pafBloques?: PafBloque[] } {
  if (pedido.recurso && (pedido.estado === 'lo_ve' || pedido.tarea?.recursoId)) {
    return habilitarRecurso(p, pedido.recurso, pedido.estado === 'lo_ve' ? 'ver' : 'completar', { id: opts.newId(), ahora: opts.ahora });
  }
  if (pedido.tarea) return { pafTareas: (p.pafTareas || []).map((t) => (t.id === pedido.tarea!.id ? { ...t, estado: 'borrador' as const } : t)) };
  return {};
}

/** El WhatsApp para avisarle (lo manda Juan) */
export function avisoPedido(nombre: string, pedidos: { titulo: string }[], portal: string): string {
  const lista = pedidos.length === 1 ? pedidos[0].titulo : pedidos.map((x) => `• ${x.titulo}`).join('\n');
  return [
    `¡Hola ${nombre}! Te dejé en tu portal ${pedidos.length === 1 ? 'algo para hacer' : 'unas cosas para hacer'}:`,
    lista,
    `Lo encontrás acá: ${portal}`,
    'Cuando lo termines, tocá "Terminé" ahí mismo y me llega el aviso. Si algo no se entiende, escribime.',
  ].join('\n');
}
