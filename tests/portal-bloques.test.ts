import { describe, expect, it } from 'vitest';
import { agruparBloques, moverBloque, problemaBloque, publicBloques, tipoDeLink, type PafBloque } from '../src/portal/bloques';
import { buildPafPortal, emptyPortalDraft, portalFromProject } from '../src/portal/model';
import { chatDeCliente, accesosDeCliente } from '../src/biblioteca/model';
import { nombreArchivo } from '../server/bibliotecaUpload';

const b = (x: Partial<PafBloque>): PafBloque => ({ id: x.id || 'b', tipo: 'link', titulo: 'T', url: 'https://example.com', visible: true, creadoEn: '2026-12-03T00:00:00Z', ...x });

describe('portal libre: bloques', () => {
  it('solo salen los visibles, en el orden de Juan, con video embebido', () => {
    const out = publicBloques([
      b({ id: '1', tipo: 'video', titulo: 'Meta', url: 'https://youtu.be/dQw4w9WgXcQ', grupo: 'Accesos' }),
      b({ id: '2', visible: false }),
      b({ id: '3', tipo: 'texto', titulo: 'Semana', url: undefined, texto: 'Subí 3 obras' }),
    ]);
    expect(out.map((x) => x.id)).toEqual(['1', '3']);
    expect(out[0].embed).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(out[0].grupo).toBe('Accesos');
    expect(out[1]).not.toHaveProperty('url');
  });

  it('nunca publica la carpeta interna ni links que no son https', () => {
    const interna = 'https://drive.google.com/drive/folders/INTERNA123456';
    const out = publicBloques([b({ id: '1', url: interna }), b({ id: '2', url: 'http://inseguro.com' }), b({ id: '3', url: 'javascript:alert(1)' })], [interna]);
    expect(out).toEqual([]);
    expect(problemaBloque(b({ url: interna }), [interna])).toMatch(/interna/);
  });

  it('un video que no se puede embeber pide otro link', () => {
    expect(problemaBloque(b({ tipo: 'video', url: 'https://example.com/video' }))).toMatch(/YouTube/);
    expect(problemaBloque(b({ tipo: 'texto', url: undefined, texto: '' }))).toMatch(/texto/);
  });

  it('el archivo de Drive se puede leer adentro del portal', () => {
    const [x] = publicBloques([b({ tipo: 'archivo', url: 'https://drive.google.com/file/d/1P-FNXj5KMwNWF_BRvgXXUmE/view' })]);
    expect(x.embed).toBe('https://drive.google.com/file/d/1P-FNXj5KMwNWF_BRvgXXUmE/preview');
  });

  it('agrupa por título en el orden en que aparece cada grupo', () => {
    const g = agruparBloques([{ grupo: 'Accesos', id: 1 }, { id: 2 }, { grupo: 'Accesos', id: 3 }, { grupo: 'Guías', id: 4 }]);
    expect(g.map((x) => [x.grupo, x.items.length])).toEqual([['Accesos', 2], ['', 1], ['Guías', 1]]);
  });

  it('ordena con las flechas sin salirse de la lista', () => {
    const l = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(moverBloque(l, 'b', -1).map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(moverBloque(l, 'a', -1)).toBe(l);
  });

  it('elige el tipo según el link de la Biblioteca', () => {
    expect(tipoDeLink('https://www.loom.com/share/abcdef123')).toBe('video');
    expect(tipoDeLink('https://drive.google.com/file/d/abcdefgh/view')).toBe('archivo');
    expect(tipoDeLink('https://tally.so/r/x')).toBe('link');
  });

  it('viajan al portal publicado y se ocultan con la sección', () => {
    const project = { id: 'p', clientName: 'Adrede', pafClienteId: 'PAF-002', pafPortal: { ...emptyPortalDraft('a@b.com') }, pafBloques: [b({ id: '1', titulo: 'Meta' })] };
    const r = portalFromProject(project, []);
    expect('doc' in r && r.doc.bloques?.map((x) => x.titulo)).toEqual(['Meta']);
    const oculto = buildPafPortal({ clienteId: 'PAF-002', estudio: 'Adrede', draft: { ...emptyPortalDraft('a@b.com'), secciones: { bloques: false } }, bloques: [{ id: '1', tipo: 'link', titulo: 'x', url: 'https://x.com' }] });
    expect('doc' in oculto && oculto.doc.bloques).toEqual([]);
  });
});

describe('mi escritorio y biblioteca', () => {
  it('el chat de Claude se puede corregir a mano', () => {
    expect(chatDeCliente({ clientName: 'Adrede Estudio' })).toBe('06_CLIENTES/Adrede Estudio');
    expect(chatDeCliente({ clientName: 'Adrede Estudio', chatClaude: '06_CLIENTES/Adrede' })).toBe('06_CLIENTES/Adrede');
  });
  it('Asana aparece entre los accesos del cliente', () => {
    const acc = accesosDeCliente({ id: 'p', clientName: 'X', asanaUrl: 'https://app.asana.com/0/123' } as any);
    expect(acc.find((a) => a.nombre === 'Asana')?.url).toBe('https://app.asana.com/0/123');
  });
  it('el nombre del archivo subido queda limpio', () => {
    expect(nombreArchivo('../guía\u0000 meta.pdf')).toBe('.. guía meta.pdf');
    expect(nombreArchivo('   ')).toBe('Archivo');
  });
});
