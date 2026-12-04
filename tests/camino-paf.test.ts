import { describe, expect, it } from 'vitest';
import {
  PASOS_CAMINO, avanzarCamino, cambiarExtra, clientesConRecurso, estadosDelCamino, habilitarRecurso, modoDeRecurso,
  pasoAhora, pasosSiguientes, ponerEstado, recursosDelPaso, sumarExtra,
} from '../src/portal/camino';
import type { Recurso } from '../src/biblioteca/model';

const adrede = {
  pafDrive: { carpetaCompartida: 'https://drive.google.com/drive/folders/x' },
  pafResumenes: [{}],
  pafAlcance: ['contenido' as const],
  pafEtapasContratadas: ['adquisicion' as const],
};

const recurso = (p: Partial<Recurso>): Recurso => ({
  id: 'r1', titulo: 'Excel corto de cliente ideal', url: 'https://docs.google.com/spreadsheets/d/abc', area: 'Método', etapa: 'P', hito: 2, estado: 'probado', creadoEn: '2026-12-01T00:00:00Z', ...p,
});

describe('El camino de PAF', () => {
  it('tiene 15 pasos numerados en orden P, A y F', () => {
    expect(PASOS_CAMINO).toHaveLength(15);
    expect(PASOS_CAMINO.map((p) => p.n)).toEqual([...Array(15)].map((_, i) => i + 1));
    expect(PASOS_CAMINO.map((p) => p.etapa).join('')).toBe('PPPPPPPPPPAAAFF');
  });

  it('supone lo obvio: alta y onboarding hechos, Google y web no van, Conversión no contratada', () => {
    const e = estadosDelCamino(adrede);
    expect(e.alta).toBe('hecho');
    expect(e.onboarding).toBe('hecho');
    expect(e.cliente_ideal).toBe('ahora');
    expect(e.google).toBe('no');
    expect(e.web).toBe('no');
    expect(e.a_preparar).toBe('despues');
    expect(e.f_consultas).toBe('no');
    expect(pasoAhora(adrede)?.titulo).toBe('Cliente ideal');
  });

  it('un cliente recién creado arranca en el alta', () => {
    expect(pasoAhora({})?.id).toBe('alta');
  });

  it('lo que marca Juan gana, y nunca hay dos pasos en Ahora', () => {
    const camino = ponerEstado(adrede, 'mensaje', 'ahora');
    const e = estadosDelCamino({ ...adrede, pafCamino: camino });
    expect(e.mensaje).toBe('ahora');
    expect(e.cliente_ideal).toBe('despues');
    expect(Object.values(e).filter((x) => x === 'ahora')).toHaveLength(1);
    const web = estadosDelCamino({ ...adrede, pafCamino: ponerEstado(adrede, 'web', 'despues') });
    expect(web.web).toBe('despues');
  });

  it('"Listo, pasar al siguiente" salta los que no van', () => {
    let p: typeof adrede & { pafCamino?: ReturnType<typeof avanzarCamino>['camino'] } = { ...adrede, pafCamino: ponerEstado(adrede, 'instagram', 'ahora') };
    const r = avanzarCamino(p);
    expect(r.siguiente?.id).toBe('cierre');
    p = { ...p, pafCamino: r.camino };
    expect(estadosDelCamino(p).instagram).toBe('hecho');
    expect(pasoAhora(p)?.id).toBe('cierre');
    expect(pasosSiguientes(p).map((x) => x.id)).toEqual(['a_preparar', 'a_prender', 'a_reporte']);
  });

  it('suma, tilda y borra tareas sueltas entre pasos', () => {
    let c = sumarExtra(undefined, 'onboarding', '  Revisar Meta Business  ', 'x1');
    expect(c.extras?.onboarding).toEqual([{ id: 'x1', texto: 'Revisar Meta Business' }]);
    expect(sumarExtra(c, 'onboarding', '   ', 'x2')).toBe(c);
    c = cambiarExtra(c, 'onboarding', 'x1', 'tildar');
    expect(c.extras?.onboarding?.[0].hecha).toBe(true);
    c = cambiarExtra(c, 'onboarding', 'x1', 'borrar');
    expect(c.extras?.onboarding).toBeUndefined();
  });

  it('cada paso trae los recursos de su hito o de su etapa', () => {
    const items = [recurso({}), recurso({ id: 'r2', hito: 1 }), recurso({ id: 'r3', hito: undefined }), recurso({ id: 'r4', etapa: 'A', hito: undefined }), recurso({ id: 'r5', estado: 'archivado' })];
    const paso3 = PASOS_CAMINO.find((p) => p.id === 'cliente_ideal')!;
    expect(recursosDelPaso(items, paso3).map((r) => r.id)).toEqual(['r1', 'r3']);
    const pauta = PASOS_CAMINO.find((p) => p.id === 'a_preparar')!;
    expect(recursosDelPaso(items, pauta).map((r) => r.id)).toEqual(['r4']);
  });
});

