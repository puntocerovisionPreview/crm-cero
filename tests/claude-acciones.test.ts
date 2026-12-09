import { describe, expect, it } from 'vitest';
import * as A from '../src/claude/acciones';
import type { Project } from '../src/types';
import type { Recurso } from '../src/biblioteca/model';

let n = 0;
const ctx = (extra: Partial<A.Ctx> = {}): A.Ctx => ({ hoy: '2026-12-06', ahora: '2026-12-06T12:00:00.000Z', newId: () => `id${++n}`, ...extra });
const base = (): Project => ({
  id: 'p1', clientName: 'Estudio Bosque', ownerName: 'Lucía', pafClienteId: 'PAF-EJEMPLO-001', serviceType: 'paf',
  pafStartDate: '2026-12-01', pafPortal: { emails: [], hito: 1, resumen: '', enlaces: {} },
  pafTareas: [
    { id: 't1', titulo: 'Completar el Excel de cliente ideal', estado: 'enviada', avisoEn: '2026-12-05T10:00:00Z' },
    { id: 't2', titulo: 'Pasar competidores', estado: 'habilitada', fecha: '2026-12-03' },
    { id: 't3', titulo: 'Darnos acceso a Instagram', estado: 'borrador' },
  ],
} as unknown as Project);

describe('acciones del puente', () => {
  it('busca tareas por número o título', () => {
    expect(A.buscarTarea(base(), '#2').id).toBe('t2');
    expect(A.buscarTarea(base(), 'excel').id).toBe('t1');
    expect(() => A.buscarTarea(base(), 'nada')).toThrow(A.ErrorPuente);
  });

  it('aprobar usa Portal si el estudio tocó Terminé', () => {
    const r = A.tareaAccion(base(), '1', 'aprobar', undefined, ctx());
    const t = r.updates.pafTareas!.find((x) => x.id === 't1')!;
    expect(t.estado).toBe('aprobada');
    expect(t.aprobacion?.canal).toBe('Portal');
  });

  it('mandar, reabrir con motivo y deshacer', () => {
    expect(A.tareaAccion(base(), '3', 'mandar', undefined, ctx()).updates.pafTareas![2].estado).toBe('habilitada');
    expect(() => A.tareaAccion(base(), '1', 'reabrir', '', ctx())).toThrow('motivo');
    const p = base();
    p.pafTareas = A.tareaAccion(p, '1', 'aprobar', 'WhatsApp', ctx()).updates.pafTareas;
    expect(A.tareaAccion(p, '1', 'deshacer', undefined, ctx()).updates.pafTareas![0].estado).toBe('enviada');
  });

  it('tarea nueva: oculta salvo --mandar; las de la CM nunca se mandan', () => {
    expect(A.tareaNueva(base(), { titulo: 'Fotos de obra' }, ctx()).updates.pafTareas!.at(-1)!.estado).toBe('borrador');
    expect(A.tareaNueva(base(), { titulo: 'Fotos', mandar: true }, ctx()).updates.pafTareas!.at(-1)!.estado).toBe('habilitada');
    expect(A.tareaNueva(base(), { titulo: 'Plan', mandar: true, responsable: 'cm' }, ctx()).updates.pafTareas!.at(-1)!.estado).toBe('borrador');
    expect(() => A.tareaNueva(base(), { titulo: 'x', fecha: '6/12' }, ctx())).toThrow('fecha');
  });

  it('primero deja una sola prioritaria', () => {
    const p = base();
    p.pafTareas![0].prioritaria = true;
    const t = A.tareaAccion(p, '2', 'primero', undefined, ctx()).updates.pafTareas!;
    expect(t.filter((x) => x.prioritaria).map((x) => x.id)).toEqual(['t2']);
  });

  it('paso del camino y siguiente', () => {
    const r = A.pasoCambio(base(), 'kit', 'ahora');
    expect(r.updates.pafCamino!.estados!.kit).toBe('ahora');
    expect(() => A.pasoCambio(base(), 'nada', 'hecho')).toThrow('No existe');
  });

  it('dar un recurso para completar crea la tarea; otra vez lo saca', () => {
    const biblio: Recurso[] = [{ id: 'r1', titulo: 'Guía de fotos', url: 'https://drive.google.com/x', area: 'Clientes', etapa: 'P', estado: 'probado', creadoEn: '' }];
    const p = base();
    const r = A.darRecurso(p, 'fotos', 'completar', ctx({ biblio }));
    expect(r.updates.pafTareas!.some((t) => t.recursoId === 'r1' && t.estado === 'habilitada')).toBe(true);
    p.pafTareas = r.updates.pafTareas;
    expect(A.darRecurso(p, 'r1', 'completar', ctx({ biblio })).lineas[0]).toContain('sacás');
  });

  it('aviso fijado desfija los demás; pausa y reanudar', () => {
    const p = base();
    p.pafAnuncios = [{ id: 'a0', texto: 'viejo', publicado: true, fijado: true, creadoEn: '' }];
    const r = A.avisoNuevo(p, 'Nuevo', { fijar: true }, ctx());
    expect(r.updates.pafAnuncios!.filter((a) => a.fijado).length).toBe(1);
    const pa = A.pausar(p, '2027-01-10', ctx());
    expect(pa.updates.pafPortal!.pausa).toEqual({ desde: '2026-12-06', hasta: '2027-01-10' });
    p.pafPortal = pa.updates.pafPortal;
    expect(A.reanudar(p).updates.pafPortal!.pausa).toBeNull();
  });

  it('acuerdos marcan la reunión como hecha', () => {
    const r = A.acuerdo(base(), { acuerdos: 'Nicho: reformas', proximos: 'Kit v02', reunionId: 'm1' }, ctx());
    expect(r.updates.pafResumenes![0].publicado).toBe(true);
    expect(r.reunion).toEqual({ id: 'm1', cambios: { notes: 'Acordamos: Nicho: reformas\nSigue: Kit v02', completed: true } });
  });

  it('reunión sin hora queda propuesta', () => {
    expect(A.reunionNueva(base(), { fecha: '2026-12-10' }, ctx()).meeting.proposed).toBe(true);
    expect(A.reunionNueva(base(), { fecha: '2026-12-10', hora: '11:00' }, ctx()).meeting.time).toBe('11:00');
  });

  it('el tablero dice qué revisar y sugiere', () => {
    const l = A.tablero(base(), ctx()).join('\n');
    expect(l).toContain('Semana 1');
    expect(l).toContain('Dice que terminó (revisar): #1');
    expect(l).toContain('ATRASADA');
    expect(l).toContain('Sugerido: revisar #1');
  });

  it('recordatorio solo con lo que tiene el estudio', () => {
    const t = A.recordatorio(base(), 'https://crm/portal');
    expect(t).toContain('Pasar competidores');
    expect(t).not.toContain('Excel');
  });

  it('accesos: suma, pone primero, saca y respeta los enlaces de antes', () => {
    const p = base();
    p.pafPortal = { ...p.pafPortal!, enlaces: { carpeta: 'https://drive.google.com/drive/folders/x' } } as Project['pafPortal'];
    const r = A.accesoNuevo(p, 'Asana', 'app.asana.com/1/2', { primero: true }, ctx());
    const l = r.updates.pafPortal!.accesos!;
    expect(l[0]).toMatchObject({ nombre: 'Asana', url: 'https://app.asana.com/1/2' });
    expect(l).toHaveLength(2);
    expect(r.lineas[0]).toContain('A un toque');
    p.pafPortal = r.updates.pafPortal;
    expect(() => A.accesoNuevo(p, 'Otra', 'https://app.asana.com/1/2', {}, ctx())).toThrow('ya está');
    expect(A.accesoPrimero(p, '#2').updates.pafPortal!.accesos![0].nombre).not.toBe('Asana');
    expect(A.accesoSacar(p, 'asana').updates.pafPortal!.accesos!.map((a) => a.nombre)).not.toContain('Asana');
    expect(A.listarAccesos(p)[0]).toContain('Asana');
  });

  it('A un toque: todo lo de Drive va junto, su carpeta primero', async () => {
    const { agruparDrive } = await import('../src/portal/model');
    const g = agruparDrive([
      { nombre: 'Para completar', url: 'https://drive.google.com/drive/folders/b' },
      { nombre: 'Asana', url: 'https://app.asana.com/1/2' },
      { nombre: 'Tu carpeta', url: 'https://drive.google.com/drive/folders/a' },
    ], 'https://drive.google.com/drive/folders/a');
    expect(g.drive.map((a) => a.nombre)).toEqual(['Tu carpeta', 'Para completar']);
    expect(g.otros.map((a) => a.nombre)).toEqual(['Asana']);
    const p = base();
    const r = A.accesoNuevo(p, 'Resultados', 'https://drive.google.com/drive/folders/r', {}, ctx());
    expect(r.lineas[0]).toContain('Tu Drive');
  });

  it('mandar sin fecha: le pone una semana de plazo', () => {
    const r = A.tareaAccion(base(), '3', 'mandar', undefined, ctx());
    expect(r.updates.pafTareas![2].fecha).toBe('2026-12-13');
    expect(r.lineas[0]).toContain('13/12');
    const n = A.tareaNueva(base(), { titulo: 'Algo', mandar: true }, ctx());
    expect(n.updates.pafTareas!.slice(-1)[0].fecha).toBe('2026-12-13');
    const cm = A.tareaNueva(base(), { titulo: 'De la CM', mandar: true, responsable: 'cm' }, ctx());
    expect(cm.updates.pafTareas!.slice(-1)[0].fecha).toBeUndefined();
  });

  it('reporte: lo publica, prende la sección y deja el WhatsApp', () => {
    const p = base();
    p.pafPortal = { ...p.pafPortal!, secciones: { reportes: false } } as Project['pafPortal'];
    const r = A.reporteNuevo(p, { hicimos: 'Armamos el diagnóstico\notra cosa', viene: 'El mensaje' }, ctx(), 'https://crm/portal');
    const rep = r.updates.pafReportes![0];
    expect(rep).toMatchObject({ desde: '2026-11-30', hasta: '2026-12-06', publicado: true });
    expect(r.updates.pafPortal!.secciones!.reportes).toBe(true);
    expect(r.whatsapp).toContain('Armamos el diagnóstico');
    expect(r.whatsapp).not.toContain('otra cosa');
    expect(() => A.reporteNuevo(p, { hicimos: '' }, ctx())).toThrow('hicimos');
  });

  it('"Hoy acordamos": la última reunión queda arriba una semana', async () => {
    const { acuerdoReciente } = await import('../src/portal/logros');
    const reuniones = [{ fecha: '2026-11-20', acuerdos: 'Venta', proximosPasos: '' }, { fecha: '2026-12-02', acuerdos: 'Asana', proximosPasos: '' }];
    expect(acuerdoReciente(reuniones, '2026-12-09')?.fecha).toBe('2026-12-02');
    expect(acuerdoReciente(reuniones, '2026-12-10')).toBeNull();
  });
});
