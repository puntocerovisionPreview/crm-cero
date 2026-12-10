import { describe, expect, it } from 'vitest';
import { planQuickCobro } from '../src/utils/quickCobro';
import { buildAbono } from '../src/utils/abonos';
import { calculateProjectBilling } from '../src/utils/paymentPlans';
import { isPersonalPinRequired } from '../src/utils/personalPin';

const project = (over: any = {}) =>
  ({
    id: 'p1',
    clientName: 'Remodelante',
    status: 'En curso',
    notes: '',
    archived: false,
    createdAt: '2026-11-01',
    updatedAt: '2026-11-01',
    estimatedPrice: 900,
    estimatedCurrency: 'USD',
    projectType: 'paf_pro',
    payments: [],
    paymentCommitments: [
      { id: 'c1', title: 'Cuota 1', dueDate: '2026-11-10', amount: 300, currency: 'USD', status: 'pendiente' },
      { id: 'c2', title: 'Cuota 2', dueDate: '2026-12-10', amount: 300, currency: 'USD', status: 'pendiente' },
      { id: 'c3', title: 'Cuota 3', dueDate: '2027-01-10', amount: 300, currency: 'USD', status: 'pendiente' },
    ],
    ...over,
  }) as any;

describe('"+" → Cobro con cliente', () => {
  it('con cliente y cobrado va como pago del cliente (no como ingreso suelto)', () => {
    const plan = planQuickCobro({
      title: 'Cuota 1', amount: 300, currency: 'USD', date: '2026-12-09', status: 'cobrado', projectId: 'p1', projectName: 'Remodelante',
    });
    expect(plan.kind).toBe('payment');
    if (plan.kind !== 'payment') return;
    expect(plan.projectId).toBe('p1');
    expect(plan.payment).toMatchObject({ projectId: 'p1', amount: 300, currency: 'USD', date: '2026-12-09', note: 'Cuota 1' });
  });

  it('ese pago salda la cuota y baja el saldo del cliente', () => {
    const p = project();
    const antes = calculateProjectBilling(p, []);
    expect(antes.saldoPendiente).toBe(900);

    const plan = planQuickCobro({ title: 'Cuota 1', amount: 300, currency: 'USD', date: '2026-12-09', status: 'cobrado', projectId: 'p1' });
    if (plan.kind !== 'payment') throw new Error('debería ser pago');
    const despues = calculateProjectBilling({ ...p, payments: [plan.payment] }, []);
    expect(despues.saldoPendiente).toBe(600);
    expect(despues.commitments.find((c: any) => c.id === 'c1')?.status).toBe('cobrado');
    expect(despues.commitments.find((c: any) => c.id === 'c2')?.status).not.toBe('cobrado');
  });

  it('sin cliente, o pendiente, sigue siendo un ingreso suelto', () => {
    const suelto = planQuickCobro({ title: 'Asesoría', amount: 50, currency: 'USD', date: '2026-12-09', status: 'cobrado' });
    expect(suelto.kind).toBe('income');
    if (suelto.kind === 'income') expect(suelto.income).toMatchObject({ title: 'Asesoría', amount: 50, month: '2026-12', status: 'cobrado' });

    const pendiente = planQuickCobro({ title: 'Cuota 2', amount: 300, currency: 'USD', date: '2026-12-09', status: 'pendiente', projectId: 'p1' });
    expect(pendiente.kind).toBe('income');
  });
});

