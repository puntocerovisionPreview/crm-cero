/**
 * El cronómetro de Horas, guardado en este navegador por cliente (dic 2026).
 * Antes vivía solo en memoria: si cambiabas de pestaña o salías de la ficha, se perdía sin aviso.
 * Ahora se guarda la hora de inicio: al volver, sigue contando desde donde estaba.
 */
export type Cronometro = { inicio: number; desc?: string };
type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const claveCronometro = (projectId: string) => `cronometro_${projectId}`;
export const EVENTO_CRONOMETRO = 'cero-cronometro';
/** Menos que esto no se guarda (y se avisa) */
export const MINIMO_SEGUNDOS = 30;

const almacen = (): Almacen | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
const avisar = () => { try { window.dispatchEvent(new Event(EVENTO_CRONOMETRO)); } catch { /* sin ventana */ } };

export function leerCronometro(projectId: string, s: Almacen | null = almacen()): Cronometro | null {
  try {
    const raw = s?.getItem(claveCronometro(projectId));
    if (!raw) return null;
    const c = JSON.parse(raw) as Cronometro;
    return typeof c?.inicio === 'number' && Number.isFinite(c.inicio) ? c : null;
  } catch { return null; }
}

export function guardarCronometro(projectId: string, c: Cronometro, s: Almacen | null = almacen()): void {
  try { s?.setItem(claveCronometro(projectId), JSON.stringify(c)); } catch { /* sin almacenamiento */ }
  avisar();
}

export function borrarCronometro(projectId: string, s: Almacen | null = almacen()): void {
  try { s?.removeItem(claveCronometro(projectId)); } catch { /* sin almacenamiento */ }
  avisar();
}

export function segundosDesde(inicio: number, ahora = Date.now()): number {
  return Math.max(0, Math.floor((ahora - inicio) / 1000));
}

export function formatoCronometro(seg: number): string {
  const h = Math.floor(seg / 3600);
  const m = Math.floor((seg % 3600) / 60);
  const s = seg % 60;
  const dos = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${dos(m)}:${dos(s)}` : `${dos(m)}:${dos(s)}`;
}
