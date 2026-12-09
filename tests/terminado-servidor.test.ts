import { describe, expect, it } from 'vitest';
import { terminadoDesdeServidor } from '../src/portal/model';

describe('"Terminé" aplicado en el servidor (sin el CRM abierto)', () => {
  const aviso = { id: 'a1', tareaId: 't1', email: 'e@x.com', creadoEn: '2026-12-09T15:00:00.000Z' };
  it('marca la tarea en la ficha y en el portal', () => {
    const r = terminadoDesdeServidor(
      [{ id: 't1', titulo: 'Excel', estado: 'habilitada', habilitadaEn: '2026-12-01T00:00:00.000Z' } as any, { id: 't2', titulo: 'Otra', estado: 'habilitada' } as any],
      { tareas: [{ id: 't1', estado: 'habilitada' }, { id: 't2', estado: 'habilitada' }], tareasHabilitadas: ['t1', 't2'] },
      aviso,
    );
    expect(r.proyecto!.pafTareas[0]).toMatchObject({ id: 't1', estado: 'enviada', avisoEn: aviso.creadoEn });
    expect(r.proyecto!.pafTareas[1].estado).toBe('habilitada');
    expect(r.portal!.tareas[0].estado).toBe('enviada');
    expect(r.portal!.tareasHabilitadas).toEqual(['t2']);
  });
  it('no toca nada si ya estaba marcada o aprobada', () => {
    const r = terminadoDesdeServidor([{ id: 't1', titulo: 'x', estado: 'aprobada' } as any], { tareas: [{ id: 't1', estado: 'aprobada' }] }, aviso);
    expect(r.proyecto).toBeNull();
    expect(r.portal).toBeNull();
  });
  it('un aviso viejo (anterior a que se la volvieras a mandar) no cuenta', () => {
    const r = terminadoDesdeServidor([{ id: 't1', titulo: 'x', estado: 'habilitada', habilitadaEn: '2026-12-10T00:00:00.000Z' } as any], undefined, aviso);
    expect(r.proyecto).toBeNull();
  });
});

import { armarPasos } from '../src/portal/pasos';
describe('portal: estados de las entregas', () => {
  it('una entrega para revisar sin "qué decidir" es del estudio, y una con ajustes no figura como lista', () => {
    const p: any = { tareas: [], entregas: [{ id: 'e1', titulo: 'Kit', estado: 'en_revision' }, { id: 'e2', titulo: 'Mensaje', estado: 'ajustes' }] };
    const r = armarPasos(p);
    expect(r.find((c) => c.entregas[0]?.id === 'e1')!.estado).toBe('revisar');
    expect(r.find((c) => c.entregas[0]?.id === 'e2')!.estado).toBe('nosotros');
  });
});
