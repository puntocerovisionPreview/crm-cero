import { describe, it, expect } from 'vitest';
import { getReconciledCommitments } from '../src/utils/paymentPlans';

describe('Compromisos y acuerdo de cuotas (29/12)', () => {
  it('la fecha y el monto salen del acuerdo cuando la cuota tiene el mismo id', () => {
    const project: any = {
      id: 'p1', clientName: 'Estudio', montoAcordado: 1200, estimatedCurrency: 'USD',
      paymentCommitments: [
        { id: 'c1', title: 'Mes 1', dueDate: '2026-11-13', amount: 400, currency: 'USD', status: 'pendiente' },
        { id: 'c2', title: 'Mes 2', dueDate: '2026-12-13', amount: 400, currency: 'USD', status: 'pendiente' },
        { id: 'c9', title: 'Suelto', dueDate: '2026-12-20', amount: 50, currency: 'USD', status: 'pendiente' },
      ],
      billingAgreement: { installments: [
        { id: 'c1', number: 1, dueDate: '2026-12-01', expectedAmount: 400, status: 'pagado_a_tiempo' },
        { id: 'c2', number: 2, dueDate: '2027-01-02', expectedAmount: 450, status: 'pendiente' },
      ] },
      payments: [],
    };
    const r = getReconciledCommitments(project);
    expect(r.find((c) => c.id === 'c2')?.dueDate).toBe('2027-01-02');
    expect(r.find((c) => c.id === 'c2')?.amount).toBe(450);
    expect(r.find((c) => c.id === 'c9')?.dueDate).toBe('2026-12-20');
  });
});
