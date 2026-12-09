import { describe, expect, it } from 'vitest';
import { kanbanMove, kanbanTodoVisible } from '../src/utils/kanbanMove';
import { moveTargetPhrase, moveToastText } from '../src/utils/moveToast';

const today = '2026-12-09'; // miércoles

describe('Kanban: mover de columna', () => {
  it('pasar a Hecho usa el tildado normal (repetición y día en que se terminó)', () => {
    expect(kanbanMove({ completed: false, date: today }, 'done', today)).toEqual({ toggle: true, updates: null });
  });
  it('una tarea ya hecha no se vuelve a tildar al soltarla en Hecho', () => {
    expect(kanbanMove({ completed: true, date: today }, 'done', today)).toEqual({ toggle: false, updates: null });
  });
  it('pasar a Por hacer no cambia la fecha', () => {
    const r = kanbanMove({ completed: false, date: today, kanbanStatus: 'inprogress' }, 'todo', today);
    expect(r.toggle).toBe(false);
    expect(r.updates).toEqual({ kanbanStatus: 'todo' });
    expect(r.updates && 'date' in r.updates).toBe(false);
  });
  it('reabrir una hecha pasa por el tildado (borra el día en que se terminó)', () => {
    const r = kanbanMove({ completed: true, date: '2026-12-01' }, 'inprogress', today);
    expect(r.toggle).toBe(true);
    expect(r.updates).toEqual({ kanbanStatus: 'inprogress' });
  });
  it('empezar algo futuro lo trae a hoy', () => {
    expect(kanbanMove({ completed: false, date: '2026-12-20' }, 'inprogress', today).updates).toEqual({ kanbanStatus: 'inprogress', date: today });
  });
  it('Por hacer muestra hoy y atrasadas, salvo que se pida ver todas', () => {
    expect(kanbanTodoVisible({ date: '2026-12-01' }, today, false)).toBe(true);
    expect(kanbanTodoVisible({ date: today }, today, false)).toBe(true);
    expect(kanbanTodoVisible({ date: '2026-12-10' }, today, false)).toBe(false);
    expect(kanbanTodoVisible({ date: '2026-12-10' }, today, true)).toBe(true);
  });
});

describe('aviso al mover de fecha', () => {
  it('dice la fecha real', () => {
    expect(moveTargetPhrase(today, today)).toBe('a hoy');
    expect(moveTargetPhrase('2026-12-10', today)).toBe('a mañana');
    expect(moveTargetPhrase('2026-12-11', today)).toBe('al viernes 11');
    expect(moveTargetPhrase('2027-01-04', today)).toBe('al lunes 4 de enero de 2027');
    expect(moveTargetPhrase('2026-11-30', today)).toBe('al lunes 30 de noviembre');
  });
  it('uno o en grupo', () => {
    expect(moveToastText(1, '2026-12-11', today)).toBe('Movida al viernes 11');
    expect(moveToastText(5, today, today)).toBe('5 tareas movidas a hoy');
    expect(moveToastText(1, '2026-12-10', today, 'reunion')).toBe('Reunión movida a mañana');
  });
});

import { calendarCheckable, installmentAlreadyIncome, monthCobrosTotals } from '../src/utils/calendarMoney';

describe('Calendario: cobros y tildes', () => {
  it('"Cobros" no suma los vencimientos de gastos fijos', () => {
    const t = monthCobrosTotals([
      { id: 'income_1', type: 'cobro', date: '2026-12-05', completed: true, amount: 300, currency: 'USD' },
      { id: 'installment_p_1', type: 'cobro', date: '2026-12-20', completed: false, amount: 200, currency: 'USD' },
      { id: 'fixed_expense_1', type: 'vencimiento', date: '2026-12-10', completed: false, amount: 15, currency: 'USD' },
      { id: 'income_2', type: 'cobro', date: '2026-11-30', completed: true, amount: 999, currency: 'USD' },
    ], '2026-12');
    expect(t).toEqual({ usdTotal: 500, usdCobrado: 300, arsTotal: 0, arsCobrado: 0 });
  });
  it('una cuota ya registrada como ingreso no se cuenta dos veces', () => {
    const ids = new Set(['inc-1']);
    expect(installmentAlreadyIncome({ incomeRecordId: 'inc-1' }, ids)).toBe(true);
    expect(installmentAlreadyIncome({ incomeRecordId: 'inc-9' }, ids)).toBe(false);
    expect(installmentAlreadyIncome({}, ids)).toBe(false);
  });
  it('solo se tildan tareas y reuniones de la agenda', () => {
    expect(calendarCheckable({ id: 'task_1', type: 'tarea' })).toBe(true);
    expect(calendarCheckable({ id: 'meeting_1', type: 'reunion' })).toBe(true);
    expect(calendarCheckable({ id: 'session_p_1', type: 'reunion' })).toBe(false);
    expect(calendarCheckable({ id: 'installment_p_1', type: 'cobro' })).toBe(false);
    expect(calendarCheckable({ id: 'income_1', type: 'cobro' })).toBe(false);
  });
});
