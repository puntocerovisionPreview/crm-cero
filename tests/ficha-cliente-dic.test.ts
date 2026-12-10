import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BillingInstallment } from '../src/types';
import { diferenciaConTotal, hayCuotasConPago, rearmarConservandoPagos, rutaCobroDeCuota } from '../src/utils/cobrosFicha';
import { crearGuardadoDiferido, esCampoDeTexto } from '../src/portal/guardadoDiferido';
import { avancePaf, ultimoContacto } from '../src/utils/fichaCliente';
import { estadoCliente } from '../src/components/ProximaAccionCard';
import { generateAgreementInstallments } from '../src/utils/paymentPlans';
import { parseRoute } from '../src/utils/router';

const cuota = (p: Partial<BillingInstallment>): BillingInstallment => ({
  id: 'c1', number: 1, title: 'Cuota 1', dueDate: '2026-12-10', expectedAmount: 500, currency: 'USD', actualPaidAmount: 0, status: 'pendiente', ...p,
});

describe('Registrar pago de esta cuota', () => {
  it('lleva la cuota, lo que falta y su nombre a la pantalla de pago', () => {
    const ruta = rutaCobroDeCuota('p1', cuota({ id: 'inst_9', title: 'Anticipo (50%)', expectedAmount: 500, actualPaidAmount: 200 }));
    const [path, search] = ruta.split('?');
    expect(path).toBe('/clientes/p1/cobro/nuevo');
    const q = parseRoute(path, `?${search}`).query;
    expect(q.cuotaId).toBe('inst_9');
    expect(q.monto).toBe('300');
    expect(q.titulo).toBe('Anticipo (50%)');
  });

  it('si la cuota ya está paga no manda monto', () => {
    expect(rutaCobroDeCuota('p1', cuota({ actualPaidAmount: 500 }))).not.toContain('monto=');
  });
});

describe('Editor del acuerdo: rearmar cuotas sin perder lo cobrado', () => {
  const previas = [
    cuota({ id: 'a1', number: 1, actualPaidAmount: 500, status: 'pagado_a_tiempo', paidAt: '2026-11-10', incomeRecordId: 'inc1' }),
    cuota({ id: 'a2', number: 2, actualPaidAmount: 200, status: 'parcial' }),
    cuota({ id: 'a3', number: 3 }),
  ];

  it('con 6 cuotas arma 6 (no las 3 de antes) y conserva lo pagado por número', () => {
    const nuevas = generateAgreementInstallments({ type: 'cuotas', totalAmount: 1800, currency: 'USD', startDate: '2026-11-10', installmentsCount: 6 });
    const r = rearmarConservandoPagos(previas, nuevas);
    expect(r).toHaveLength(6);
    expect(r[0]).toMatchObject({ id: 'a1', actualPaidAmount: 500, paidAt: '2026-11-10', incomeRecordId: 'inc1', status: 'pagado_a_tiempo' });
    expect(r[1]).toMatchObject({ id: 'a2', actualPaidAmount: 200, status: 'parcial' });
    expect(r[2].actualPaidAmount).toBe(0);
    expect(r.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.every((c) => c.totalInstallments === 6)).toBe(true);
  });

  it('si la lista nueva es más corta, la cuota cobrada no se tira', () => {
    const unico = generateAgreementInstallments({ type: 'unico', totalAmount: 1500, currency: 'USD', startDate: '2026-11-10' });
    const r = rearmarConservandoPagos(previas, unico);
    expect(r).toHaveLength(2);
    expect(r[1]).toMatchObject({ id: 'a2', actualPaidAmount: 200 });
    expect(r.reduce((s, c) => s + c.actualPaidAmount, 0)).toBe(700);
  });

  it('sabe si hay algo cobrado y si las cuotas no suman el total', () => {
    expect(hayCuotasConPago(previas)).toBe(true);
    expect(hayCuotasConPago([cuota({})])).toBe(false);
    expect(diferenciaConTotal(previas, 1500)).toBe(0);
    expect(diferenciaConTotal(previas, 1000)).toBe(500);
    expect(diferenciaConTotal(previas, 0)).toBe(0);
  });
});

