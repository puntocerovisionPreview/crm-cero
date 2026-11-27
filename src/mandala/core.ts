import { Anillo, EstadoCasilla, Mandala, MandalaCasilla, MandalaPilar, MandalaTarea } from './types';
import { MANDALA_SEED } from './seed';

// Lógica pura del Mandala: todo devuelve un Mandala nuevo (sin mutar), para guardar tal cual.

export const LIMITE_ANILLO: Record<Anillo, number | null> = { hoy: 3, semana: 6, mes: null };

export const ESTADOS: { id: EstadoCasilla; label: string }[] = [
  { id: 'sin_empezar', label: 'Sin empezar' },
  { id: 'en_curso', label: 'En curso' },
  { id: 'hecha', label: 'Hecha' },
  { id: 'a_definir', label: 'A definir' },
];

/** Posición de cada pilar en la grilla de bloques 3x3 (fila, columna); el centro (1,1) es el objetivo */
export const POSICIONES: [number, number][] = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]];

export function cloneSeed(): Mandala {
  return JSON.parse(JSON.stringify(MANDALA_SEED));
}

/** Completa lo que falte (documento viejo o a medias) para que la pantalla nunca se rompa */
export function normalizeMandala(data: Partial<Mandala> | null | undefined): Mandala {
  const seed = cloneSeed();
  if (!data || !Array.isArray(data.pilares) || data.pilares.length === 0) return seed;
  const pilares = seed.pilares.map((sp, i) => {
    const p = (data.pilares as MandalaPilar[])[i] || sp;
    const casillas = sp.casillas.map((sc, j) => {
      const c = (p.casillas || [])[j] || sc;
      return {
        id: c.id || sc.id,
        texto: c.texto ?? sc.texto,
        listoCuando: c.listoCuando ?? '',
        estado: c.estado || 'sin_empezar',
        notas: c.notas ?? '',
        tareas: Array.isArray(c.tareas) ? c.tareas.map((t) => ({ id: t.id, texto: t.texto || '', hecha: !!t.hecha, anillo: t.anillo || null })) : [],
      };
    });
    return { id: p.id || sp.id, nombre: p.nombre ?? sp.nombre, color: p.color || sp.color, casillas };
  });
  return { mes: data.mes || seed.mes, objetivo: data.objetivo ?? seed.objetivo, pilarDeHoy: data.pilarDeHoy || null, pilares, updatedAt: data.updatedAt };
}

export interface Avance { hechas: number; total: number; pct: number }

const avance = (tareas: MandalaTarea[]): Avance => {
  const total = tareas.length;
  const hechas = tareas.filter((t) => t.hecha).length;
  return { hechas, total, pct: total ? Math.round((hechas / total) * 100) : 0 };
};

export const avanceCasilla = (c: MandalaCasilla): Avance => avance(c.tareas);
export const avancePilar = (p: MandalaPilar): Avance => avance(p.casillas.flatMap((c) => c.tareas));
export const casillasHechas = (p: MandalaPilar) => p.casillas.filter((c) => c.estado === 'hecha').length;

let counter = 0;
export const newId = (prefix = 't') => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

function mapCasilla(m: Mandala, pilarId: string, casillaId: string, fn: (c: MandalaCasilla) => MandalaCasilla): Mandala {
  return {
    ...m,
    pilares: m.pilares.map((p) => (p.id !== pilarId ? p : { ...p, casillas: p.casillas.map((c) => (c.id === casillaId ? fn(c) : c)) })),
  };
}

export const setObjetivo = (m: Mandala, objetivo: string): Mandala => ({ ...m, objetivo });

export const setPilarNombre = (m: Mandala, pilarId: string, nombre: string): Mandala => ({
  ...m,
  pilares: m.pilares.map((p) => (p.id === pilarId ? { ...p, nombre } : p)),
});

export const updateCasilla = (m: Mandala, pilarId: string, casillaId: string, patch: Partial<Pick<MandalaCasilla, 'texto' | 'listoCuando' | 'estado' | 'notas'>>) =>
  mapCasilla(m, pilarId, casillaId, (c) => ({ ...c, ...patch }));

export function addTarea(m: Mandala, pilarId: string, casillaId: string, texto: string, anillo: Anillo | null = null): Mandala {
  const t = texto.trim();
  if (!t) return m;
  return mapCasilla(m, pilarId, casillaId, (c) => ({
    ...c,
    estado: c.estado === 'sin_empezar' || c.estado === 'a_definir' ? 'en_curso' : c.estado,
    tareas: [...c.tareas, { id: newId(), texto: t, hecha: false, anillo }],
  }));
}

export const updateTarea = (m: Mandala, pilarId: string, casillaId: string, tareaId: string, patch: Partial<Omit<MandalaTarea, 'id'>>) =>
  mapCasilla(m, pilarId, casillaId, (c) => ({ ...c, tareas: c.tareas.map((t) => (t.id === tareaId ? { ...t, ...patch } : t)) }));

export const toggleTarea = (m: Mandala, pilarId: string, casillaId: string, tareaId: string) =>
  mapCasilla(m, pilarId, casillaId, (c) => ({ ...c, tareas: c.tareas.map((t) => (t.id === tareaId ? { ...t, hecha: !t.hecha } : t)) }));

export const removeTarea = (m: Mandala, pilarId: string, casillaId: string, tareaId: string) =>
  mapCasilla(m, pilarId, casillaId, (c) => ({ ...c, tareas: c.tareas.filter((t) => t.id !== tareaId) }));

