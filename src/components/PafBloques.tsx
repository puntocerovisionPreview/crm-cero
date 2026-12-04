import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Eye, EyeOff, Pencil, Trash2 } from 'lucide-react';
import type { AgendaMeeting, Project } from '../types';
import { newItemId } from '../panels/model';
import { safeHttpsUrl } from '../portal/model';
import { MAX_BLOQUES, TIPOS_BLOQUE, moverBloque, problemaBloque, tipoDeLink, type PafBloque, type TipoBloque } from '../portal/bloques';
import { esInterno, filtrarRecursos, hitoLabel, recursosParaHito, type Recurso } from '../biblioteca/model';
import { loadBiblioteca } from '../biblioteca/store';
import { republishIfPublished } from '../portal/store';

const input = 'w-full rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]';
const chip = (on: boolean) => `rounded-full border px-2.5 py-1 text-[11px] ${on ? 'border-zinc-100 bg-[var(--solid-contrast-bg)] text-[var(--solid-contrast-text)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'}`;

type Form = { id?: string; tipo: TipoBloque; titulo: string; texto: string; url: string; grupo: string; recursoId?: string };
const vacio = (grupo = ''): Form => ({ tipo: 'link', titulo: '', texto: '', url: '', grupo });

/** Un recurso de la Biblioteca convertido en bloque (se copia: el portal no lee la Biblioteca) */
export function bloqueDeRecurso(r: Recurso, grupo = ''): Form {
  return { tipo: tipoDeLink(r.url), titulo: r.titulo, texto: r.textoPortal || '', url: r.url, grupo, recursoId: r.id };
}

/**
 * Portal libre: lo que Juan le quiere mostrar al estudio además del plan.
 * Cada bloque se muestra u oculta, se ordena con las flechas y se agrupa bajo un título.
 */
