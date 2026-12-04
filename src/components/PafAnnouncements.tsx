import React, { useState } from 'react';
import { BookOpen, ExternalLink, Pin, PlayCircle, Trash2 } from 'lucide-react';
import { AgendaMeeting, Project } from '../types';
import { newItemId } from '../panels/model';
import { embedUrl, safeHttpsUrl, type PafAnnouncement } from '../portal/model';
import { filtrarRecursos, recursosParaHito, type Recurso } from '../biblioteca/model';
import { loadBiblioteca } from '../biblioteca/store';
import { republishIfPublished } from '../portal/store';

/** Para no escribir siempre lo mismo: se completan y se editan antes de publicar */
const ANNOUNCEMENT_TEMPLATES = [
  { titulo: 'Bienvenida', texto: '¡Bienvenido a tu portal! Acá vas a ver en qué estamos, lo que necesitamos de vos y todo lo que te entregamos.' },
  { titulo: 'Entrega lista', texto: 'Ya tenés una entrega nueva. Mirala con calma y anotá lo que cambiarías: lo vemos en la próxima reunión.' },
  { titulo: 'Recordatorio', texto: 'Te recuerdo que tenemos tareas pendientes de tu lado. Cuando las termines, tocá “Terminé”.' },
  { titulo: 'Reunión confirmada', texto: 'Confirmamos nuestra próxima reunión. La tenés abajo con el botón para agregarla a tu calendario.' },
  { titulo: 'Cerramos etapa', texto: '¡Cerramos esta etapa! Gracias por el trabajo. En la próxima reunión arrancamos con lo que sigue.' },
];

const input = 'w-full rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]';

/**
 * Anuncios para el estudio: texto corto (obligatorio), título y link opcionales, y fijar arriba.
 * "Publicar" lo muestra en el portal al instante (si el portal está publicado).
 */
