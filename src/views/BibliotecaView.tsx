import React, { useEffect, useMemo, useState } from 'react';
import { Archive, ExternalLink, Loader2, Pencil, Plus, RotateCcw, Upload } from 'lucide-react';
import { getAuthHeaders } from '../utils/authAccess';
import type { AgendaMeeting, Project } from '../types';
import { clientesConRecurso, habilitarRecurso, modoDeRecurso, type ModoHabilitar } from '../portal/camino';
import { republishIfPublished } from '../portal/store';
import { conHistorial } from '../portal/historial';
import { newItemId } from '../panels/model';
import { PRESENCIA_HITOS, safeHttpsUrl } from '../portal/model';
import { AREAS, ETAPAS, ETAPA_LABEL, filtrarRecursos, hitoLabel, validarRecurso, type Area, type Etapa, type Recurso } from '../biblioteca/model';
import { saveRecurso, sembrarSiVacia, subscribeBiblioteca } from '../biblioteca/store';

const input = 'w-full rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-600';
const chip = (on: boolean) => `rounded-full border px-3 py-1 text-xs ${on ? 'border-zinc-300 bg-zinc-100 text-zinc-900' : 'border-zinc-700 text-zinc-300 hover:border-zinc-500'}`;

type Form = Omit<Recurso, 'creadoEn'> & { creadoEn?: string };
const vacio = (): Form => ({ id: newItemId(), titulo: '', url: '', area: 'Método', etapa: 'P', estado: 'borrador' });

/**
 * Biblioteca: guías, videos y modelos que se reutilizan con todos los clientes.
 * Los archivos viven en Drive (o YouTube/Loom); acá queda el link, la etapa y de qué cliente salió.
 */
