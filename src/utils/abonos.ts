import { Project, RecurringFrequency, RecurringIncomePlan } from '../types';

/**
 * Arma el abono mensual de un cliente. Los abonos viven dentro del cliente
 * (project.recurringPlans), así que sin cliente no hay dónde guardarlo:
 * en vez de cerrar como si se hubiera guardado, devuelve el error para mostrarlo.
 */
export interface AbonoForm {
  title: string;
  amount: number;
  currency: 'USD' | 'ARS';
  frequency: RecurringFrequency;
  startDate: string;
  projectId: string;
}

export type AbonoResult =
  | { ok: true; projectId: string; clientName: string; recurringPlans: RecurringIncomePlan[]; plan: RecurringIncomePlan }
  | { ok: false; error: string };

export function buildAbono(projects: Project[], form: AbonoForm, createdAt: string): AbonoResult {
  if (!form.title.trim()) return { ok: false, error: 'Poné un nombre al abono' };
  if (!(Number(form.amount) > 0)) return { ok: false, error: 'Poné un monto mayor a 0' };
  const project = projects.find(p => p.id === form.projectId);
  if (!project) return { ok: false, error: 'Elegí el cliente del abono' };

  const plan: RecurringIncomePlan = {
    id: `rec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    title: form.title.trim(),
    amount: Number(form.amount),
    currency: form.currency,
    frequency: form.frequency,
    startDate: form.startDate,
    nextDueDate: form.startDate,
    active: true,
    projectId: project.id,
    clientName: project.clientName,
    createdAt,
  };
  return {
    ok: true,
    projectId: project.id,
    clientName: project.clientName,
    plan,
    recurringPlans: [...(project.recurringPlans || []), plan],
  };
}
