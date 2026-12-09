import type { BillingAgreement, BillingInstallment, Project, ProjectInstallment } from '../types';

const RE = /^\d{4}-\d{2}-\d{2}$/;

/** Días entre dos fechas YYYY-MM-DD (b - a) */
export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86400000);
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(Date.parse(fecha.slice(0, 10)) + dias * 86400000);
  return d.toISOString().slice(0, 10);
}

export const cuotaCobrada = (c: BillingInstallment) =>
  c.status === 'pagado_a_tiempo' || c.status === 'pagado_tarde' || (c.expectedAmount > 0 && c.actualPaidAmount >= c.expectedAmount);

/** Las cuotas del acuerdo pasadas al formato viejo (project.installments), que usa la salud del cliente */
export function espejoCuotas(installments: BillingInstallment[]): ProjectInstallment[] {
  return installments.map((u) => {
    const cobrada = cuotaCobrada(u);
    const out: ProjectInstallment = {
      id: u.id,
      number: u.number,
      dueDate: u.dueDate,
      amount: u.expectedAmount,
      currency: u.currency,
      status: cobrada ? 'cobrado' : u.status === 'vencido' ? 'atrasado' : 'pendiente',
      paid: cobrada,
    };
    if (u.totalInstallments != null) out.totalInstallments = u.totalInstallments;
    if (u.paidAt) out.paidAt = u.paidAt;
    if (u.title) out.note = u.title;
    if (u.incomeRecordId) out.incomeRecordId = u.incomeRecordId;
    return out;
  });
}

/**
 * Corre `dias` las cuotas que todavía no se cobraron (las cobradas no se tocan). Con `soloId`, solo esa.
 * Devuelve lo que hay que guardar en el proyecto (acuerdo + espejo viejo).
 */
export function correrCuotas(agreement: BillingAgreement, dias: number, soloId?: string): Pick<Project, 'billingAgreement' | 'installments'> {
  const installments = agreement.installments.map((c) => {
    if (cuotaCobrada(c) || !RE.test(c.dueDate.slice(0, 10)) || (soloId && c.id !== soloId)) return c;
    const dueDate = sumarDias(c.dueDate, dias);
    return { ...c, dueDate, status: c.status === 'vencido' || c.status === 'vence_hoy' ? 'pendiente' as const : c.status };
  });
  const last = installments[installments.length - 1]?.dueDate;
  const billingAgreement: BillingAgreement = { ...agreement, installments };
  if (agreement.endDate && last) billingAgreement.endDate = last;
  return { billingAgreement, installments: espejoCuotas(installments) };
}

export const cuotasSinCobrar = (agreement: BillingAgreement | null | undefined) =>
  (agreement?.installments || []).filter((c) => !cuotaCobrada(c));

/**
 * Cambia el día en que arrancó el programa. Mueve la semana (Cómo viene, portal y plan) y,
 * si se pide, corre las cuotas sin cobrar los mismos días.
 */
export function cambiarArranque(
  project: Pick<Project, 'pafEtapasInicio' | 'pafStartDate' | 'startDate'>,
  anterior: string | undefined,
  fecha: string,
  opts: { agreement?: BillingAgreement | null; correrCuotas?: boolean } = {},
): Partial<Project> {
  if (!RE.test(fecha)) return {};
  const updates: Partial<Project> = {
    startDate: fecha,
    pafStartDate: fecha,
    pafEtapasInicio: { ...(project.pafEtapasInicio || {}), presencia: fecha },
  };
  const dias = anterior && RE.test(anterior.slice(0, 10)) ? diasEntre(anterior, fecha) : 0;
  if (opts.correrCuotas && opts.agreement && dias !== 0) Object.assign(updates, correrCuotas(opts.agreement, dias));
  return updates;
}

/** Días de plazo que se le dan al estudio cuando se le manda una tarea sin fecha */
export const PLAZO_TAREA = 7;

/** Si la tarea es del estudio y no tiene fecha, le pone una a PLAZO_TAREA días (así el semáforo la sigue) */
export function conPlazo<T extends { fecha?: string; responsable?: string }>(t: T, hoy: string): T {
  if (t.fecha || (t.responsable && t.responsable !== 'estudio') || !RE.test(hoy.slice(0, 10))) return t;
  return { ...t, fecha: sumarDias(hoy, PLAZO_TAREA) };
}
