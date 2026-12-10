import type { Project, Prospect } from '../types';
import { normalizeClientName } from '../utils/clients';
import { prospectToProject } from './convert';

/**
 * "ES CLIENTE": UN SOLO CAMINO
 * Desde cualquier botón (Hoy, Tablero, ficha, menú "Mover a › Cliente", buscador,
 * Prospectos u Oportunidades) se crea la ficha del cliente y se marca la etapa.
 * Nunca se crea dos veces: se busca primero por el vínculo (prospectId / convertedProjectId)
 * y, para los de antes, por el nombre del estudio.
 */

export type NewProject = Omit<Project, 'id' | 'createdAt' | 'updatedAt'>;

/** La ficha de cliente que ya tiene este prospecto, si hay una. */
export function fichaDeProspecto(p: Prospect, projects: Project[]): Project | undefined {
  const linked = projects.find((x) => (p.convertedProjectId && x.id === p.convertedProjectId) || x.prospectId === p.id);
  if (linked) return linked;
  const name = normalizeClientName(p.studio || p.name);
  if (!name) return undefined;
  return projects.find((x) => !x.archived && normalizeClientName(x.clientName) === name);
}

export interface PlanGanar {
  /** Datos de la ficha nueva, o null si no hay que crearla */
  crear: NewProject | null;
  /** La ficha que ya existía (para vincularla) */
  existente?: Project;
  /** Hay que pasar la etapa a "cliente" (y registrar el cierre) */
  marcarEtapa: boolean;
}

/**
 * Qué hay que hacer para que el prospecto quede como cliente.
 * Si ya estaba en etapa "cliente" sin ficha (lo de antes), no se crea sola salvo que se pida (`forzar`).
 */
export function planGanar(p: Prospect, projects: Project[], today: string, opts: { forzar?: boolean } = {}): PlanGanar {
  const existente = fichaDeProspecto(p, projects);
  const marcarEtapa = p.stage !== 'cliente';
  if (existente) return { crear: null, existente, marcarEtapa };
  // Tiene vínculo a una ficha que no está en la lista (borrada o sin cargar): no se duplica
  if (p.convertedProjectId) return { crear: null, marcarEtapa };
  if (!marcarEtapa && !opts.forzar) return { crear: null, marcarEtapa };
  return { crear: { ...prospectToProject(p, today), prospectId: p.id } as NewProject, marcarEtapa };
}

export interface GanarDeps {
  projects: Project[];
  today: string;
  /** Crea la ficha (App.handleAddProject); devuelve el id si lo sabe */
  addProject?: (project: NewProject) => unknown;
  /** Registra el cierre en la prospección (acción 'won': etapa cliente + evento) */
  registrar: (p: Prospect) => Promise<unknown>;
  /** Guarda en el prospecto el id de su ficha */
  vincular: (prospectId: string, projectId: string) => Promise<unknown>;
  forzar?: boolean;
}

export interface ResultadoGanar {
  /** Se creó la ficha ahora */
  creada: boolean;
  /** Ya había una ficha (no se duplicó) */
  yaTenia: boolean;
  projectId?: string;
  /** Otro toque ya lo estaba guardando */
  ocupado?: boolean;
}

// Contra el doble toque: mientras se guarda, y lo recién creado hasta que llegue de Firestore
const enCurso = new Set<string>();
const creadas = new Map<string, string>();

/** Solo para tests */
export function _resetGanar() {
  enCurso.clear();
  creadas.clear();
}

export async function ganarCliente(p: Prospect, deps: GanarDeps): Promise<ResultadoGanar> {
  if (enCurso.has(p.id)) return { creada: false, yaTenia: false, ocupado: true };
  enCurso.add(p.id);
  try {
    const reciente = creadas.has(p.id);
    const plan: PlanGanar = reciente ? { crear: null, marcarEtapa: p.stage !== 'cliente' } : planGanar(p, deps.projects, deps.today, { forzar: deps.forzar });
    let projectId: string | undefined = (reciente && creadas.get(p.id)) || plan.existente?.id;
    let creada = false;
    if (plan.crear && deps.addProject) {
      const id = await deps.addProject(plan.crear);
      creada = true;
      if (typeof id === 'string' && id) {
        projectId = id;
        creadas.set(p.id, id);
      } else {
        creadas.set(p.id, '');
      }
    }
    if (plan.marcarEtapa) await deps.registrar(p);
    if (projectId && p.convertedProjectId !== projectId) await deps.vincular(p.id, projectId);
    return { creada, yaTenia: !creada && (!!plan.existente || reciente || !!p.convertedProjectId), projectId };
  } finally {
    enCurso.delete(p.id);
  }
}
