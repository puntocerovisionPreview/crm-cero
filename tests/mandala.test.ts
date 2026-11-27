import { describe, expect, it } from 'vitest';
import {
  addTarea,
  avancePilar,
  cloneSeed,
  diana,
  excesoAnillo,
  normalizeMandala,
  pilarDeHoyId,
  removeTarea,
  setPilarDeHoy,
  toggleTarea,
  updateCasilla,
} from '../src/mandala/core';
import { parseRoute } from '../src/utils/router';
import { sectorForPath } from '../src/utils/sectors';

describe('Mandala (Mi día → Objetivos)', () => {
  it('la semilla tiene 8 pilares de 8 casillas, con ids únicos', () => {
    const m = cloneSeed();
    expect(m.pilares).toHaveLength(8);
    m.pilares.forEach((p) => expect(p.casillas).toHaveLength(8));
    const ids = m.pilares.flatMap((p) => p.casillas.map((c) => c.id));
    expect(new Set(ids).size).toBe(64);
  });

  it('la Diana de la semilla respeta 3 para hoy y 6 para la semana', () => {
    const m = cloneSeed();
    const d = diana(m);
    expect(d.hoy).toHaveLength(3);
    expect(d.semana).toHaveLength(6);
    expect(excesoAnillo(m, 'hoy')).toBe(0);
  });

  it('agregar, tildar y borrar tareas sin tocar el original', () => {
    const m0 = cloneSeed();
    const p = m0.pilares.find((x) => x.id === 'sistemas')!;
    const c = p.casillas[0];
    const m1 = addTarea(m0, p.id, c.id, '  Ordenar el menú  ', 'hoy');
    expect(m0.pilares.find((x) => x.id === 'sistemas')!.casillas[0].tareas).toHaveLength(0);
    const c1 = m1.pilares.find((x) => x.id === 'sistemas')!.casillas[0];
    expect(c1.tareas[0]).toMatchObject({ texto: 'Ordenar el menú', hecha: false, anillo: 'hoy' });
    expect(c1.estado).toBe('en_curso');
    expect(addTarea(m1, p.id, c.id, '   ')).toBe(m1);

    const m2 = toggleTarea(m1, p.id, c.id, c1.tareas[0].id);
    expect(avancePilar(m2.pilares.find((x) => x.id === 'sistemas')!)).toEqual({ hechas: 1, total: 2, pct: 50 });
    const m3 = removeTarea(m2, p.id, c.id, c1.tareas[0].id);
    expect(m3.pilares.find((x) => x.id === 'sistemas')!.casillas[0].tareas).toHaveLength(0);
  });

  it('avisa cuando hoy tiene más de 3 pendientes', () => {
    let m = cloneSeed();
    m = addTarea(m, 'equipo', 'equipo-2', 'Una más', 'hoy');
    expect(excesoAnillo(m, 'hoy')).toBe(1);
    expect(excesoAnillo(m, 'mes')).toBe(0);
  });

  it('el pilar de hoy vale solo el día en que se eligió', () => {
    const m = setPilarDeHoy(cloneSeed(), 'oferta', '2026-12-01');
    expect(pilarDeHoyId(m, '2026-12-01')).toBe('oferta');
    expect(pilarDeHoyId(m, '2026-12-02')).toBeNull();
  });

  it('normaliza documentos vacíos o a medias', () => {
    expect(normalizeMandala(null).pilares).toHaveLength(8);
    const parcial = normalizeMandala({ objetivo: 'X', pilares: [{ id: 'marca', nombre: 'Marca', color: '#fff', casillas: [] }] as any });
    expect(parcial.objetivo).toBe('X');
    expect(parcial.pilares[0].nombre).toBe('Marca');
    expect(parcial.pilares[0].casillas).toHaveLength(8);
    expect(parcial.pilares[7].casillas).toHaveLength(8);
    const editado = updateCasilla(parcial, 'marca', 'marca-1', { estado: 'a_definir', listoCuando: '3 posts por semana' });
    expect(editado.pilares[0].casillas[0]).toMatchObject({ estado: 'a_definir', listoCuando: '3 posts por semana' });
  });

  it('la ruta /objetivos existe y vive en Mi día', () => {
    expect(parseRoute('/objetivos').name).toBe('objetivos');
    expect(parseRoute('/mandala').path).toBe('/objetivos');
    expect(sectorForPath('/objetivos')?.key).toBe('dia');
  });
});
