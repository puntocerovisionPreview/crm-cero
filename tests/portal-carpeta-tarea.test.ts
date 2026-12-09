import { describe, expect, it } from 'vitest';
import { buildPafPortal, emptyPortalDraft } from '../src/portal/model';

// Bug visto en el análisis del 09/12: el portal publicado perdía la carpeta de cada tarea
// y todos los botones de subir abrían Materiales › Proyectos.
describe('el portal publicado guarda la carpeta de cada tarea', () => {
  it('una tarea de Registro de obra sube a Registro de obra', () => {
    const r = buildPafPortal({
      clienteId: 'PAF-EJEMPLO-001', estudio: 'Estudio Ejemplo', draft: { ...emptyPortalDraft('a@b.com') },
      tareas: [{ id: 't1', titulo: 'Fotos de obra', estado: 'habilitada', pideArchivos: true, carpeta: 'registro' } as any],
    });
    if (!('doc' in r) || !r.doc) throw new Error('no publicó');
    expect(r.doc.tareas[0]).toMatchObject({ id: 't1', pideArchivos: true, carpeta: 'registro' });
  });
});
