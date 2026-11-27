// Mandala del mes (Mi día → Objetivos). Vive en un solo documento: settings/mandala

export type EstadoCasilla = 'sin_empezar' | 'en_curso' | 'hecha' | 'a_definir';
export type Anillo = 'hoy' | 'semana' | 'mes';

export interface MandalaTarea {
  id: string;
  texto: string;
  hecha: boolean;
  anillo?: Anillo | null;
}

export interface MandalaCasilla {
  id: string;
  texto: string;
  /** Cómo sé que está cumplida */
  listoCuando: string;
  estado: EstadoCasilla;
  notas: string;
  tareas: MandalaTarea[];
}

export interface MandalaPilar {
  id: string;
  nombre: string;
  color: string;
  /** Siempre 8 casillas, en el orden de la grilla (arriba-izq → abajo-der, sin el centro) */
  casillas: MandalaCasilla[];
}

export interface Mandala {
  mes: string; // YYYY-MM
  objetivo: string;
  pilarDeHoy: { pilarId: string; fecha: string } | null;
  /** Siempre 8 pilares, en el orden de la grilla (arriba-izq → abajo-der, sin el centro) */
  pilares: MandalaPilar[];
  updatedAt?: string;
}
