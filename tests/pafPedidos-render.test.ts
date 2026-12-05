import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('../src/portal/store', () => ({ republishIfPublished: () => Promise.resolve() }));
vi.stubGlobal('window', { location: { origin: 'https://crm.test' } });

import { PafPedidos } from '../src/components/PafPedidos';
import { pasoPorId } from '../src/portal/camino';
import { PRESENCIA_TEMAS } from '../src/portal/presencia';
import type { Project } from '../src/types';

const paso = pasoPorId('cliente_ideal')!;
const tema = PRESENCIA_TEMAS.find((t) => t.id === 'cliente_ideal')!;

describe('Lo que le pedís (pantalla)', () => {
  it('lo sin mandar tiene «Mandárselo»; lo aprobado queda plegado y se puede volver a mostrar', () => {
    const project = {
      id: 'p1', clientName: 'Estudio Ejemplo', clientPhone: '1155556666',
      pafTemas: { cliente_ideal: { empezado: '2026-12-01' } },
      pafTareas: [
        { id: 't1', titulo: tema.tareas[0].titulo, tema: 'cliente_ideal', estado: 'aprobada', aprobacion: { fecha: '2026-12-05', canal: 'WhatsApp' } },
        { id: 't2', titulo: 'Pasame el logo', estado: 'enviada', avisoEn: '2026-12-05T10:00:00Z' },
        { id: 't3', titulo: 'Fotos de Belgrano', estado: 'habilitada', fecha: '2026-12-01' },
      ],
    } as unknown as Project;
    const html = renderToStaticMarkup(React.createElement(PafPedidos, { project, meetings: [], onUpdateProject: () => undefined, paso, biblio: [], esAhora: true }));
    expect(html).toContain('Dice que terminó');
    expect(html).toContain('Está bien, aprobar');
    expect(html).toContain('Atrasada');
    expect(html).toContain('Recordárselo');
    expect(html).toContain('Ver 1 lista');
    expect(html.indexOf('Pasame el logo')).toBeLessThan(html.indexOf('Fotos de Belgrano'));
  });
});
