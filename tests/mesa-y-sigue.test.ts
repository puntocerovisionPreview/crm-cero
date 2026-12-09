import { describe, expect, it } from 'vitest';
import { adivinarModo, aplicarMesa, whatsappMesa } from '../src/portal/mesa';
import { loQueSigue } from '../src/portal/sigue';
import { enPausa, esClientePaf, esClienteWeb } from '../src/types';
import { rondasWeb } from '../src/portal/webRondas';

const hoy = '2026-12-09'; // miércoles
let n = 0;
const o = { hoy, ahora: '2026-12-09T12:00:00.000Z', newId: () => `id${++n}`, portal: 'https://crm/portal' };
const base: any = { id: 'p', clientName: 'Adrede estudio', ownerName: 'David Pérez', serviceType: 'paf' };

describe('una sola regla para PAF y web', () => {
  it('manda el servicio; si no hay, la modalidad o los hitos', () => {
    expect(esClientePaf({ serviceType: 'paf' })).toBe(true);
    expect(esClientePaf({ serviceType: 'web', projectType: 'paf_pro' })).toBe(false);
    expect(esClientePaf({ projectType: 'paf_base' })).toBe(true);
    expect(esClientePaf({ pafMilestones: [{}] })).toBe(true);
    expect(esClientePaf({})).toBe(false);
    expect(esClienteWeb({ projectType: 'web' })).toBe(true);
    expect(esClienteWeb({ serviceType: 'paf', projectType: 'web' })).toBe(false);
  });
});

describe('la mesa: entregar, pedir y contar en un gesto', () => {
  it('entregar con aprobación: queda para revisar con fecha y el WhatsApp lo dice', () => {
    const r = aplicarMesa(base, 'entregar', 'Kit de cliente ideal https://drive.google.com/x', { ...o, aprobar: true });
    if ('error' in r) throw new Error(r.error);
    const e = r.updates.pafEntregas![0];
    expect(e).toMatchObject({ titulo: 'Kit de cliente ideal', enlace: 'https://drive.google.com/x', publicada: true, estado: 'en_revision', hasta: '2026-12-16' });
    expect(r.whatsapp).toContain('¡Hola David!');
    expect(r.whatsapp).toContain('hasta el 16/12');
  });
  it('entregar lo que estaba en "Nos toca" completa esa misma entrega', () => {
    const p = { ...base, pafEntregas: [{ id: 'k', titulo: 'Kit', publicada: false }] };
    const r = aplicarMesa(p, 'entregar', 'https://drive.google.com/kit', { ...o, entregaId: 'k' });
    if ('error' in r) throw new Error(r.error);
    expect(r.updates.pafEntregas).toEqual([{ id: 'k', titulo: 'Kit', publicada: true, fecha: hoy, enlace: 'https://drive.google.com/kit', estado: 'entregada' }]);
    expect(r.whatsapp).toContain('Kit');
  });
  it('pedir: tarea con plazo de 7 días (o la fecha elegida)', () => {
    const r = aplicarMesa(base, 'pedir', '3 fotos de la obra Belgrano', o);
    if ('error' in r) throw new Error(r.error);
    expect(r.updates.pafTareas![0]).toMatchObject({ titulo: '3 fotos de la obra Belgrano', estado: 'habilitada', fecha: '2026-12-16' });
    const r2 = aplicarMesa(base, 'pedir', 'Logo', { ...o, fecha: '2026-12-20' });
    if ('error' in r2) throw new Error(r2.error);
    expect(r2.updates.pafTareas![0].fecha).toBe('2026-12-20');
  });
  it('contar: novedad (fijada si querés) y sin texto avisa', () => {
    const r = aplicarMesa(base, 'contar', 'Esta semana miramos a tus competidores', { ...o, fijar: true });
    if ('error' in r) throw new Error(r.error);
    expect(r.updates.pafAnuncios![0]).toMatchObject({ fijado: true, publicado: true });
    expect('error' in aplicarMesa(base, 'contar', '  ', o)).toBe(true);
    expect(whatsappMesa('contar', '', { nombre: 'David', portal: 'x', hoy })).toBe('');
  });
});