describe('abono recurrente', () => {
  const form = { title: 'Abono mensual', amount: 200, currency: 'USD' as const, frequency: 'mensual' as any, startDate: '2026-12-15', projectId: 'p1' };

  it('sin cliente no "guarda" en silencio: devuelve el error', () => {
    const r = buildAbono([project()], { ...form, projectId: '' }, '2026-12-09');
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.error).toMatch(/cliente/i);
  });

  it('con cliente queda en los abonos del cliente, sin pisar los que ya tenía', () => {
    const viejo = { id: 'rec_viejo', title: 'Hosting', amount: 10, currency: 'USD', frequency: 'mensual', startDate: '2026-01-01', nextDueDate: '2026-12-01', active: true, createdAt: '2026-01-01' };
    const r = buildAbono([project({ recurringPlans: [viejo] })], form, '2026-12-09');
    expect(r.ok).toBe(true);
    if (r.ok !== true) return;
    expect(r.projectId).toBe('p1');
    expect(r.clientName).toBe('Remodelante');
    expect(r.recurringPlans).toHaveLength(2);
    expect(r.recurringPlans[1]).toMatchObject({ title: 'Abono mensual', amount: 200, projectId: 'p1', clientName: 'Remodelante', active: true, nextDueDate: '2026-12-15' });
  });

  it('pide nombre y monto', () => {
    expect(buildAbono([project()], { ...form, title: ' ' }, '2026-12-09').ok).toBe(false);
    expect(buildAbono([project()], { ...form, amount: 0 }, '2026-12-09').ok).toBe(false);
  });
});

describe('PIN de finanzas personales', () => {
  it('se pide solo si está activado y hay PIN cargado (igual en las dos puertas)', () => {
    expect(isPersonalPinRequired({ pinEnabled: true, customPin: '1234' })).toBe(true);
    expect(isPersonalPinRequired({ pinEnabled: true, customPin: '' })).toBe(false);
    expect(isPersonalPinRequired({ pinEnabled: false, customPin: '1234' })).toBe(false);
    expect(isPersonalPinRequired(undefined)).toBe(false);
  });
});

import { quickAddTypeForPath, MOBILE_BAR_SECTORS, SECTORS } from '../src/utils/sectors';

describe('barra del celular y "+" por sección', () => {
  it('la barra siempre tiene Mi día, Vender, Clientes y Dinero', () => {
    expect(MOBILE_BAR_SECTORS.map(k => SECTORS.find(s => s.key === k)?.label)).toEqual(['Mi día', 'Vender', 'Clientes', 'Dinero']);
  });
  it('en Dinero el "+" abre un cobro, en Gastos fijos un gasto y en el resto una tarea', () => {
    expect(quickAddTypeForPath('/dinero')).toBe('ingreso');
    expect(quickAddTypeForPath('/gastos-fijos')).toBe('gasto');
    expect(quickAddTypeForPath('/mis-finanzas')).toBe('tarea');
    expect(quickAddTypeForPath('/hoy')).toBe('tarea');
    expect(quickAddTypeForPath('/prospeccion')).toBe('tarea');
    expect(quickAddTypeForPath('/inicio')).toBe('tarea');
  });
});

import { readFileSync } from 'node:fs';
import { ATAJOS, atajosVisibles } from '../src/utils/shortcuts';

describe('una sola lista de atajos, igual a las teclas reales', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const inicio = app.indexOf('Global Desktop Keyboard Shortcuts Listener');
  const handler = app.slice(inicio, app.indexOf('window.addEventListener', inicio));
  const reales = new Set(
    [...handler.matchAll(/e\.key(?:\.toLowerCase\(\))? === '([^']+)'/g)].map(m => m[1].toUpperCase())
  );
  const listadas = new Set(ATAJOS.flatMap(g => g.items.map(a => a.key)).filter(k => k.length === 1).map(k => k.toUpperCase()));

  it('cada tecla de la lista existe de verdad', () => {
    for (const k of listadas) expect(reales.has(k), `la tecla ${k} está en la lista pero no en App.tsx`).toBe(true);
  });
  it('cada tecla real está en la lista', () => {
    for (const k of reales) {
      if (k === 'ESCAPE' || k === 'K' || k === 'J') continue; // Esc, ⌘K y ⌘J van con su nombre
      expect(listadas.has(k), `la tecla ${k} anda pero no está en la lista`).toBe(true);
    }
  });
  it('con Cerebro oculto no se muestran sus atajos', () => {
    const keys = atajosVisibles(true).flatMap(g => g.items.map(a => a.key));
    expect(keys).not.toContain('G');
    expect(keys).not.toContain('N');
    expect(keys).not.toContain('4');
  });
});