export const BibliotecaView: React.FC<{ projects: Project[]; meetings?: AgendaMeeting[]; showToast: (msg: string) => void; onUpdateProject?: (id: string, updates: Partial<Project>) => void }> = ({ projects, meetings = [], showToast, onUpdateProject }) => {
  // "Habilitar a…": a qué recurso le abriste la lista de clientes
  const [habilitando, setHabilitando] = useState<string | null>(null);
  const clientesPaf = useMemo(() => projects.filter((p) => !p.archived && !p.isLead && p.serviceType === 'paf' && p.pafClienteId), [projects]);
  const habilitar = (p: Project, r: Recurso, modo: ModoHabilitar) => {
    if (!onUpdateProject) return;
    try {
      const antes = modoDeRecurso(p, r.id);
      const cambios = habilitarRecurso(p, r, modo, { id: newItemId(), ahora: new Date().toISOString(), grupo: 'De la Biblioteca' });
      const nota = antes === modo ? `Le sacó «${r.titulo}»` : `Le habilitó para ${modo === 'ver' ? 'ver' : 'completar'} «${r.titulo}»`;
      const updates = { ...cambios, ...conHistorial(p, nota) };
      onUpdateProject(p.id, updates);
      republishIfPublished({ ...p, ...updates }, meetings).catch((e: Error) => showToast(`No se pudo actualizar su portal: ${e.message}`));
      showToast(antes === modo ? `Se lo sacaste a ${p.clientName}` : `Listo: ${p.clientName} lo ${modo === 'ver' ? 've en su portal' : 'tiene para completar'}`);
    } catch (e) { showToast((e as Error).message); }
  };
  const [items, setItems] = useState<Recurso[] | null>(null);
  const [error, setError] = useState('');
  const [area, setArea] = useState<Area | ''>('');
  const [etapa, setEtapa] = useState<Etapa | ''>('');
  const [texto, setTexto] = useState('');
  const [verArchivados, setVerArchivados] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [formError, setFormError] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [compartir, setCompartir] = useState(true);

  /** Sube el archivo a la carpeta "Biblioteca .CERO (CRM)" del Drive y completa el link */
  const subir = async (file: File) => {
    if (!form) return;
    if (file.size > 30 * 1024 * 1024) { setFormError('Pesa más de 30 MB: subilo a Drive a mano y pegá el link.'); return; }
    setSubiendo(true); setFormError('');
    try {
      const r = await fetch('/api/biblioteca/subir', {
        method: 'POST',
        headers: { ...(await getAuthHeaders()), 'Content-Type': file.type || 'application/octet-stream', 'x-nombre': encodeURIComponent(file.name), ...(compartir ? { 'x-compartir': '1' } : {}) },
        body: file,
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `No se pudo subir (${r.status}).`);
      setForm((f) => (f ? { ...f, url: data.url, titulo: f.titulo.trim() || file.name.replace(/\.[^.]+$/, '') } : f));
      showToast(data.compartido ? 'Subido a Drive: cualquiera con el link lo puede ver' : 'Subido a Drive (privado)');
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSubiendo(false);
    }
  };

  const sembrado = React.useRef(false);
  useEffect(() => subscribeBiblioteca((list, desdeServidor) => {
    setItems(list);
    // La primera vez: carga los recursos que Claude encontró en el Drive
    if (!sembrado.current && desdeServidor) {
      sembrado.current = true;
      sembrarSiVacia(list).then((ok) => ok && showToast('Cargamos los primeros 5 recursos de tu Drive')).catch((e: Error) => setError(e.message));
    }
  }, (e) => setError(e.message)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const lista = useMemo(() => filtrarRecursos(items || [], { area, etapa, texto, verArchivados }), [items, area, etapa, texto, verArchivados]);
  const clientes = useMemo(() => [...new Set(projects.filter((p) => !p.isLead).map((p) => p.clientName.trim()).filter(Boolean))].sort(), [projects]);

  const guardar = async () => {
    if (!form) return;
    const err = validarRecurso(form);
    if (err) { setFormError(err); return; }
    const r: Recurso = {
      ...form,
      titulo: form.titulo.trim(),
      url: safeHttpsUrl(form.url)!,
      creadoEn: form.creadoEn || new Date().toISOString(),
      ...(form.etapa === 'P' && form.hito ? { hito: form.hito } : { hito: undefined }),
    };
    try {
      await saveRecurso(r);
      setForm(null);
      showToast('Recurso guardado en la Biblioteca');
    } catch (e) {
      setFormError((e as Error).message);
    }
  };

  const cambiarEstado = (r: Recurso, estado: Recurso['estado']) => saveRecurso({ ...r, estado }).catch((e: Error) => setError(e.message));

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 sm:py-6 space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">Biblioteca</h1>
          <p className="text-sm text-zinc-400">Lo que sirve para todos los clientes. El archivo vive en Drive o en YouTube/Loom; acá queda el link, la etapa y de qué cliente salió.</p>
        </div>
        <button type="button" onClick={() => { setForm(vacio()); setFormError(''); }} className="btn-solid-primary inline-flex items-center gap-1.5 px-3 py-2 text-sm"><Plus className="h-4 w-4" />Agregar recurso</button>
      </header>

      {form && (
        <section className="rounded-2xl border border-zinc-700 bg-zinc-900/60 p-4 space-y-2.5" aria-label="Recurso">
          <div className="grid gap-2 sm:grid-cols-2">
            <input className={input} value={form.titulo} placeholder="Título (ej: Cómo darnos acceso a Meta Business)" onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
            <input className={input} value={form.url} placeholder="Link https:// (Drive, YouTube, Loom, web)" onChange={(e) => setForm({ ...form, url: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:border-zinc-500 ${subiendo ? 'pointer-events-none opacity-60' : ''}`}>
              {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}{subiendo ? 'Subiendo…' : 'O subí un archivo'}
              <input type="file" className="hidden" disabled={subiendo} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) subir(f); }} />
            </label>
            <label className="flex items-center gap-1.5 text-zinc-400"><input type="checkbox" checked={compartir} onChange={(e) => setCompartir(e.target.checked)} />Cualquiera con el link lo puede ver (hace falta para mandarlo a un cliente; sacalo si es interno)</label>
            <span className="text-[11px] text-zinc-500">Va a tu Drive, carpeta “Biblioteca .CERO (CRM)”. Hasta 30 MB.</span>
          </div>
          <textarea className={input} rows={2} value={form.descripcion || ''} placeholder="Para qué sirve (lo ves vos)" onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
          <textarea className={input} rows={2} value={form.textoPortal || ''} placeholder="Texto para el estudio si lo mandás a su portal (opcional)" onChange={(e) => setForm({ ...form, textoPortal: e.target.value })} />
          <div className="grid gap-2 sm:grid-cols-4">
            <label className="text-xs text-zinc-400">Área
              <select className={input} value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value as Area })}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select>
            </label>
            <label className="text-xs text-zinc-400">Etapa
              <select className={input} value={form.etapa} onChange={(e) => setForm({ ...form, etapa: e.target.value as Etapa })}>{ETAPAS.map((x) => <option key={x} value={x}>{ETAPA_LABEL[x]}</option>)}</select>
            </label>
            <label className="text-xs text-zinc-400">Momento de P
              <select className={input} value={form.hito || ''} disabled={form.etapa !== 'P'} onChange={(e) => setForm({ ...form, hito: Number(e.target.value) || undefined })}>
                <option value="">Cualquiera</option>
                {PRESENCIA_HITOS.map((_, i) => <option key={i} value={i + 1}>{hitoLabel(i + 1)}</option>)}
              </select>
            </label>
            <label className="text-xs text-zinc-400">Nació con
              <input className={input} list="biblioteca-clientes" value={form.origen || ''} placeholder="Cliente (opcional)" onChange={(e) => setForm({ ...form, origen: e.target.value })} />
              <datalist id="biblioteca-clientes">{clientes.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-zinc-300"><input type="checkbox" checked={form.estado === 'probado'} onChange={(e) => setForm({ ...form, estado: e.target.checked ? 'probado' : 'borrador' })} />Probado con un cliente real</label>
            <button type="button" onClick={guardar} className="btn-solid-primary ml-auto px-3 py-1.5 text-sm">Guardar</button>
            <button type="button" onClick={() => setForm(null)} className="text-xs text-zinc-500 hover:text-zinc-300">Cancelar</button>
          </div>
          {formError && <p role="alert" className="text-xs text-rose-300">{formError}</p>}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={chip(!area)} onClick={() => setArea('')}>Todas</button>
        {AREAS.map((a) => <button key={a} type="button" className={chip(area === a)} onClick={() => setArea(area === a ? '' : a)}>{a}</button>)}
        <span className="mx-1 h-4 w-px bg-zinc-700" />
        {ETAPAS.map((x) => <button key={x} type="button" className={chip(etapa === x)} onClick={() => setEtapa(etapa === x ? '' : x)}>{ETAPA_LABEL[x]}</button>)}
        <input className={`${input} ml-auto max-w-[220px]`} value={texto} placeholder="Buscar" onChange={(e) => setTexto(e.target.value)} />
      </div>

      {error && <p role="alert" className="text-sm text-rose-300">No se pudo leer la Biblioteca: {error}</p>}
      {items === null && !error && <p className="text-sm text-zinc-500">Cargando…</p>}
      {items !== null && lista.length === 0 && (
        <div className="rounded-2xl border border-dashed border-zinc-700 p-6 text-sm text-zinc-400">
          {items.length === 0
            ? <>Todavía no hay recursos. Empezá por los que más repetís: <b className="text-zinc-200">“Cómo darnos acceso a Meta Business”</b>, <b className="text-zinc-200">“Cómo darnos acceso a Instagram”</b> o el Excel corto de cliente ideal.</>
            : 'No hay recursos con ese filtro.'}
        </div>
      )}

      {(items || []).some((r) => r.estado === 'borrador' && r.origen) && (
        <section aria-label="Nació con un cliente" className="rounded-2xl border border-orange-400/25 bg-gradient-to-r from-orange-400/[0.08] to-violet-400/[0.05] p-3 space-y-2">
          <p className="text-sm font-semibold text-zinc-100">Nació con un cliente <span className="text-xs font-normal text-zinc-400">· lo que entregaste y guardaste. Si sirve para todos, pasalo a probado.</span></p>
          <div className="flex flex-wrap gap-2">
            {(items || []).filter((r) => r.estado === 'borrador' && r.origen).slice(0, 8).map((r) => (
              <span key={r.id} className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 py-1 pl-2.5 pr-1 text-xs">
                <span className="rounded bg-zinc-100 px-1.5 text-[10px] font-bold text-zinc-900">{r.origen}</span>
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-zinc-200 hover:text-sky-300">{r.titulo}</a>
                <button type="button" onClick={() => cambiarEstado(r, 'probado')} className="rounded-lg bg-zinc-800 px-2 py-1 text-[11px] font-semibold text-zinc-100 hover:bg-emerald-500/30">Pasar a probado</button>
              </span>
            ))}
          </div>
        </section>
      )}

      <ul className="grid gap-2.5 sm:grid-cols-2">
        {lista.map((r) => (
          <li key={r.id} className={`rounded-2xl border p-3.5 space-y-1.5 ${r.estado === 'archivado' ? 'border-dashed border-zinc-800 opacity-60' : 'border-zinc-800 bg-zinc-900/40'}`}>
            <div className="flex items-start gap-2">
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 text-sm font-medium text-zinc-100 hover:text-sky-300">
                {r.titulo} <ExternalLink className="inline h-3 w-3 opacity-60" />
              </a>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${r.estado === 'probado' ? 'bg-emerald-400/15 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>{r.estado === 'probado' ? 'Probado' : r.estado === 'archivado' ? 'Archivado' : 'Borrador'}</span>
            </div>
            {r.descripcion && <p className="text-xs text-zinc-400 whitespace-pre-line">{r.descripcion}</p>}
            <p className="flex flex-wrap gap-x-2 text-[11px] text-zinc-500">
              <span>{r.area}</span><span>{ETAPA_LABEL[r.etapa]}</span>{r.hito && <span>{hitoLabel(r.hito)}</span>}{r.origen && <span>· nació con {r.origen}</span>}
            </p>
            {(() => {
              const tienen = clientesConRecurso(projects, r);
              return <p className="text-[11px] text-zinc-500">{tienen.length ? <>Lo tiene{tienen.length > 1 ? 'n' : ''}: <span className="text-zinc-300">{tienen.join(', ')}</span></> : 'Ningún cliente lo tiene todavía'}</p>;
            })()}
            {habilitando === r.id && (
              <ul className="space-y-1 rounded-lg border border-zinc-800 p-1.5" aria-label="Habilitar a un cliente">
                {clientesPaf.length === 0 && <li className="text-[11px] text-zinc-500">No hay clientes PAF activos.</li>}
                {clientesPaf.map((p) => {
                  const m = modoDeRecurso(p, r.id);
                  return (
                    <li key={p.id} className="flex items-center gap-2 text-xs">
                      <span className="flex-1 text-zinc-200">{p.clientName}</span>
                      <button type="button" onClick={() => habilitar(p, r, 'ver')} aria-pressed={m === 'ver'} className={`rounded-md border px-2 py-1 text-[10px] font-bold ${m === 'ver' ? 'border-emerald-400 bg-emerald-400 text-zinc-950' : 'border-zinc-700 text-zinc-300'}`}>{m === 'ver' ? '✓ Lo ve' : 'Para ver'}</button>
                      <button type="button" onClick={() => habilitar(p, r, 'completar')} aria-pressed={m === 'completar'} className={`rounded-md border px-2 py-1 text-[10px] font-bold ${m === 'completar' ? 'border-sky-400 bg-sky-400 text-zinc-950' : 'border-zinc-700 text-zinc-300'}`}>{m === 'completar' ? '✓ Completa' : 'Para completar'}</button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex gap-3 pt-1 text-[11px]">
              {onUpdateProject && r.estado !== 'archivado' && <button type="button" onClick={() => setHabilitando(habilitando === r.id ? null : r.id)} aria-expanded={habilitando === r.id} className="font-semibold text-orange-300 hover:text-orange-200">Habilitar a…</button>}
              <button type="button" onClick={() => { setForm({ ...r }); setFormError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200"><Pencil className="h-3 w-3" />Editar</button>
              {r.estado === 'archivado'
                ? <button type="button" onClick={() => cambiarEstado(r, 'borrador')} className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200"><RotateCcw className="h-3 w-3" />Recuperar</button>
                : <button type="button" onClick={() => cambiarEstado(r, 'archivado')} className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-300"><Archive className="h-3 w-3" />Archivar</button>}
            </div>
          </li>
        ))}
      </ul>
      {(items || []).some((r) => r.estado === 'archivado') && (
        <label className="flex items-center gap-1.5 text-xs text-zinc-500"><input type="checkbox" checked={verArchivados} onChange={(e) => setVerArchivados(e.target.checked)} />Ver archivados</label>
      )}
    </div>
  );
};