describe('Habilitar desde la Biblioteca', () => {
  const opts = { id: 'n1', ahora: '2026-12-03T12:00:00Z', tema: 'cliente_ideal' as const };

  it('para completar: crea una tarea habilitada con el link', () => {
    const r = habilitarRecurso({}, recurso({}), 'completar', opts);
    expect(r.pafTareas).toEqual([{ id: 'n1', titulo: 'Excel corto de cliente ideal', link: 'https://docs.google.com/spreadsheets/d/abc', estado: 'habilitada', habilitadaEn: opts.ahora, recursoId: 'r1', tema: 'cliente_ideal' }]);
    expect(modoDeRecurso(r, 'r1')).toBe('completar');
  });

  it('para ver: crea un bloque visible; si cambia de modo, saca el anterior', () => {
    const conTarea = habilitarRecurso({}, recurso({}), 'completar', opts);
    const r = habilitarRecurso(conTarea, recurso({ textoPortal: 'Miralo antes del miércoles' }), 'ver', { ...opts, id: 'n2', grupo: 'Para esta etapa' });
    expect(r.pafTareas).toEqual([]);
    expect(r.pafBloques?.[0]).toMatchObject({ id: 'n2', tipo: 'archivo', recursoId: 'r1', visible: true, texto: 'Miralo antes del miércoles', grupo: 'Para esta etapa' });
    expect(modoDeRecurso(r, 'r1')).toBe('ver');
  });

  it('tocar el mismo modo otra vez lo saca', () => {
    const una = habilitarRecurso({}, recurso({}), 'ver', opts);
    const dos = habilitarRecurso(una, recurso({}), 'ver', opts);
    expect(dos.pafBloques).toEqual([]);
    expect(modoDeRecurso(dos, 'r1')).toBeNull();
  });

  it('no deja pasar links que no son https', () => {
    expect(() => habilitarRecurso({}, recurso({ url: 'http://x.com' }), 'ver', opts)).toThrow(/https/);
  });

  it('la Biblioteca sabe qué clientes tienen cada recurso', () => {
    const projects = [
      { clientName: 'Adrede', pafTareas: [{ recursoId: 'r1' }] },
      { clientName: 'Remodelante', pafBloques: [{ recursoId: 'r1' }] },
      { clientName: 'Viejo', archived: true, pafBloques: [{ recursoId: 'r1' }] },
      { clientName: 'Otro' },
    ];
    expect(clientesConRecurso(projects, { id: 'r1', url: '' })).toEqual(['Adrede', 'Remodelante']);
  });
});

describe('Lo habilitado desde la Biblioteca no mueve el camino', () => {
  it('una tarea con recursoId no vuelve atrás el paso del Excel', () => {
    const p = {
      pafAlcance: [], pafDrive: { carpeta: 'x' }, pafResumenes: [{}],
      pafTareas: [
        { id: 'a', titulo: 'Excel', estado: 'enviada', tema: 'cliente_ideal' },
        { id: 'b', titulo: 'Competidores', estado: 'habilitada', tema: 'cliente_ideal', recursoId: 'r1' },
      ],
    } as never;
    expect(pasoAhora(p)?.id).toBe('kit');
  });
});
