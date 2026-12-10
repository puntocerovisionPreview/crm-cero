import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetGanar, fichaDeProspecto, ganarCliente, planGanar } from '../src/prospecting/ganar';
import { joinToAnswer } from '../src/prospecting/core';

const T = '2026-12-09';
const P = (over: any = {}) => ({ id: 'p1', name: 'Ana', studio: 'Estudio Sur', stage: 'llamada', createdAt: '2026-11-01', followUps: 0, ...over }) as any;
const PR = (over: any = {}) => ({ id: 'proj-1', clientName: 'Otro Estudio', archived: false, status: 'En curso', ...over }) as any;

function deps(projects: any[] = []) {
  return {
    projects,
    today: T,
    addProject: vi.fn(async () => 'proj-nuevo'),
    registrar: vi.fn(async () => undefined),
    vincular: vi.fn(async () => undefined),
  };
}

describe('"Es cliente" crea la ficha desde cualquier botón, una sola vez', () => {
  beforeEach(() => _resetGanar());

  it('crea la ficha (con el vínculo al prospecto), marca la etapa y guarda el id en el prospecto', async () => {
    const d = deps();
    const r = await ganarCliente(P(), d);
    expect(r).toMatchObject({ creada: true, projectId: 'proj-nuevo' });
    expect(d.addProject).toHaveBeenCalledTimes(1);
    const ficha = (d.addProject.mock.calls[0] as any[])[0];
    expect(ficha).toMatchObject({ clientName: 'Estudio Sur', prospectId: 'p1', wonAt: T, status: 'En curso' });
    expect(d.registrar).toHaveBeenCalledTimes(1);
    expect(d.vincular).toHaveBeenCalledWith('p1', 'proj-nuevo');
  });

  it('doble toque: la segunda vez no crea otra ficha', async () => {
    const d = deps();
    const [a, b] = await Promise.all([ganarCliente(P(), d), ganarCliente(P(), d)]);
    expect(d.addProject).toHaveBeenCalledTimes(1);
    expect([a.ocupado, b.ocupado].filter(Boolean)).toHaveLength(1);
    // Y otra vez más tarde, con la lista de proyectos todavía vieja
    await ganarCliente(P(), d);
    expect(d.addProject).toHaveBeenCalledTimes(1);
  });

  it('si ya tiene ficha (por vínculo o por nombre) no la duplica, pero marca la etapa', async () => {
    const d = deps([PR({ id: 'proj-9', prospectId: 'p1' })]);
    const r = await ganarCliente(P(), d);
    expect(r).toMatchObject({ creada: false, yaTenia: true, projectId: 'proj-9' });
    expect(d.addProject).not.toHaveBeenCalled();
    expect(d.registrar).toHaveBeenCalledTimes(1);

    expect(fichaDeProspecto(P({ id: 'p2' }), [PR({ clientName: 'estudio  SUR' })])?.id).toBe('proj-1');
    expect(fichaDeProspecto(P({ id: 'p2' }), [PR({ clientName: 'Estudio Sur', archived: true })])).toBeUndefined();
  });

  it('con convertedProjectId pero sin la ficha en la lista: no crea otra', () => {
    expect(planGanar(P({ convertedProjectId: 'proj-borrado' }), [], T).crear).toBeNull();
  });

  it('ya en etapa cliente sin ficha: no la crea sola; sí con "Crear su ficha"', async () => {
    expect(planGanar(P({ stage: 'cliente' }), [], T)).toMatchObject({ crear: null, marcarEtapa: false });
    const d = deps();
    const r = await ganarCliente(P({ stage: 'cliente' }), { ...d, forzar: true });
    expect(r.creada).toBe(true);
    expect(d.registrar).not.toHaveBeenCalled();
  });
});

describe('"Anotar quién respondió": hoy y días anteriores juntos', () => {
  it('junta sin repetir, del más viejo al más nuevo', () => {
    const prev = [P({ id: 'a', lastContactAt: '2026-12-05' }), P({ id: 'b', lastContactAt: '2026-12-01' })];
    const hoy = [P({ id: 'c', lastContactAt: T }), P({ id: 'a', lastContactAt: '2026-12-05' })];
    expect(joinToAnswer(prev, hoy).map((p) => p.id)).toEqual(['b', 'a', 'c']);
  });
});
