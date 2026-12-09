import { describe, expect, it } from 'vitest';
import { deleteField } from 'firebase/firestore';
import { aCampos } from '../src/utils/firestoreService';
import { seTrae, esRepeticionTraida } from '../server/calendarSync';

describe('actualizar sin revivir lo borrado (09/12)', () => {
  it('abre los objetos campo por campo, como hacía el merge', () => {
    const borrar = deleteField();
    const c = aCampos({ a: 1, pafPortal: { hito: 2, emails: ['x@y.com'], vacio: {} }, nada: undefined, sacar: borrar, 'mail@estudio.com': { ok: true } });
    expect(c).toEqual([
      [['a'], 1],
      [['pafPortal', 'hito'], 2],
      [['pafPortal', 'emails'], ['x@y.com']],
      [['sacar'], borrar],
      [['mail@estudio.com', 'ok'], true],
    ]);
  });
});

describe('Calendar: qué se trae de Google (09/12)', () => {
  const ev = (x: any) => ({ id: 'e1', start: { dateTime: '2026-12-14T08:30:00-03:00' }, ...x });
  it('no trae los eventos que se repiten (las "Reunión" de las 8:30)', () => {
    expect(seTrae(ev({ recurringEventId: 'serie' }), new Set())).toBe(false);
  });
  it('no vuelve a traer lo que borraste en el CRM', () => {
    expect(seTrae(ev({}), new Set(['e1']))).toBe(false);
  });
  it('un turno suelto nuevo sí se trae; lo del CRM, cancelado o de día completo, no', () => {
    expect(seTrae(ev({}), new Set())).toBe(true);
    expect(seTrae(ev({ extendedProperties: { private: { ceroMeetingId: 'm1' } } }), new Set())).toBe(false);
    expect(seTrae(ev({ status: 'cancelled' }), new Set())).toBe(false);
    expect(seTrae({ id: 'e2', start: { date: '2026-12-14' } }, new Set())).toBe(false);
  });
  it('saca del CRM solo las repeticiones traídas sin tocar', () => {
    const serie = ev({ recurringEventId: 'serie' });
    expect(esRepeticionTraida({ id: 'gcal_abc_20261214', completed: false } as any, serie)).toBe(true);
    expect(esRepeticionTraida({ id: 'gcal_abc_20261214', completed: false, projectId: 'p1' } as any, serie)).toBe(false);
    expect(esRepeticionTraida({ id: 'gcal_abc_20261214', completed: true } as any, serie)).toBe(false);
    expect(esRepeticionTraida({ id: 'meet-1', completed: false } as any, serie)).toBe(false);
    expect(esRepeticionTraida({ id: 'gcal_x', completed: false } as any, ev({}))).toBe(false);
  });
});
