import { describe, expect, it } from 'vitest';
import { avisoPedido, estadoDeTarea, mandarPedido, pedidosDelPaso, sacarPedido } from '../src/portal/pedidos';
import { pasoPorId } from '../src/portal/camino';
import type { Recurso } from '../src/biblioteca/model';
import type { PafTask } from '../src/portal/model';

const paso = pasoPorId('cliente_ideal')!;
const biblio: Recurso[] = [
  { id: 'r-ci', titulo: 'Excel de cliente ideal', url: 'https://docs.google.com/spreadsheets/d/a', area: 'Método', etapa: 'P', hito: 2, estado: 'probado', creadoEn: '2026-12-03' },
  { id: 'r-comp', titulo: 'Excel de competidores (opcional)', url: 'https://docs.google.com/spreadsheets/d/b', area: 'Método', etapa: 'P', hito: 2, estado: 'borrador', creadoEn: '2026-12-03' },
  { id: 'r-int', titulo: 'Guía interna: Meta', url: 'https://docs.google.com/document/d/c', area: 'Herramientas', etapa: 'P', hito: 2, estado: 'borrador', creadoEn: '2026-12-03' },
] as Recurso[];
let n = 0;
const opts = { ahora: '2026-12-05T10:00:00.000Z', hoy: '2026-12-05', newId: () => `id${++n}` };

describe('Lo que le pedís en el paso', () => {
  it('sin nada cargado: el Excel del método y el de competidores, sin mandar; nada interno ni repetido', () => {
    const lista = pedidosDelPaso({}, paso, biblio, '2026-12-05');
    expect(lista.map((x) => x.titulo)).toEqual(['Completar el Excel de cliente ideal (versión corta, unos 30 minutos)', 'Excel de competidores (opcional)']);
    expect(lista.every((x) => x.estado === 'sin_mandar')).toBe(true);
  });

  it('Mandárselo arranca el tema y deja visible solo esa tarea', () => {
    const [excel] = pedidosDelPaso({}, paso, biblio, '2026-12-05');
    const cambios = mandarPedido({ pafDrive: { excelClienteIdeal: 'https://docs.google.com/spreadsheets/d/suyo' } }, excel, paso, opts);
    expect(cambios.pafTemas?.cliente_ideal?.empezado).toBe('2026-12-05');
    const t = cambios.pafTareas!.find((x) => x.tema === 'cliente_ideal')!;
    expect(t.estado).toBe('habilitada');
    expect(cambios.pafEntregas?.[0].titulo).toBe('Kit de cliente ideal, nicho y oferta');
    const despues = pedidosDelPaso({ ...cambios }, paso, biblio, '2026-12-05');
    expect(despues.find((x) => x.origen === 'metodo')!.estado).toBe('la_tiene');
  });

  it('el Excel de la Biblioteca va como tarea con Terminé, y se puede sacar', () => {
    const comp = pedidosDelPaso({}, paso, biblio, '2026-12-05').find((x) => x.recurso)!;
    expect(comp.modo).toBe('completar');
    const cambios = mandarPedido({}, comp, paso, opts);
    const p = { pafTareas: cambios.pafTareas };
    const ahora = pedidosDelPaso(p, paso, biblio, '2026-12-05').find((x) => x.recurso)!;
    expect(ahora.estado).toBe('la_tiene');
    expect(sacarPedido(p, ahora, opts).pafTareas).toEqual([]);
  });

  it('lo que avisó que terminó va primero; lo vencido se marca', () => {
    const tareas = [
      { id: 'a', titulo: 'Completar el Excel de cliente ideal (versión corta, unos 30 minutos)', tema: 'cliente_ideal', estado: 'habilitada', fecha: '2026-12-01' },
      { id: 'b', titulo: 'Pasar fotos', estado: 'enviada' },
    ] as PafTask[];
    const lista = pedidosDelPaso({ pafTareas: tareas, pafTemas: { cliente_ideal: { empezado: '2026-12-01' } } }, paso, [], '2026-12-05', true);
    expect(lista[0].titulo).toBe('Pasar fotos');
    expect(lista[0].estado).toBe('termino');
    expect(lista[1].atrasada).toBe(true);
  });

  it('el Kit no repite el Excel', () => {
    expect(pedidosDelPaso({}, pasoPorId('kit')!, biblio, '2026-12-05')).toEqual([]);
  });

  it('nombres simples y aviso por WhatsApp', () => {
    expect(estadoDeTarea({ estado: 'enviada' })).toBe('termino');
    expect(avisoPedido('Lucía', [{ titulo: 'El Excel' }], 'https://x/portal')).toContain('Terminé');
  });
});