describe('lo que sigue: una sola cosa', () => {
  const reunion = (date: string): any => ({ projectId: 'p', date, completed: false });
  it('primero lo que terminó el estudio', () => {
    expect(loQueSigue({ ...base, pafTareas: [{ id: 't', titulo: 'Excel', estado: 'enviada' }] }, [], hoy).accion).toBe('revisar');
  });
  it('después lo vencido, la reunión y lo que hay que entregar', () => {
    expect(loQueSigue({ ...base, pafTareas: [{ id: 't', titulo: 'Excel', estado: 'habilitada', fecha: '2026-12-01' }] }, [], hoy)).toMatchObject({ accion: 'recordar', texto: 'Se le pasó «Excel»' });
    expect(loQueSigue(base, [], hoy).accion).toBe('reunion');
    expect(loQueSigue({ ...base, pafEntregas: [{ id: 'k', titulo: 'Kit', publicada: false }] }, [reunion('2026-12-17')], hoy)).toMatchObject({ accion: 'entregar', id: 'k' });
    expect(loQueSigue(base, [reunion('2026-12-17')], hoy)).toMatchObject({ accion: null, texto: 'Todo en marcha' });
  });
  it('el viernes, en PAF, el reporte si falta (en web no)', () => {
    expect(loQueSigue(base, [reunion('2026-12-17')], '2026-12-11').accion).toBe('reporte');
    expect(loQueSigue({ ...base, serviceType: 'web' }, [reunion('2026-12-17')], '2026-12-11').accion).toBe(null);
  });
  it('pausado no pide reunión', () => {
    expect(loQueSigue({ ...base, status: 'Pausado' }, [], hoy).accion).toBe(null);
  });
});

describe('web: rondas de cambios', () => {
  it('cuenta las veces que pidió ajustes', () => {
    expect(rondasWeb({ pafHistorial: [{ texto: 'Entrega con ajustes: Diseño v1' }, { texto: 'Entrega publicada: x' }, { texto: 'Entrega con ajustes: Diseño v2' }] })).toBe(2);
  });
});

describe('adivinarModo (la mesa se da cuenta sola)', () => {
  it('un pedido va a Pedirle', () => {
    expect(adivinarModo('Necesito 3 fotos de la obra', 'entregar')).toBe('pedir');
    expect(adivinarModo('Pasame el acceso a Instagram', 'contar')).toBe('pedir');
  });
  it('un link va a Entregarle', () => {
    expect(adivinarModo('Kit de cliente ideal https://drive.google.com/x', 'contar')).toBe('entregar');
  });
  it('sin pista, queda donde está', () => {
    expect(adivinarModo('Esta semana miramos a tus competidores', 'contar')).toBe('contar');
    expect(adivinarModo('Kit de cliente ideal', 'entregar')).toBe('entregar');
    expect(adivinarModo('   ', 'pedir')).toBe('pedir');
  });
});

describe('enPausa: una sola regla', () => {
  it('estado Pausado o pausa del portal vigente', () => {
    expect(enPausa({ status: 'Pausado' }, hoy)).toBe(true);
    expect(enPausa({ pafPortal: { pausa: { desde: '2026-12-01' } } }, hoy)).toBe(true);
    expect(enPausa({ pafPortal: { pausa: { desde: '2026-12-01', hasta: '2026-12-20' } } }, hoy)).toBe(true);
    expect(enPausa({ pafPortal: { pausa: { desde: '2026-11-01', hasta: '2026-12-01' } } }, hoy)).toBe(false);
    expect(enPausa({ status: 'Activo' }, hoy)).toBe(false);
  });
  it('"Lo que sigue" no reclama nada a un cliente en pausa', () => {
    const p: any = { id: 'p', serviceType: 'paf', pafPortal: { pausa: { desde: '2026-12-01', hasta: '2027-01-10' } }, pafTareas: [{ id: 't', titulo: 'x', estado: 'habilitada', fecha: '2026-12-01' }] };
    const s = loQueSigue(p, [], hoy);
    expect(s.texto).toBe('En pausa');
    expect(s.accion).toBeNull();
  });
});
