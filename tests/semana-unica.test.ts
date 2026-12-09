import { describe, expect, it } from 'vitest';
import {
  alternarObjetivo, calculateMissionProgress, calculateWeekRitmo, cobrosDeLaSemana, crearObjetivo, esReunionPersonal,
  migrateGoalsToMissions, objetivoHecho, objetivosDeLaSemana, propuestasSinSumar,
} from '../src/utils/missions';
import { carrilesDe } from '../src/components/PafCarriles';
import type { Project, WeeklyMission } from '../src/types';

const LUNES = '2026-12-07';

describe('Una sola semana: "Esta semana quiero lograr"', () => {
  it('un objetivo nuevo es un solo dato: sin pasos ni horas inventadas', () => {
    const o = crearObjetivo('  Mandar el Kit a Adrede ', LUNES);
    expect(o.title).toBe('Mandar el Kit a Adrede');
    expect(o.pasos).toEqual([]);
    expect(o.presupuestoHoras).toBe(0);
    expect(o.tipo).toBe('mision');
    expect(o.weekStart).toBe(LUNES);
  });

  it('la migración no le vuelve a inventar pasos a un objetivo de un solo campo', () => {
    const o = { ...crearObjetivo('Llamar a Martín', LUNES), resultadoEsperado: '', frente: undefined };
    const [m] = migrateGoalsToMissions([o]);
    expect(m.pasos).toEqual([]);
    expect(m.frente).toBe('Otros');
    expect(m.title).toBe('Llamar a Martín');
  });

  it('los objetivos viejos (sin tipo) se siguen migrando y se ven', () => {
    const [m] = migrateGoalsToMissions([{ id: 'g1', title: 'Meta vieja', weekStart: LUNES, completed: false, createdAt: '2026-12-01' }]);
    expect(objetivosDeLaSemana([m], LUNES).map((x) => x.id)).toEqual(['g1']);
  });

  it('la lista deja afuera cobros, descartadas, arrastradas y otras semanas', () => {
    const base = crearObjetivo('A', LUNES);
    const ms: WeeklyMission[] = [
      { ...base, id: 'a', orden: 1 },
      { ...base, id: 'b', orden: 0 },
      { ...base, id: 'c', tipo: 'cobro' },
      { ...base, id: 'd', isAutoCobro: true },
      { ...base, id: 'e', estado: 'descartada' },
      { ...base, id: 'f', estado: 'arrastrada' },
      { ...base, id: 'g', weekStart: '2026-12-14' },
    ];
    expect(objetivosDeLaSemana(ms, LUNES).map((x) => x.id)).toEqual(['b', 'a']);
  });

  it('tildar mueve completed y estado juntos (y destildar también)', () => {
    expect(alternarObjetivo({ completed: false, estado: 'activa' })).toEqual({ completed: true, estado: 'terminada' });
    // Terminada desde Semana pero sin completed: cuenta como hecha y se puede destildar
    expect(objetivoHecho({ completed: false, estado: 'terminada' })).toBe(true);
    expect(alternarObjetivo({ completed: false, estado: 'terminada' })).toEqual({ completed: false, estado: 'activa' });
  });

  it('las propuestas del viernes ya sumadas (por id o por el mismo texto) no se vuelven a sugerir', () => {
    const objetivos = [crearObjetivo('Mandar el Kit a Adrede', LUNES), crearObjetivo('Otro', LUNES, { propuestaId: 'p2' })];
    const props = [
      { id: 'p1', texto: 'mandar el kit a adrede' },
      { id: 'p2', texto: 'Texto cambiado' },
      { id: 'p3', texto: 'Publicar la guía' },
      { id: 'p4', texto: '   ' },
    ];
    expect(propuestasSinSumar(props, objetivos).map((p) => p.id)).toEqual(['p3']);
  });

  it('el ritmo se dice sin jerga', () => {
    const o = { ...crearObjetivo('X', LUNES), pasos: [{ id: '1', titulo: 'a', hecho: false }] };
    const prog = calculateMissionProgress(o, [], [], LUNES);
    const r = calculateWeekRitmo(o, prog, '2026-12-11', LUNES);
    expect(r.mensaje).not.toMatch(/Debería/);
    expect(r.mensaje).toBe('Viene atrasada');
  });
});

describe('Cobros de la semana: recordatorios con el estado real', () => {
  const proj = {
    id: 'p1', clientName: 'Adrede',
    billingAgreement: { installments: [{ id: 'i2', number: 2, dueDate: '2026-12-10', expectedAmount: 100, actualPaidAmount: 100, status: 'pagado_a_tiempo', currency: 'USD' }] },
  } as unknown as Project;
  const cobro: WeeklyMission = {
    ...crearObjetivo('Cobro: Adrede (Cuota 2)', LUNES), tipo: 'cobro', isAutoCobro: true, projectId: 'p1', cobroInstallmentId: 'i2', cobroAmount: 100, cobroCurrency: 'USD',
  };

  it('si la cuota ya figura pagada en Finanzas, el recordatorio sale cobrado', () => {
    const [c] = cobrosDeLaSemana([cobro], LUNES, [proj]);
    expect(c.cobrado).toBe(true);
    expect(c.cliente).toBe('Adrede');
    expect(c.detalle).toBe('Cuota 2');
    expect(c.vence).toBe('2026-12-10');
  });

  it('los objetivos no se cuelan en cobros', () => {
    expect(cobrosDeLaSemana([crearObjetivo('Algo', LUNES)], LUNES, [proj])).toEqual([]);
  });
});

describe('Escritorio', () => {
  it('las reuniones de Google sin título son personales', () => {
    expect(esReunionPersonal({ id: 'gcal_abc', title: 'Reunión' })).toBe(true);
    expect(esReunionPersonal({ id: 'gcal_abc', title: '' })).toBe(true);
    expect(esReunionPersonal({ id: 'gcal_abc', title: 'Dentista' })).toBe(false);
    expect(esReunionPersonal({ id: 'gcal_abc', title: 'Reunión', projectId: 'p1' })).toBe(false);
    expect(esReunionPersonal({ id: 'm1', title: 'Reunión' })).toBe(false);
  });

  it('"para revisar" en Nos toca lleva a las tareas, no al portal', () => {
    const p = { id: 'p', clientName: 'X', pafTareas: [{ id: 't1', titulo: 'Excel', estado: 'enviada' }] } as unknown as Project;
    const { nos } = carrilesDe(p, '2026-12-09');
    expect(nos.find((i) => i.id === 't1')?.ir).toBe('tareas');
  });
});

describe('Propuestas del viernes como sugerencia', () => {
  it('valen las de esta semana y las de la anterior; las más viejas no', async () => {
    const { propuestasVigentes } = await import('../src/utils/missions');
    const semana = [{ id: 'p', texto: 'A' }];
    expect(propuestasVigentes({ semana, semanaDel: LUNES }, LUNES)).toHaveLength(1);
    expect(propuestasVigentes({ semana, semanaDel: '2026-11-30' }, LUNES)).toHaveLength(1);
    expect(propuestasVigentes({ semana, semanaDel: '2026-11-23' }, LUNES)).toHaveLength(0);
    expect(propuestasVigentes({ semana, semanaDel: '2026-12-14' }, LUNES)).toHaveLength(0);
    expect(propuestasVigentes(null, LUNES)).toHaveLength(0);
  });
});
