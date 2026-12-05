import { describe, expect, it } from 'vitest';
import { cambiarArranque, correrCuotas, cuotasSinCobrar, espejoCuotas } from '../src/portal/fechas';
import type { BillingAgreement, BillingInstallment } from '../src/types';

const cuota = (n: number, dueDate: string, pagada = false): BillingInstallment => ({
  id: `c${n}`, number: n, totalInstallments: 3, title: `Cuota ${n}`, dueDate, expectedAmount: 300, currency: 'USD',
  actualPaidAmount: pagada ? 300 : 0, paidAt: pagada ? dueDate : undefined, status: pagada ? 'pagado_a_tiempo' : 'vencido',
});
const acuerdo: BillingAgreement = {
  id: 'a', type: 'cuotas', currency: 'USD', startDate: '2026-11-13',
  installments: [cuota(1, '2026-11-13', true), cuota(2, '2026-12-13'), cuota(3, '2027-01-13')],
} as BillingAgreement;

describe('fechas del programa', () => {
  it('cambiar el arranque mueve la semana en los tres campos', () => {
    const u = cambiarArranque({ pafEtapasInicio: { presencia: '2026-11-13' } }, '2026-11-13', '2026-12-01');
    expect(u).toEqual({ startDate: '2026-12-01', pafStartDate: '2026-12-01', pafEtapasInicio: { presencia: '2026-12-01' } });
  });

  it('sin pedirlo no toca las cuotas', () => {
    const u = cambiarArranque({}, '2026-11-13', '2026-12-01', { agreement: acuerdo });
    expect(u.billingAgreement).toBeUndefined();
  });

  it('corre solo las cuotas sin cobrar, los mismos días', () => {
    const u = cambiarArranque({}, '2026-11-13', '2026-12-01', { agreement: acuerdo, correrCuotas: true });
    const fechas = u.billingAgreement!.installments.map((c) => c.dueDate);
    expect(fechas).toEqual(['2026-11-13', '2026-12-31', '2027-01-31']);
    expect(u.installments!.map((c) => c.paid)).toEqual([true, false, false]);
    expect(u.billingAgreement!.installments[1].status).toBe('pendiente');
  });

  it('con soloId corre una sola', () => {
    const r = correrCuotas(acuerdo, -3, 'c2');
    expect(r.billingAgreement!.installments.map((c) => c.dueDate)).toEqual(['2026-11-13', '2026-12-10', '2027-01-13']);
  });

  it('el espejo viejo no lleva campos vacíos (Firestore no acepta undefined)', () => {
    const e = espejoCuotas(acuerdo.installments);
    e.forEach((c) => Object.values(c).forEach((v) => expect(v).not.toBeUndefined()));
    expect(cuotasSinCobrar(acuerdo).map((c) => c.id)).toEqual(['c2', 'c3']);
  });
});
