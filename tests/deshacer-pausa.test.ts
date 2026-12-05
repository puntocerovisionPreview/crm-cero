import { describe, expect, it } from 'vitest';
import { applyAvisos, approveTask, buildPafPortal, deshacerAprobacion, emptyPortalDraft, type PafTask } from '../src/portal/model';
import { pedidosDelPaso } from '../src/portal/pedidos';
import { pasoPorId } from '../src/portal/camino';

describe('Aprobada sin querer: volver a mostrársela', () => {
  it('si no había avisado, la vuelve a tener en su portal, sin "requiere ajustes"', () => {
    const t: PafTask = { id: 'a', titulo: 'Subir fotos', estado: 'habilitada', habilitadaEn: '2026-12-01T10:00:00Z' };
    const vuelta = deshacerAprobacion(approveTask(t, 'WhatsApp'));
    expect(vuelta.estado).toBe('habilitada');
    expect(vuelta.aprobacion).toBeUndefined();
    expect(vuelta.motivo).toBeUndefined();
    expect(vuelta.habilitadaEn).toBe('2026-12-01T10:00:00Z');
    expect(Object.values(vuelta).includes(undefined)).toBe(false);
  });

  it('si había avisado "Terminé", vuelve a quedar para revisar', () => {
    const t: PafTask = { id: 'a', titulo: 'Excel', estado: 'enviada', habilitadaEn: '2026-12-01T10:00:00Z', avisoEn: '2026-12-02T10:00:00Z' };
    expect(deshacerAprobacion(approveTask(t, 'Portal')).estado).toBe('enviada');
  });

  it('un aviso viejo no la vuelve a marcar terminada si no lo había', () => {
    const t = deshacerAprobacion(approveTask({ id: 'a', titulo: 'X', estado: 'habilitada', habilitadaEn: '2026-12-03T10:00:00Z' }, 'WhatsApp'));
    expect(applyAvisos([t], [{ id: 'v', tareaId: 'a', email: 'e@x.com', creadoEn: '2026-12-01T10:00:00Z' }])).toBeNull();
  });

  it('en la lista del paso pasa de "Lista" a "La tiene"', () => {
    const paso = pasoPorId('cliente_ideal')!;
    const t: PafTask = { id: 's1', titulo: 'Pasame el logo', estado: 'aprobada', aprobacion: { fecha: '2026-12-05', canal: 'WhatsApp' }, habilitadaEn: '2026-12-04T10:00:00Z' };
    const antes = pedidosDelPaso({ pafTareas: [t] }, paso, [], '2026-12-05', true);
    expect(antes.find((x) => x.tarea?.id === 's1')).toBeUndefined(); // lo listo suelto no ocupa lugar
    const despues = pedidosDelPaso({ pafTareas: [deshacerAprobacion(t)] }, paso, [], '2026-12-05', true);
    expect(despues.find((x) => x.tarea?.id === 's1')!.estado).toBe('la_tiene');
  });
});

describe('Pausa', () => {
  const base = { clienteId: 'PAF-EJEMPLO-001', estudio: 'Estudio Ejemplo' };
  it('sin pausa, el portal no la trae', () => {
    const r = buildPafPortal({ ...base, draft: { ...emptyPortalDraft('a@b.com') } });
    expect('doc' in r && r.doc.pausa).toBeNull();
  });
  it('con pausa, viaja solo la fecha de vuelta', () => {
    const r = buildPafPortal({ ...base, draft: { ...emptyPortalDraft('a@b.com'), pausa: { desde: '2026-12-05', hasta: '2027-01-10' } } });
    expect('doc' in r && r.doc.pausa).toEqual({ hasta: '2027-01-10' });
    const sin = buildPafPortal({ ...base, draft: { ...emptyPortalDraft('a@b.com'), pausa: { desde: '2026-12-05' } } });
    expect('doc' in sin && sin.doc.pausa).toEqual({});
  });
});