describe('Portal: guardado y publicación diferidos', () => {
  afterEach(() => vi.useRealTimers());
  const armar = (escribiendo: boolean, publicado = true) => {
    let hayCambio = false;
    const guardar = vi.fn(() => { const c = hayCambio; hayCambio = false; return c; });
    const publicar = vi.fn();
    const g = crearGuardadoDiferido({ guardar, publicar, puedePublicar: () => publicado, escribiendo: () => escribiendo, espera: 2000 });
    return { g, guardar, publicar, cambiar: () => { hayCambio = true; g.cambio(); } };
  };

  it('mientras escribe guarda a los 2 s pero no publica hasta salir del campo', () => {
    vi.useFakeTimers();
    const { g, guardar, publicar, cambiar } = armar(true);
    cambiar(); vi.advanceTimersByTime(800); cambiar(); vi.advanceTimersByTime(800); cambiar();
    expect(guardar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(publicar).not.toHaveBeenCalled();
    g.salirDelCampo();
    expect(publicar).toHaveBeenCalledTimes(1);
    g.salirDelCampo();
    expect(publicar).toHaveBeenCalledTimes(1);
  });

  it('un cambio que no es de texto (un interruptor) se publica a los 2 s', () => {
    vi.useFakeTimers();
    const { publicar, cambiar } = armar(false);
    cambiar();
    vi.advanceTimersByTime(1999);
    expect(publicar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(publicar).toHaveBeenCalledTimes(1);
  });

  it('nunca espera menos de 1,5 s y, sin portal publicado, solo guarda', () => {
    vi.useFakeTimers();
    let hay = true;
    const guardar = vi.fn(() => { const c = hay; hay = false; return c; });
    const publicar = vi.fn();
    const g = crearGuardadoDiferido({ guardar, publicar, puedePublicar: () => false, escribiendo: () => false, espera: 100 });
    g.cambio();
    vi.advanceTimersByTime(1000);
    expect(guardar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(guardar).toHaveBeenCalledTimes(1);
    g.cerrar();
    expect(publicar).not.toHaveBeenCalled();
  });

  it('al cerrar la ficha guarda y publica lo pendiente', () => {
    vi.useFakeTimers();
    const { g, guardar, publicar, cambiar } = armar(true);
    cambiar();
    g.cerrar();
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(publicar).toHaveBeenCalledTimes(1);
  });

  it('reconoce los campos de texto', () => {
    expect(esCampoDeTexto({ tagName: 'TEXTAREA' })).toBe(true);
    expect(esCampoDeTexto({ tagName: 'INPUT', type: 'text' })).toBe(true);
    expect(esCampoDeTexto({ tagName: 'INPUT', type: 'checkbox' })).toBe(false);
    expect(esCampoDeTexto({ tagName: 'INPUT', type: 'color' })).toBe(false);
    expect(esCampoDeTexto({ tagName: 'BUTTON' })).toBe(false);
    expect(esCampoDeTexto(null)).toBe(false);
  });
});

describe('Ficha: contacto real y un solo avance PAF', () => {
  const p = { id: 'p1', clientName: 'Adrede', lastContactDate: undefined as string | undefined };
  it('el contacto sale de la última reunión o de la fecha anotada, no está fijo', () => {
    expect(ultimoContacto(p, [], '2026-12-09')).toMatchObject({ fecha: null, tono: 'sin_dato', texto: 'Sin contacto registrado' });
    const r = ultimoContacto(p, [{ projectId: 'p1', date: '2026-11-27' }, { projectId: 'p1', date: '2026-12-20' }, { projectId: 'otro', date: '2026-12-08' }], '2026-12-09');
    expect(r).toMatchObject({ fecha: '2026-11-27', dias: 12, texto: 'Último contacto hace 12 días', tono: 'ok' });
    expect(ultimoContacto({ ...p, lastContactDate: '2026-12-08' }, [{ projectId: 'p1', date: '2026-10-01' }], '2026-12-09').texto).toBe('Último contacto: ayer');
    expect(ultimoContacto(p, [{ projectId: 'p1', date: '2026-10-01' }], '2026-12-09').tono).toBe('riesgo');
  });

  it('el avance es el paso del Camino, el mismo en la ficha y en la lista', () => {
    const a = avancePaf({ pafDrive: { carpetaCompartida: 'x' }, pafResumenes: [{}] });
    expect(a.total).toBe(15);
    expect(a.label).toMatch(/^Paso \d+ de 15 · /);
  });
});

describe('Lista de clientes: un PAF puede quedar "Esperando" o "Trabado"', () => {
  const hoy = '2026-12-09';
  it('si todo lo abierto es del estudio, está esperando', () => {
    expect(estadoCliente({ pafTareas: [{ id: 't', titulo: 'Excel', estado: 'habilitada' }] }, hoy)).toBe('esperando');
  });
  it('si hay algo nuestro (entrega por preparar o tarea de Juan), me necesita', () => {
    expect(estadoCliente({ pafTareas: [{ id: 't', titulo: 'Excel', estado: 'habilitada' }], pafEntregas: [{ id: 'e', titulo: 'Kit', publicada: false }] }, hoy)).toBe('mi_accion');
    expect(estadoCliente({ pafTareas: [{ id: 't', titulo: 'Meta', estado: 'habilitada', responsable: 'cero' }] }, hoy)).toBe('mi_accion');
  });
  it('"Está trabado" gana sobre todo', () => {
    expect(estadoCliente({ pafTareas: [{ id: 't', titulo: 'Excel', estado: 'enviada' }], proximaAccion: { texto: 'Trabado', responsable: 'yo', bloqueado: true, actualizada: '' } }, hoy)).toBe('bloqueado');
  });
  it('sin nada abierto, no tiene acción', () => {
    expect(estadoCliente({ pafTareas: [] }, hoy)).toBe('sin_accion');
  });
});

import { borrarCronometro, formatoCronometro, guardarCronometro, leerCronometro, segundosDesde } from '../src/utils/cronometro';

describe('Cronómetro de Horas: no se pierde al cambiar de pestaña', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
  it('guarda el inicio por cliente y lo vuelve a leer', () => {
    const s = mem();
    guardarCronometro('p1', { inicio: 1000, desc: 'Kit' }, s);
    expect(leerCronometro('p1', s)).toEqual({ inicio: 1000, desc: 'Kit' });
    expect(leerCronometro('p2', s)).toBeNull();
    borrarCronometro('p1', s);
    expect(leerCronometro('p1', s)).toBeNull();
  });
  it('cuenta desde el inicio guardado', () => {
    expect(segundosDesde(1000, 1000 + 95_500)).toBe(95);
    expect(formatoCronometro(95)).toBe('01:35');
    expect(formatoCronometro(3725)).toBe('1:02:05');
  });
});
