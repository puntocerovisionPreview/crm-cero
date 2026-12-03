import { describe, expect, it } from 'vitest';
import { embedUrl, publicAnnouncements } from '../src/portal/model';
import { ultimoDelPortal } from '../src/portal/ultimo';
import { accesosDeCliente, filtrarRecursos, limpiarSemana, lunesDe, recursosParaHito, semanaVieja, validarRecurso, type Recurso } from '../src/biblioteca/model';
import { parseRoute } from '../src/utils/router';
import { sectorForPath } from '../src/utils/sectors';
import type { Project } from '../src/types';

describe('Portal libre: videos adentro del portal', () => {
  it('reconoce YouTube, youtu.be, Shorts, Loom, Vimeo y archivos de Drive', () => {
    expect(embedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(embedUrl('https://youtu.be/dQw4w9WgXcQ?t=3')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(embedUrl('https://youtube.com/shorts/abcdef12345')).toBe('https://www.youtube-nocookie.com/embed/abcdef12345');
    expect(embedUrl('https://www.loom.com/share/0123456789abcdef')).toBe('https://www.loom.com/embed/0123456789abcdef');
    expect(embedUrl('https://vimeo.com/123456789')).toBe('https://player.vimeo.com/video/123456789');
    expect(embedUrl('https://drive.google.com/file/d/1AbCdEfGhIjK/view?usp=sharing')).toBe('https://drive.google.com/file/d/1AbCdEfGhIjK/preview');
  });

  it('lo demás no se embebe: carpetas de Drive, webs, http y basura', () => {
    expect(embedUrl('https://drive.google.com/drive/folders/1AbCdEfGhIjK')).toBeNull();
    expect(embedUrl('https://cero.com.ar/guia')).toBeNull();
    expect(embedUrl('http://youtu.be/dQw4w9WgXcQ')).toBeNull();
    expect(embedUrl('javascript:alert(1)')).toBeNull();
    expect(embedUrl('https://youtube.com/watch?v=<script>')).toBeNull();
  });

  it('el anuncio publicado lleva el video y aparece como mensaje en Lo último', () => {
    const [a] = publicAnnouncements([{ id: 'a1', texto: 'Mirá cómo darnos acceso', link: 'https://www.loom.com/share/0123456789abcdef', publicado: true, creadoEn: '2026-12-03T10:00:00Z' }]);
    expect(a.embed).toBe('https://www.loom.com/embed/0123456789abcdef');
    const [it] = ultimoDelPortal({ anuncios: [a] });
    expect(it.tipo).toBe('mensaje');
    expect(it.embed).toBe(a.embed);
  });

  it('un anuncio con link común no trae video', () => {
    const [a] = publicAnnouncements([{ id: 'a1', texto: 'Tu carpeta', link: 'https://drive.google.com/drive/folders/1AbCdEfGhIjK', publicado: true, creadoEn: '2026-12-03T10:00:00Z' }]);
    expect(a.embed).toBeUndefined();
  });
});

const r = (over: Partial<Recurso>): Recurso => ({ id: Math.random().toString(36), titulo: 'X', url: 'https://x.com', area: 'Método', etapa: 'P', estado: 'borrador', creadoEn: '2026-12-01T00:00:00Z', ...over });

describe('Biblioteca', () => {
  it('filtra por área, etapa y texto; esconde archivados; probados primero', () => {
    const items = [
      r({ titulo: 'Acceso a Meta', area: 'Herramientas', estado: 'probado', origen: 'Adrede' }),
      r({ titulo: 'Excel corto', creadoEn: '2026-12-02T00:00:00Z' }),
      r({ titulo: 'Viejo', estado: 'archivado' }),
      r({ titulo: 'Guion de venta', area: 'Venta', etapa: 'General' }),
    ];
    expect(filtrarRecursos(items).map((x) => x.titulo)).toEqual(['Acceso a Meta', 'Excel corto', 'Guion de venta']);
    expect(filtrarRecursos(items, { area: 'Venta' }).map((x) => x.titulo)).toEqual(['Guion de venta']);
    expect(filtrarRecursos(items, { texto: 'adrede' }).map((x) => x.titulo)).toEqual(['Acceso a Meta']);
    expect(filtrarRecursos(items, { verArchivados: true })).toHaveLength(4);
  });

  it('para un cliente muestra los de su momento de P y los de P sin momento', () => {
    const items = [r({ titulo: 'Hito 1', hito: 1 }), r({ titulo: 'Hito 4', hito: 4 }), r({ titulo: 'Cualquiera' }), r({ titulo: 'De A', etapa: 'A' })];
    expect(recursosParaHito(items, 4).map((x) => x.titulo).sort()).toEqual(['Cualquiera', 'Hito 4']);
  });

  it('pide título y link https', () => {
    expect(validarRecurso({ titulo: '', url: 'https://x.com' })).toMatch(/título/);
    expect(validarRecurso({ titulo: 'A', url: 'drive.google.com' })).toMatch(/https/);
    expect(validarRecurso({ titulo: 'A', url: 'https://drive.google.com/x' })).toBeNull();
  });
});

describe('Mi escritorio y Esta semana', () => {
  it('las rutas existen: escritorio en Mi día y biblioteca en Clientes', () => {
    expect(parseRoute('/escritorio').name).toBe('escritorio');
    expect(parseRoute('/esta-semana').path).toBe('/escritorio');
    expect(parseRoute('/biblioteca').name).toBe('biblioteca');
    expect(sectorForPath('/escritorio')?.key).toBe('dia');
    expect(sectorForPath('/biblioteca')?.key).toBe('clientes');
  });

  it('la semana guarda máximo 3, sin vacías y con links seguros', () => {
    const out = limpiarSemana([
      { id: '1', texto: ' Kit de Adrede ', link: 'javascript:x' },
      { id: '2', texto: '' },
      { id: '3', texto: 'Campaña Remodelante', link: 'https://drive.google.com/x', chat: '06_CLIENTES/Remodelante' },
      { id: '4', texto: 'Una oportunidad nueva' },
      { id: '5', texto: 'Sobra' },
    ]);
    expect(out.map((p) => p.texto)).toEqual(['Kit de Adrede', 'Campaña Remodelante', 'Una oportunidad nueva']);
    expect(out[0].link).toBeUndefined();
    expect(out[1].chat).toBe('06_CLIENTES/Remodelante');
  });

  it('sabe si las propuestas son de una semana que ya pasó', () => {
    expect(lunesDe(new Date(2026, 11, 3))).toBe('2026-11-30'); // jueves 3/12 → lunes 30/11
    expect(lunesDe(new Date(2026, 11, 6))).toBe('2026-11-30'); // domingo
    expect(semanaVieja({ semanaDel: '2026-11-23' }, new Date(2026, 11, 3))).toBe(true);
    expect(semanaVieja({ semanaDel: '2026-11-30' }, new Date(2026, 11, 3))).toBe(false);
  });

  it('junta los accesos del cliente y marca los internos', () => {
    const p = {
      id: 'p1', clientName: 'Adrede', status: '', notes: '', archived: false, createdAt: '', updatedAt: '',
      pafClienteId: 'PAF-003', clientPhone: '+54 9 11 1234-5678',
      pafDrive: { carpetaCompartida: 'https://drive.google.com/drive/folders/AAA', carpetaInterna: 'https://drive.google.com/drive/folders/BBB' },
      keyLinks: [{ id: 'k', title: 'Asana', url: 'https://app.asana.com/0/1' }, { id: 'k2', title: 'Duplicado', url: 'https://drive.google.com/drive/folders/AAA' }],
    } as Project;
    const a = accesosDeCliente(p, 'https://crm.example');
    expect(a.map((x) => x.nombre)).toEqual(['Drive compartida', 'Drive interna', 'Portal (como lo ve)', 'WhatsApp', 'Asana']);
    expect(a.find((x) => x.nombre === 'Drive interna')?.interno).toBe(true);
    expect(a.find((x) => x.nombre === 'WhatsApp')?.url).toBe('https://wa.me/5491112345678');
  });
});

import { RECURSOS_INICIALES } from '../src/biblioteca/model';
describe('Primeros recursos de la Biblioteca', () => {
  it('son válidos, con IDs únicos y fijos', () => {
    expect(new Set(RECURSOS_INICIALES.map((x) => x.id)).size).toBe(RECURSOS_INICIALES.length);
    RECURSOS_INICIALES.forEach((x) => expect(validarRecurso(x)).toBeNull());
  });
  it('el video de bienvenida se ve adentro del portal', () => {
    expect(embedUrl(RECURSOS_INICIALES[0].url)).toMatch(/\/preview$/);
  });
});