export const PafAnnouncements: React.FC<{
  project: Project;
  meetings: AgendaMeeting[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  showForm?: boolean;
  onDone?: () => void;
  /** Sin título propio (cuando va dentro de una sección que ya lo tiene) */
  bare?: boolean;
}> = ({ project, meetings, onUpdateProject, showForm = true, onDone, bare }) => {
  const items = [...(project.pafAnuncios || [])].sort((a, b) => Number(!!b.fijado) - Number(!!a.fijado) || b.creadoEn.localeCompare(a.creadoEn));
  const [f, setF] = useState({ texto: '', titulo: '', link: '', fijado: false });
  const [error, setError] = useState('');
  /** Biblioteca: se lee una sola vez, cuando se abre el selector */
  const [biblio, setBiblio] = useState<Recurso[] | null>(null);
  const [abrirBiblio, setAbrirBiblio] = useState(false);
  const hito = project.pafPortal?.hito || 1;

  const verBiblioteca = () => {
    setAbrirBiblio(!abrirBiblio);
    if (biblio === null) loadBiblioteca().then(setBiblio).catch((e: Error) => { setBiblio([]); setError(`No se pudo leer la Biblioteca: ${e.message}`); });
  };
  const usarRecurso = (r: Recurso) => {
    setF({ ...f, titulo: r.titulo, texto: r.textoPortal || r.descripcion || r.titulo, link: r.url });
    setAbrirBiblio(false);
  };
  const deEstaEtapa = biblio ? recursosParaHito(biblio, hito) : [];
  const resto = biblio ? filtrarRecursos(biblio).filter((r) => !deEstaEtapa.includes(r)) : [];

  const save = (next: PafAnnouncement[]) => {
    setError('');
    onUpdateProject(project.id, { pafAnuncios: next });
    republishIfPublished({ ...project, pafAnuncios: next }, meetings).catch((e: Error) => setError(e.message));
  };
  const update = (id: string, patch: Partial<PafAnnouncement>) => save((project.pafAnuncios || []).map((a) => (a.id === id ? { ...a, ...patch } : a)));

  const add = (publicado: boolean) => {
    if (!f.texto.trim()) { setError('Escribí el texto del anuncio.'); return; }
    const link = f.link.trim() ? safeHttpsUrl(f.link) : null;
    if (f.link.trim() && !link) { setError('El link tiene que empezar con https://'); return; }
    save([...(project.pafAnuncios || []), {
      id: newItemId(), texto: f.texto.trim(), publicado, creadoEn: new Date().toISOString(),
      ...(f.titulo.trim() ? { titulo: f.titulo.trim() } : {}), ...(link ? { link } : {}), ...(f.fijado ? { fijado: true } : {}),
    }]);
    setF({ texto: '', titulo: '', link: '', fijado: false });
    onDone?.();
  };

  return (
    <section className="space-y-2">
      {!bare && <div>
        <h3 className="text-xs font-bold text-[var(--text-primary)]">Anuncios</h3>
        <p className="text-[11px] text-[var(--text-tertiary)]">Lo primero que ve el cliente.</p>
      </div>}

      {items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((a) => (
            <li key={a.id} className={`rounded-lg border p-2 text-xs space-y-1 ${a.publicado ? 'border-[var(--border-subtle)]' : 'border-dashed border-[var(--border-strong)]'}`}>
              <div className="flex items-start gap-2">
                <span className="flex-1 min-w-0 text-[var(--text-primary)]">
                  {a.titulo && <span className="block font-semibold">{a.titulo}</span>}
                  <span className="block text-[var(--text-secondary)] whitespace-pre-line">{a.texto}</span>
                  {a.link && <a href={a.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-[var(--semantic-indigo)]">{embedUrl(a.link) ? <>Video (se ve en el portal) <PlayCircle className="w-3 h-3" /></> : <>Link <ExternalLink className="w-3 h-3" /></>}</a>}
                </span>
                <span className="shrink-0 text-[10px] text-[var(--text-tertiary)]">{a.publicado ? 'Publicado' : 'Sin publicar'}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-bold">
                <button type="button" onClick={() => update(a.id, { publicado: !a.publicado })} className="rounded-lg bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] px-2 py-1">{a.publicado ? 'Ocultar' : 'Publicar'}</button>
                <button type="button" onClick={() => update(a.id, { fijado: !a.fijado })} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 ${a.fijado ? 'bg-amber-400/15 text-[var(--semantic-amber)]' : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'}`}><Pin className="w-3 h-3" />{a.fijado ? 'Fijado' : 'Fijar'}</button>
                <button type="button" aria-label="Borrar anuncio" onClick={() => window.confirm('¿Borrar este anuncio?') && save((project.pafAnuncios || []).filter((x) => x.id !== a.id))} className="ml-auto text-[var(--text-tertiary)] hover:text-[var(--semantic-red)]"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {showForm && <div className="space-y-1.5">
        <div className="flex flex-wrap gap-1.5" aria-label="Plantillas">
          {ANNOUNCEMENT_TEMPLATES.map((t) => (
            <button key={t.titulo} type="button" onClick={() => setF({ ...f, titulo: t.titulo, texto: t.texto })} className="rounded-full border border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)]">{t.titulo}</button>
          ))}
          <button type="button" onClick={verBiblioteca} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${abrirBiblio ? 'border-sky-400 text-[var(--semantic-indigo)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'}`}><BookOpen className="w-3 h-3" />De la Biblioteca</button>
        </div>
        {abrirBiblio && (
          <div className="rounded-lg border border-[var(--border-subtle)] p-2 space-y-1.5" aria-label="Elegir de la Biblioteca">
            {biblio === null && <p className="text-[11px] text-[var(--text-tertiary)]">Cargando…</p>}
            {biblio && biblio.length === 0 && <p className="text-[11px] text-[var(--text-tertiary)]">La Biblioteca está vacía. Cargá recursos en Biblioteca (menú Clientes).</p>}
            {[{ titulo: 'Para esta etapa', lista: deEstaEtapa }, { titulo: 'Otros', lista: resto }].filter((g) => g.lista.length).map((g) => (
              <div key={g.titulo}>
                <p className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)]">{g.titulo}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {g.lista.slice(0, 12).map((r) => (
                    <button key={r.id} type="button" onClick={() => usarRecurso(r)} className="rounded-full border border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:border-sky-400">{r.titulo}{r.estado === 'borrador' ? ' (borrador)' : ''}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        <textarea className={input} rows={2} value={f.texto} placeholder="Ej: Esta semana arrancamos con tu web. Ya tenés el borrador en tu carpeta." onChange={(e) => setF({ ...f, texto: e.target.value })} />
        <div className="flex gap-1.5">
          <input className={input} value={f.titulo} placeholder="Título (opcional)" onChange={(e) => setF({ ...f, titulo: e.target.value })} />
          <input className={input} value={f.link} placeholder="Link o video de YouTube/Loom/Drive (opcional)" onChange={(e) => setF({ ...f, link: e.target.value })} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => add(true)} className="btn-solid-primary px-3 py-1.5 text-xs">Publicar anuncio</button>
          <label className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]"><input type="checkbox" checked={f.fijado} onChange={(e) => setF({ ...f, fijado: e.target.checked })} />Fijar arriba</label>
          <button type="button" onClick={() => add(false)} className="ml-auto text-[11px] text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]">Guardar sin publicar</button>
        </div>
      </div>}
      {error && <p role="alert" className="text-[11px] text-[var(--semantic-red)]">{error}</p>}
    </section>
  );
};
