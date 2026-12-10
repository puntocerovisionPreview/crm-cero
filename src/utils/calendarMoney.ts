// Reglas chicas del Calendario que se pueden probar sin pantalla.

export interface CalendarMoneyEvent {
  id: string;
  type: string;
  date: string;
  completed: boolean;
  amount?: number;
  currency?: 'USD' | 'ARS';
}

/** Solo las tareas y reuniones de la agenda se tildan desde el Calendario. */
export function calendarCheckable(ev: { id: string; type: string }): boolean {
  return (ev.type === 'tarea' && ev.id.startsWith('task_')) || (ev.type === 'reunion' && ev.id.startsWith('meeting_'));
}

/** Total de "Cobros" del mes: solo plata que entra (los vencimientos de gastos fijos no suman). */
export function monthCobrosTotals(events: CalendarMoneyEvent[], monthKey: string) {
  const out = { usdTotal: 0, usdCobrado: 0, arsTotal: 0, arsCobrado: 0 };
  for (const ev of events) {
    if (ev.type !== 'cobro' || !ev.amount || !ev.date?.startsWith(monthKey)) continue;
    if (ev.currency === 'USD') {
      out.usdTotal += ev.amount;
      if (ev.completed) out.usdCobrado += ev.amount;
    } else {
      out.arsTotal += ev.amount;
      if (ev.completed) out.arsCobrado += ev.amount;
    }
  }
  return out;
}

/** Una cuota que ya tiene su ingreso registrado no se cuenta dos veces: se muestra el ingreso. */
export function installmentAlreadyIncome(inst: { incomeRecordId?: string }, incomeIds: Set<string>): boolean {
  return Boolean(inst.incomeRecordId && incomeIds.has(inst.incomeRecordId));
}
