import { IncomeRecord, Payment } from '../types';
import { getMonthKey } from './storage';

/**
 * Decide cómo se guarda un "Cobré" rápido (desde el "+" o desde Movimientos).
 *
 * Si ya cobraste y elegiste el cliente, va como PAGO del cliente (project.payments):
 * es lo que descuenta la cuota y el saldo en la ficha y en "Para cobrar".
 * El ingreso del estudio lo crea solo handleSaveProjectPayment (1 a 1), así que no se duplica.
 *
 * Si no hay cliente, o todavía no lo cobraste (pendiente), queda como ingreso suelto, igual que antes.
 */
export interface QuickCobroInput {
  title: string;
  amount: number;
  currency: 'USD' | 'ARS';
  date: string;
  status: 'cobrado' | 'pendiente';
  projectId?: string;
  projectName?: string;
  notes?: string;
  category?: string;
}

export type QuickCobroPlan =
  | { kind: 'payment'; projectId: string; payment: Payment }
  | { kind: 'income'; income: Omit<IncomeRecord, 'id' | 'createdAt'> };

export function planQuickCobro(input: QuickCobroInput, nowIso: string = new Date().toISOString()): QuickCobroPlan {
  const title = input.title.trim();
  if (input.projectId && input.status === 'cobrado') {
    return {
      kind: 'payment',
      projectId: input.projectId,
      payment: {
        id: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        projectId: input.projectId,
        amount: Number(input.amount) || 0,
        currency: input.currency,
        date: input.date,
        method: 'transferencia',
        note: title || undefined,
        createdAt: nowIso,
      },
    };
  }
  return {
    kind: 'income',
    income: {
      title,
      concept: title,
      category: input.category,
      amount: Number(input.amount) || 0,
      currency: input.currency,
      date: input.date,
      month: getMonthKey(input.date),
      status: input.status,
      projectId: input.projectId,
      projectName: input.projectName,
      notes: input.notes,
    },
  };
}
