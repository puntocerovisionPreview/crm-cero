import { describe, expect, it } from 'vitest';
import { mesesDelPrograma, temasParaEmpezar } from '../src/portal/presenciaAuto';
import { faseDelTema, temasDelAlcance } from '../src/portal/presencia';
import { calculateProjectTimeline } from '../src/utils/projectTimeline';

describe('panel del cliente con libertad', () => {
  it('los meses se cuentan desde que arrancó, no por mes del calendario', () => {
    const m = mesesDelPrograma('2026-12-02', '2026-12-03');
    expect(m[0]).toEqual({ n: 1, desde: '2026-12-02', hasta: '2027-01-01' });
    expect(m).toHaveLength(3);
    expect(m[2].desde).toBe('2027-02-02');
  });

  it('un 31 no se pasa de mes', () => {
    const m = mesesDelPrograma('2026-01-31', '2026-01-31');
    expect(m[1].desde).toBe('2026-02-28');
  });

  it('un cliente que arrancó el 2/12 está en el mes 1 aunque haya tenido reuniones de venta en octubre', () => {
    const t = calculateProjectTimeline({ serviceType: 'paf', projectType: 'paf_pro', startDate: '2026-10-29', pafStartDate: '2026-12-02' } as any, '2026-12-03');
    expect(t.currentMonthNumber).toBe(1);
  });

  it('un tema que no aplica no se pide ni queda pendiente', () => {
    const [tema] = temasDelAlcance([], 'presencia');
    expect(faseDelTema(tema, { omitido: true }, [])).toBe('completo');
    const p = { id: 'p', clientName: 'X', pafStartDate: '2026-01-01', pafTemas: { [tema.id]: { omitido: true } } } as any;
    expect(temasParaEmpezar(p, '2026-12-01').some((t) => t.id === tema.id)).toBe(false);
  });
});