export const setPilarDeHoy = (m: Mandala, pilarId: string | null, fecha: string): Mandala => ({
  ...m,
  pilarDeHoy: pilarId ? { pilarId, fecha } : null,
});

/** El pilar elegido vale solo para el día en que se eligió */
export const pilarDeHoyId = (m: Mandala, hoy: string): string | null => (m.pilarDeHoy && m.pilarDeHoy.fecha === hoy ? m.pilarDeHoy.pilarId : null);

export interface TareaDiana { pilar: MandalaPilar; casilla: MandalaCasilla; tarea: MandalaTarea }

/** La Diana se arma sola con las tareas marcadas con un anillo */
export function diana(m: Mandala): Record<Anillo, TareaDiana[]> {
  const out: Record<Anillo, TareaDiana[]> = { hoy: [], semana: [], mes: [] };
  m.pilares.forEach((pilar) => pilar.casillas.forEach((casilla) => casilla.tareas.forEach((tarea) => {
    if (tarea.anillo) out[tarea.anillo].push({ pilar, casilla, tarea });
  })));
  return out;
}

/** Cuántas tareas pendientes hay en un anillo y si se pasó del máximo (3 hoy, 6 semana) */
export function excesoAnillo(m: Mandala, anillo: Anillo): number {
  const limite = LIMITE_ANILLO[anillo];
  if (limite == null) return 0;
  const pendientes = diana(m)[anillo].filter((x) => !x.tarea.hecha).length;
  return Math.max(0, pendientes - limite);
}

// ---------- ¿Qué hago ahora? ----------

const RANGO_ANILLO = (a?: Anillo | null) => (a === 'hoy' ? 0 : a === 'semana' ? 1 : a === 'mes' ? 2 : 3);

export interface Siguiente {
  pilar: MandalaPilar;
  casilla: MandalaCasilla;
  /** Sin tarea: la casilla todavía no tiene tareas y hay que definirlas */
  tarea: MandalaTarea | null;
}

/**
 * Una sola cosa para hacer: primero el pilar de hoy; si no hay, el pilar que va más atrasado.
 * Dentro del pilar, las tareas pendientes de Hoy, después Semana, Mes y sin anillo.
 * Si el pilar no tiene tareas pendientes, propone definir tareas en una casilla vacía.
 * `saltear` son ids de tareas o casillas ya descartadas con "Otra".
 */
export function siguienteTarea(m: Mandala, hoy: string, saltear: string[] = []): Siguiente | null {
  const skip = new Set(saltear);
  const hoyId = pilarDeHoyId(m, hoy);
  const orden = m.pilares
    .map((p, i) => ({ p, i, pct: avancePilar(p).pct }))
    .sort((a, b) => (a.p.id === hoyId ? -1 : b.p.id === hoyId ? 1 : a.pct - b.pct || a.i - b.i))
    .map((x) => x.p);
  for (const pilar of orden) {
    const pendientes = pilar.casillas
      .flatMap((casilla) => casilla.tareas.filter((t) => !t.hecha && !skip.has(t.id)).map((tarea) => ({ casilla, tarea })))
      .sort((a, b) => RANGO_ANILLO(a.tarea.anillo) - RANGO_ANILLO(b.tarea.anillo));
    if (pendientes.length) return { pilar, casilla: pendientes[0].casilla, tarea: pendientes[0].tarea };
    const vacia = pilar.casillas.find((c) => c.estado !== 'hecha' && c.tareas.length === 0 && !skip.has(c.id));
    if (vacia) return { pilar, casilla: vacia, tarea: null };
  }
  return null;
}

/** Tareas pendientes de un pilar, en el orden de "¿qué hago ahora?" */
export function pendientesDelPilar(p: MandalaPilar): { casilla: MandalaCasilla; tarea: MandalaTarea }[] {
  return p.casillas
    .flatMap((casilla) => casilla.tareas.filter((t) => !t.hecha).map((tarea) => ({ casilla, tarea })))
    .sort((a, b) => RANGO_ANILLO(a.tarea.anillo) - RANGO_ANILLO(b.tarea.anillo));
}

// ---------- Tareas sugeridas ----------

const norm = (s: string) => s.trim().toLowerCase();

/** Las sugeridas de una casilla que todavía no están cargadas como tarea */
export function sugerenciasPendientes(c: MandalaCasilla, sugerencias: Record<string, string[]>): string[] {
  const ya = new Set(c.tareas.map((t) => norm(t.texto)));
  return (sugerencias[c.id] || []).filter((s) => !ya.has(norm(s)));
}

// ---------- Cierre de mes ----------

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function mesSiguiente(mes: string): string {
  const [y, mm] = mes.split('-').map(Number);
  return mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`;
}

export function nombreMes(mes: string): string {
  const [y, mm] = mes.split('-').map(Number);
  const n = MESES[(mm || 1) - 1] || mes;
  return `${n.charAt(0).toUpperCase()}${n.slice(1)} ${y}`;
}

/**
 * Pasa al mes siguiente: quedan los pilares, las casillas (con su estado y "listo cuando")
 * y solo las tareas pendientes, sin anillo (la Diana se arma de nuevo). El mes cerrado se guarda aparte.
 */
export function cerrarMes(m: Mandala): Mandala {
  return {
    mes: mesSiguiente(m.mes),
    objetivo: m.objetivo,
    pilarDeHoy: null,
    pilares: m.pilares.map((p) => ({
      ...p,
      casillas: p.casillas.map((c) => ({ ...c, tareas: c.tareas.filter((t) => !t.hecha).map((t) => ({ ...t, anillo: null })) })),
    })),
  };
}