export const PafBloques: React.FC<{
  project: Project;
  meetings: AgendaMeeting[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  open?: boolean;
  onDone?: () => void;
}> = ({ project, meetings, onUpdateProject, open, onDone }) => {
  const items = project.pafBloques || [];
  const privados = [project.pafDrive?.carpetaInterna, project.pafDrive?.ficha];
  const [form, setForm] = useState<Form | null>(open ? vacio() : null);
  const [error, setError] = useState('');
  const [biblio, setBiblio] = useState<Recurso[] | null>(null);
  const [verBiblio, setVerBiblio] = useState(false);
  const hito = project.pafPortal?.hito || 1;
  const grupos = useMemo(() => [...new Set(items.map((b) => b.grupo?.trim()).filter(Boolean) as string[])], [items]);

  React.useEffect(() => { if (open && !form) setForm(vacio()); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (next: PafBloque[]) => {
    setError('');
    onUpdateProject(project.id, { pafBloques: next });
    republishIfPublished({ ...project, pafBloques: next }, meetings).catch((e: Error) => setError(e.message));
  };

  const abrirBiblioteca = () => setVerBiblio(!verBiblio);

  const guardar = () => {
    if (!form) return;
    const err = problemaBloque(form, privados);
    if (err) { setError(err); return; }
    if (!form.id && items.length >= MAX_BLOQUES) { setError(`Máximo ${MAX_BLOQUES} bloques. Borrá los que ya no sirven.`); return; }
    const b: PafBloque = {
      id: form.id || newItemId(),
      tipo: form.tipo,
      titulo: form.titulo.trim(),
      ...(form.texto.trim() ? { texto: form.texto.trim() } : {}),
      ...(form.tipo !== 'texto' ? { url: safeHttpsUrl(form.url.trim())! } : {}),
      ...(form.grupo.trim() ? { grupo: form.grupo.trim() } : {}),
      ...(form.recursoId ? { recursoId: form.recursoId } : {}),
      visible: form.id ? items.find((x) => x.id === form.id)?.visible ?? true : true,
      creadoEn: form.id ? items.find((x) => x.id === form.id)?.creadoEn || new Date().toISOString() : new Date().toISOString(),
    };
    save(form.id ? items.map((x) => (x.id === b.id ? b : x)) : [...items, b]);
    setForm(null);
    setVerBiblio(false);
    onDone?.();
  };

  // Los de su momento se muestran solos (lectura con caché de unos minutos: no gasta cupo cada vez)
  React.useEffect(() => { loadBiblioteca().then((l) => setBiblio(l.filter((r) => !esInterno(r)))).catch(() => setBiblio([])); }, []);
  const agregarRecurso = (r: Recurso) => {
    const f = bloqueDeRecurso(r);
    const err = problemaBloque(f, privados);
    if (err) { setError(`${r.titulo}: ${err}`); return; }
    save([...items, { id: newItemId(), tipo: f.tipo, titulo: f.titulo, ...(f.texto ? { texto: f.texto } : {}), ...(f.tipo !== 'texto' ? { url: safeHttpsUrl(f.url)! } : {}), recursoId: r.id, visible: true, creadoEn: new Date().toISOString() }]);
  };

  const deEstaEtapa = biblio ? recursosParaHito(biblio, hito) : [];
  const resto = biblio ? filtrarRecursos(biblio).filter((r) => !deEstaEtapa.includes(r)) : [];
  const yaEsta = (r: Recurso) => items.some((b) => b.recursoId === r.id);

  return (
    <div className="space-y-2">
      {/* De la Biblioteca para su momento: un toque y queda en su portal */}
      {deEstaEtapa.filter((r) => !yaEsta(r)).length > 0 && (
        <div className="rounded-lg border border-sky-400/20 bg-sky-400/[0.04] p-2">
          <p className="flex items-center gap-1 text-[11px] text-[var(--semantic-indigo)]"><BookOpen className="h-3 w-3" />De la Biblioteca para su momento ({hitoLabel(hito)})</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {deEstaEtapa.filter((r) => !yaEsta(r)).slice(0, 6).map((r) => (
              <span key={r.id} className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] pl-2.5 text-[11px] text-[var(--text-primary)]">
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--semantic-indigo)]">{r.titulo}{r.estado === 'borrador' ? ' (borrador)' : ''}</a>
                <button type="button" onClick={() => agregarRecurso(r)} className="rounded-full bg-[var(--bg-surface-muted)] px-2 py-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-sky-500/30">+ Sumar</button>
              </span>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 && !form && <p className="text-xs text-[var(--text-tertiary)]">Sin bloques. Agregá un link, un video, un archivo o un texto, o traelo de la Biblioteca.</p>}

      {items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((b, i) => (
            <li key={b.id} className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs ${b.visible ? 'border-[var(--border-subtle)] bg-[var(--bg-app)]/40' : 'border-dashed border-[var(--border-subtle)] opacity-60'}`}>
              <div className="min-w-0 flex-1">
                <p className="text-[var(--text-primary)]">
                  {b.grupo && <span className="mr-1.5 rounded bg-[var(--bg-surface-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">{b.grupo}</span>}
                  <span className="font-semibold">{b.titulo}</span>
                  <span className="ml-1.5 text-[10px] text-[var(--text-tertiary)]">{TIPOS_BLOQUE.find((t) => t.id === b.tipo)?.label}{b.recursoId ? ' · de la Biblioteca' : ''}</span>
                </p>
                {b.texto && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-[var(--text-secondary)]">{b.texto}</p>}
                {b.url && <a href={b.url} target="_blank" rel="noopener noreferrer" className="block truncate text-[11px] text-[var(--semantic-indigo)]">{b.url}</a>}
              </div>
              <div className="flex shrink-0 items-center gap-0.5 text-[var(--text-secondary)]">
                <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => save(moverBloque(items, b.id, -1))} className="rounded p-1 hover:bg-[var(--bg-surface-muted)] disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label="Bajar" disabled={i === items.length - 1} onClick={() => save(moverBloque(items, b.id, 1))} className="rounded p-1 hover:bg-[var(--bg-surface-muted)] disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label={b.visible ? 'Ocultar' : 'Mostrar'} title={b.visible ? 'Lo ve el estudio. Tocá para ocultarlo' : 'Oculto. Tocá para mostrarlo'} onClick={() => save(items.map((x) => (x.id === b.id ? { ...x, visible: !x.visible } : x)))} className="rounded p-1 hover:bg-[var(--bg-surface-muted)]">
                  {b.visible ? <Eye className="h-3.5 w-3.5 text-[var(--semantic-green)]" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button type="button" aria-label="Editar" onClick={() => { setForm({ id: b.id, tipo: b.tipo, titulo: b.titulo, texto: b.texto || '', url: b.url || '', grupo: b.grupo || '', recursoId: b.recursoId }); setError(''); }} className="rounded p-1 hover:bg-[var(--bg-surface-muted)]"><Pencil className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label="Borrar" onClick={() => { if (window.confirm(`¿Borrar "${b.titulo}" del portal?`)) save(items.filter((x) => x.id !== b.id)); }} className="rounded p-1 hover:bg-[var(--bg-surface-muted)] hover:text-[var(--semantic-red)]"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {form ? (
        <div className="space-y-2 rounded-lg border border-[var(--border-strong)] p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {TIPOS_BLOQUE.map((t) => <button key={t.id} type="button" title={t.hint} className={chip(form.tipo === t.id)} onClick={() => setForm({ ...form, tipo: t.id })}>{t.label}</button>)}
            {!form.id && <button type="button" onClick={abrirBiblioteca} className={`inline-flex items-center gap-1 ${chip(verBiblio)}`}><BookOpen className="h-3 w-3" />De la Biblioteca</button>}
          </div>
          <p className="text-[11px] text-[var(--text-tertiary)]">{TIPOS_BLOQUE.find((t) => t.id === form.tipo)?.hint}</p>

          {verBiblio && (
            <div className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] p-2" aria-label="Elegir de la Biblioteca">
              {biblio === null && <p className="text-[11px] text-[var(--text-tertiary)]">Cargando…</p>}
              {biblio && biblio.length === 0 && <p className="text-[11px] text-[var(--text-tertiary)]">La Biblioteca está vacía. Cargá recursos en Clientes › Biblioteca.</p>}
              {[{ titulo: `Para su momento (${hitoLabel(hito)})`, lista: deEstaEtapa }, { titulo: 'Otros', lista: resto }].filter((g) => g.lista.length).map((g) => (
                <div key={g.titulo}>
                  <p className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)]">{g.titulo}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {g.lista.slice(0, 16).map((r) => (
                      <button key={r.id} type="button" onClick={() => { setForm(bloqueDeRecurso(r, form.grupo)); setVerBiblio(false); setError(''); }}
                        className="rounded-full border border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:border-sky-400">
                        {r.titulo}{r.estado === 'borrador' ? ' (borrador)' : ''}{yaEsta(r) ? ' ✓' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-1.5 sm:grid-cols-2">
            <input className={input} value={form.titulo} placeholder="Título (ej: Cómo darnos acceso a Meta)" onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
            <input className={input} list={`grupos-${project.id}`} value={form.grupo} placeholder="Agrupar bajo (ej: Accesos) · opcional" onChange={(e) => setForm({ ...form, grupo: e.target.value })} />
            <datalist id={`grupos-${project.id}`}>{[...new Set([...grupos, 'Accesos', 'Tu semana', 'Guías'])].map((g) => <option key={g} value={g} />)}</datalist>
          </div>
          {form.tipo !== 'texto' && <input className={input} value={form.url} placeholder={form.tipo === 'video' ? 'Link de YouTube, Loom, Vimeo o Drive' : form.tipo === 'archivo' ? 'Link del archivo de Drive (compartido con el estudio)' : 'https://'} onChange={(e) => setForm({ ...form, url: e.target.value })} />}
          <textarea className={input} rows={form.tipo === 'texto' ? 3 : 2} value={form.texto} placeholder={form.tipo === 'texto' ? 'El texto que lee el estudio' : 'Una línea para el estudio (opcional)'} onChange={(e) => setForm({ ...form, texto: e.target.value })} />
          {form.tipo === 'archivo' && <p className="text-[11px] text-[var(--semantic-amber)]/80">El archivo tiene que estar compartido con el estudio (o con "cualquiera con el link"); si no, no lo puede abrir.</p>}
          <div className="flex items-center gap-3">
            <button type="button" onClick={guardar} className="btn-solid-primary px-3 py-1.5 text-xs">{form.id ? 'Guardar' : 'Agregar al portal'}</button>
            <button type="button" onClick={() => { setForm(null); setVerBiblio(false); setError(''); onDone?.(); }} className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]">Cancelar</button>
          </div>
        </div>
      ) : (
        null
      )}
      {error && <p role="alert" className="text-xs text-[var(--semantic-red)]">{error}</p>}
    </div>
  );
};
