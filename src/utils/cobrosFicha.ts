import type { BillingInstallment } from '../types';

/**
 * Cobros de la ficha (dic 2026): lógica chica, sin pantalla, para que se pueda probar.
 */

/** Ruta de "Registrar pago de esta cuota": lleva la cuota, lo que falta y su nombre. */
export function rutaCobroDeCuota(projectId: string, cuota: Pick<BillingInstallment, 'id' | 'title' | 'expectedAmount' | 'actualPaidAmount'>): string {
  const falta = Math.max(0, (Number(cuota.expectedAmount) || 0) - (Number(cuota.actualPaidAmount) || 0));
  const q = new URLSearchParams();
  q.set('cuotaId', cuota.id);
  if (falta > 0) q.set('monto', String(falta));
  if (cuota.title) q.set('titulo', cuota.title);
  return `/clientes/${projectId}/cobro/nuevo?${q.toString()}`;
}

/** Una cuota tiene algo cobrado (o atado a un pago real) que no se puede perder. */
export function cuotaConPago(c: BillingInstallment): boolean {
  return (Number(c.actualPaidAmount) || 0) > 0 || !!c.paymentId || !!c.incomeRecordId || c.status === 'pagado_a_tiempo' || c.status === 'pagado_tarde';
}

export function hayCuotasConPago(cuotas: BillingInstallment[]): boolean {
  return cuotas.some(cuotaConPago);
}

/**
 * Rearma las cuotas (al cambiar el tipo o la cantidad) sin perder lo cobrado:
 * la cuota N nueva hereda lo pagado de la cuota N vieja (monto, fecha, medio, vínculo y su id,
 * así los pagos que la apuntan siguen apuntándola). Si la vieja tenía pagos y la nueva lista es más corta,
 * la cuota pagada se conserva al final.
 */
export function rearmarConservandoPagos(previas: BillingInstallment[], nuevas: BillingInstallment[]): BillingInstallment[] {
  const out: BillingInstallment[] = nuevas.map((n, i) => {
    const vieja = previas[i];
    if (!vieja || !cuotaConPago(vieja)) return n;
    const pagado = Number(vieja.actualPaidAmount) || 0;
    const completa = pagado >= (Number(n.expectedAmount) || 0) && pagado > 0;
    return {
      ...n,
      id: vieja.id,
      actualPaidAmount: pagado,
      paidAt: vieja.paidAt,
      paymentMethod: vieja.paymentMethod ?? n.paymentMethod,
      destinationAccountId: vieja.destinationAccountId,
      paymentId: vieja.paymentId,
      incomeRecordId: vieja.incomeRecordId,
      delayDays: vieja.delayDays,
      status: completa ? (vieja.status === 'pagado_tarde' ? 'pagado_tarde' : 'pagado_a_tiempo') : pagado > 0 ? 'parcial' : vieja.status,
    };
  });
  // Cuotas pagadas que quedaron afuera: no se tiran
  previas.slice(nuevas.length).filter(cuotaConPago).forEach((v) => out.push({ ...v }));
  const total = out.length;
  return out.map((c, i) => ({ ...c, number: i + 1, totalInstallments: total }));
}

/** Diferencia entre lo que suman las cuotas y el total del acuerdo (0 si coinciden o no hay total). */
export function diferenciaConTotal(cuotas: BillingInstallment[], total: number): number {
  if (!total) return 0;
  const suma = cuotas.reduce((s, c) => s + (Number(c.expectedAmount) || 0), 0);
  return Math.round(suma - total);
}
