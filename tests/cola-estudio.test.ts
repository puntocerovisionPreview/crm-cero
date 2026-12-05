import { describe, expect, it } from 'vitest';
import { armarPasos, colaDelEstudio } from '../src/portal/pasos';
import type { PafPortalTask } from '../src/portal/model';

const hoy = '2026-12-05';
const tareas: PafPortalTask[] = [
  { id: 'acc', titulo: 'Darnos acceso a tus cuentas', estado: 'habilitada', paso: 'arranque', habilitadaEn: '2026-11-20T10:00:00Z' },
  { id: 'xl', titulo: 'Completar el Excel de cliente ideal', estado: 'habilitada', paso: 'cliente_ideal', habilitadaEn: '2026-12-01T10:00:00Z' },
  { id: 'comp', titulo: 'Excel de competidores', estado: 'habilitada', paso: 'cliente_ideal', habilitadaEn: '2026-12-02T10:00:00Z', fecha: '2026-12-09' },
  { id: 'fotos', titulo: 'Subir proyectos', estado: 'enviada', paso: 'arranque' },
  { id: 'lauri', titulo: 'Lo hace la CM', estado: 'habilitada', responsable: 'cm' },
];
const pasos = [{ id: 'arranque', titulo: 'Arranque' }, { id: 'cliente_ideal', titulo: 'Cliente ideal, nicho y oferta' }];

describe('Una cosa por vez en su portal', () => {
  it('cada tarea va por separado (ninguna queda escondida en su carta), sin lo que ya avisó ni lo de otros', () => {
    const cola = colaDelEstudio({ tareas, pasos }, armarPasos({ tareas, pasos }), (t) => t.estado === 'enviada', hoy);
    expect(cola.map((x) => x.key)).toEqual(['t:comp', 't:acc', 't:xl']);
    expect(cola[0].tipo === 'tarea' && cola[0].de).toBe('Cliente ideal, nicho y oferta');
  });

  it('la que Juan marca "va primero" encabeza; las vencidas van antes que las con fecha', () => {
    const t2 = tareas.map((t) => (t.id === 'xl' ? { ...t, prioritaria: true } : t.id === 'acc' ? { ...t, fecha: '2026-12-01' } : t));
    const cola = colaDelEstudio({ tareas: t2, pasos }, [], (t) => t.estado === 'enviada', hoy);
    expect(cola.map((x) => x.key)).toEqual(['t:xl', 't:acc', 't:comp']);
  });
});
