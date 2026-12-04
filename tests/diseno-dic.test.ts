import { describe, expect, it } from 'vitest';
import { carrilesDe } from '../src/components/PafCarriles';
import { tipoDeRecurso } from '../src/biblioteca/tipos';
import type { Project } from '../src/types';

const base = { id: 'p1', clientName: 'Estudio', serviceType: 'paf' } as unknown as Project;

describe('Quién mueve (las tres columnas)', () => {
  it('reparte tareas entre el estudio, nosotros y lo listo', () => {
    const p = {
      ...base,
      pafTareas: [
        { id: 'a', titulo: 'Excel', estado: 'habilitada', fecha: '2026-12-01' },
        { id: 'b', titulo: 'Kit', estado: 'habilitada', responsable: 'cero' },
        { id: 'c', titulo: 'Competidores', estado: 'enviada' },
        { id: 'd', titulo: 'Accesos', estado: 'aprobada', aprobacion: { fecha: '2026-11-30' } },
      ],
    } as unknown as Project;
    const c = carrilesDe(p, '2026-12-04');
    expect(c.estudio.map((x) => x.id)).toEqual(['a']);
    expect(c.estudio[0].tono).toBe('vencido');
    expect(c.nos.map((x) => x.id)).toEqual(['c', 'b']);
    expect(c.nos[0].meta).toBe('para revisar');
    expect(c.listo.map((x) => x.id)).toEqual(['d']);
  });

  it('sin tareas, todo vacío', () => {
    const c = carrilesDe(base, '2026-12-04');
    expect(c.estudio).toEqual([]);
    expect(c.listo).toEqual([]);
  });
});

describe('Tipo de recurso por el link', () => {
  it('reconoce Excel, video y guía', () => {
    expect(tipoDeRecurso({ url: 'https://docs.google.com/spreadsheets/d/x', titulo: 'Cliente ideal' })).toBe('Excel');
    expect(tipoDeRecurso({ url: 'https://www.loom.com/share/x', titulo: 'Acceso' })).toBe('Video');
    expect(tipoDeRecurso({ url: 'https://docs.google.com/document/d/x', titulo: 'Guía de fotos' })).toBe('Guía');
    expect(tipoDeRecurso({ url: 'https://ejemplo.com', titulo: 'Web' })).toBe('Link');
  });
});

describe('Biblioteca: lo interno no va al cliente', () => {
  it('reconoce guías internas', async () => {
    const { esInterno } = await import('../src/biblioteca/model');
    expect(esInterno({ titulo: 'Guía interna: carga y prueba de Meta Business Agent' })).toBe(true);
    expect(esInterno({ titulo: 'Excel de cliente ideal', descripcion: 'Modelo de la carpeta del cliente.' })).toBe(false);
  });
});
