import { describe, expect, it } from 'vitest';
import { pedidosDelPaso } from '../src/portal/pedidos';
import { pasoPorId } from '../src/portal/camino';
import { PRESENCIA_TEMAS } from '../src/portal/presencia';

describe('paso 7: Contenido e Instagram', () => {
  it('ofrece los pedidos del tema Contenido además de los de Instagram', () => {
    const paso = pasoPorId('instagram')!;
    const r = pedidosDelPaso({ pafTareas: [] } as any, paso, [], '2026-12-09');
    const contenido = PRESENCIA_TEMAS.find((t) => t.id === 'contenido')!.tareas.map((t) => t.titulo);
    const instagram = PRESENCIA_TEMAS.find((t) => t.id === 'instagram')!.tareas.map((t) => t.titulo);
    const titulos = r.map((x) => x.titulo);
    for (const t of [...contenido, ...instagram]) expect(titulos).toContain(t);
  });
});
