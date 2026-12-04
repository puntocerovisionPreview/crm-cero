import React, { useEffect, useMemo, useState } from 'react';
import { Archive, ExternalLink, Link2, Loader2, Pencil, RotateCcw, Search, Upload } from 'lucide-react';
import { colorDeRecurso, tipoDeRecurso } from '../biblioteca/tipos';
import { BotonModo } from '../components/PafCamino';
import { getAuthHeaders } from '../utils/authAccess';
import type { AgendaMeeting, Project } from '../types';
import { clientesConRecurso, habilitarRecurso, modoDeRecurso, type ModoHabilitar } from '../portal/camino';
import { republishIfPublished } from '../portal/store';
import { conHistorial } from '../portal/historial';
import { newItemId } from '../panels/model';
import { PRESENCIA_HITOS, safeHttpsUrl } from '../portal/model';
import { AREAS, ETAPAS, ETAPA_LABEL, filtrarRecursos, hitoLabel, validarRecurso, type Area, type Etapa, type Recurso } from '../biblioteca/model';
import { saveRecurso, sembrarSiVacia, subscribeBiblioteca } from '../biblioteca/store';

const input = 'w-full rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]';
const chip = (on: boolean) => `h-10 rounded-full border px-4 text-[13px] font-semibold transition ${on ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-app)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`;
const COLUMNAS: { id: Etapa; titulo: string; color: string }[] = [
  { id: 'P', titulo: 'Presencia', color: '#FF8A3D' },
  { id: 'A', titulo: 'Adquisición', color: '#8B7CF6' },
  { id: 'F', titulo: 'Conversión', color: '#3DD68C' },
  { id: 'General', titulo: 'General', color: '#9A9DA6' },
];
const ESTADO_CHIP: Record<Recurso['estado'], { label: string; bg: string; fg: string }> = {
  probado: { label: 'Probado', bg: '#3DD68C', fg: '#04170D' },
  borrador: { label: 'Borrador', bg: '#3A3D45', fg: '#E4E2DD' },
  archivado: { label: 'Archivado', bg: 'transparent', fg: '#9A9DA6' },
};
const inicial = (n: string) => n.trim().charAt(0).toUpperCase();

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
  const [arrastrando, setArrastrando] = useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  /** Sube el archivo a la carpeta "Biblioteca .CERO (CRM)" del Drive y completa el link */
  const subir = async (file: File) => {
    setForm((f) => f || vacio());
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
      setForm((f) => { const b = f || vacio(); return { ...b, url: data.url, titulo: b.titulo.trim() || file.name.replace(/\.[^.]+$/, '') }; });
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

  const nuevos = (items || []).filter((r) => r.estado === 'borrador' && r.origen).slice(0, 8);
  const soltar = (e: React.DragEvent) => {
    e.preventDefault();
    setArrastrando(false);
    const f = e.dataTransfer.files?.[0];
    if (f) { setFormError(''); subir(f); }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-4 sm:py-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1 basis-60">
          <h1 className="font-display text-[32px] font-semibold tracking-tight text-[var(--text-primary)]">Biblioteca</h1>
          <p className="text-sm text-[var(--text-secondary)]">Lo que sirve para todos los clientes. El archivo vive en Drive o YouTube/Loom; acá queda el link, la etapa y de qué cliente salió.</p>
        </div>
        <label className="flex h-11 min-w-[260px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5">
          <Search className="h-4 w-4 text-[var(--text-tertiary)]" />
          <span className="sr-only">Buscar</span>
          <input type="search" value={texto} placeholder="Buscar" onChange={(e) => setTexto(e.target.value)} className="flex-1 border-0 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-tertiary)]" />
        </label>
      </header>

      {/* Soltar o pegar: lo primero */}
      {!form && (
        <section aria-label="Agregar recurso" className="grid gap-2.5 md:grid-cols-3">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={subiendo}
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }} onDragLeave={() => setArrastrando(false)} onDrop={soltar}
            className="flex min-h-[108px] items-center justify-center gap-4 rounded-[22px] border-2 border-dashed border-[#FF8A3D] text-left transition md:col-span-2"
            style={{ background: arrastrando ? 'rgba(255,138,61,0.16)' : 'rgba(255,138,61,0.06)' }}>
            {subiendo ? <Loader2 className="h-8 w-8 animate-spin text-[#FF8A3D]" /> : <Upload className="h-8 w-8 text-[#FF8A3D]" />}
            <span className="flex flex-col gap-1">
              <span className="font-display text-lg font-semibold text-[var(--text-primary)]">{subiendo ? 'Subiendo…' : 'Soltá un archivo acá'}</span>
              <span className="text-[13px] text-[var(--text-secondary)]">va a tu Drive · hasta 30 MB · PDF, Excel, video, imagen</span>
            </span>
          </button>
          <button type="button" onClick={() => { setForm(vacio()); setFormError(''); }} className="flex min-h-[108px] items-center justify-center gap-3.5 rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left hover:border-[var(--border-strong)]">
            <Link2 className="h-7 w-7 text-[#9FD0FF]" />
            <span className="flex flex-col gap-1">
              <span className="font-display text-lg font-semibold text-[var(--text-primary)]">Pegar un link</span>
              <span className="text-[13px] text-[var(--text-secondary)]">Drive · YouTube · Loom · web</span>
            </span>
          </button>
          <input ref={fileRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setFormError(''); subir(f); } }} />
        </section>
      )}

      {form && (
        <section className="cd-card space-y-2.5 p-4 sm:p-5" aria-label="Recurso" style={{ borderColor: '#FF8A3D66' }}>
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">{items?.some((r) => r.id === form.id) ? 'Editar recurso' : 'Nuevo recurso'}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <input className={input} value={form.titulo} placeholder="Título (ej: Cómo darnos acceso a Meta Business)" onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
            <input className={input} value={form.url} placeholder="Link https:// (Drive, YouTube, Loom, web)" onChange={(e) => setForm({ ...form, url: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-[var(--text-primary)] ${subiendo ? 'pointer-events-none opacity-60' : ''}`}>
              {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}{subiendo ? 'Subiendo…' : 'O subí un archivo'}
              <input type="file" className="hidden" disabled={subiendo} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) subir(f); }} />
            </label>
            <label className="flex items-center gap-1.5 text-[var(--text-secondary)]"><input type="checkbox" checked={compartir} onChange={(e) => setCompartir(e.target.checked)} />Cualquiera con el link lo puede ver (hace falta para mandarlo a un cliente; sacalo si es interno)</label>
            <span className="text-[11px] text-[var(--text-tertiary)]">Va a tu Drive, carpeta “Biblioteca .CERO (CRM)”. Hasta 30 MB.</span>
          </div>
          <textarea className={input} rows={2} value={form.descripcion || ''} placeholder="Para qué sirve (lo ves vos)" onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
          <textarea className={input} rows={2} value={form.textoPortal || ''} placeholder="Texto para el estudio si lo mandás a su portal (opcional)" onChange={(e) => setForm({ ...form, textoPortal: e.target.value })} />
          <div className="grid gap-2 sm:grid-cols-4">
            <label className="text-xs text-[var(--text-secondary)]">Área
              <select className={input} value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value as Area })}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select>
            </label>
            <label className="text-xs text-[var(--text-secondary)]">Etapa
              <select className={input} value={form.etapa} onChange={(e) => setForm({ ...form, etapa: e.target.value as Etapa })}>{ETAPAS.map((x) => <option key={x} value={x}>{ETAPA_LABEL[x]}</option>)}</select>
            </label>
            <label className="text-xs text-[var(--text-secondary)]">Momento de P
              <select className={input} value={form.hito || ''} disabled={form.etapa !== 'P'} onChange={(e) => setForm({ ...form, hito: Number(e.target.value) || undefined })}>
                <option value="">Cualquiera</option>
                {PRESENCIA_HITOS.map((_, i) => <option key={i} value={i + 1}>{hitoLabel(i + 1)}</option>)}
              </select>
            </label>
            <label className="text-xs text-[var(--text-secondary)]">Nació con
              <input className={input} list="biblioteca-clientes" value={form.origen || ''} placeholder="Cliente (opcional)" onChange={(e) => setForm({ ...form, origen: e.target.value })} />
              <datalist id="biblioteca-clientes">{clientes.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-primary)]"><input type="checkbox" checked={form.estado === 'probado'} onChange={(e) => setForm({ ...form, estado: e.target.checked ? 'probado' : 'borrador' })} />Probado con un cliente real</label>
            <button type="button" onClick={guardar} disabled={subiendo} className="btn-solid-primary ml-auto px-3 py-1.5 text-sm">Guardar</button>
            <button type="button" onClick={() => setForm(null)} className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">Cancelar</button>
          </div>
          {formError && <p role="alert" className="text-xs text-rose-400">{formError}</p>}
        </section>
      )}
      {!form && formError && <p role="alert" className="text-xs text-rose-400">{formError}</p>}

      {/* Filtro por área */}
      <nav aria-label="Áreas" className="flex flex-wrap items-center gap-2">
        <button type="button" className={chip(!area)} aria-pressed={!area} onClick={() => setArea('')}>Todas</button>
        {AREAS.map((a) => <button key={a} type="button" className={chip(area === a)} aria-pressed={area === a} onClick={() => setArea(area === a ? '' : a)}>{a}</button>)}
      </nav>

      {error && <p role="alert" className="text-sm text-rose-400">No se pudo leer la Biblioteca: {error}</p>}
      {items === null && !error && <p className="text-sm text-[var(--text-tertiary)]">Cargando…</p>}
      {items !== null && items.length === 0 && (
        <div className="rounded-[22px] border border-dashed border-[var(--border-strong)] p-6 text-sm text-[var(--text-secondary)]">
          Todavía no hay recursos. Empezá por los que más repetís: <b className="text-[var(--text-primary)]">“Cómo darnos acceso a Meta Business”</b>, <b className="text-[var(--text-primary)]">“Cómo darnos acceso a Instagram”</b> o el Excel corto de cliente ideal.
        </div>
      )}

      {/* Lo que nació trabajando con un cliente */}
      {nuevos.length > 0 && (
        <section aria-label="Nació con un cliente" className="flex flex-wrap items-center gap-2.5 rounded-[22px] border border-[#FF8A3D44] px-4 py-4" style={{ background: 'linear-gradient(90deg, rgba(255,138,61,0.14), rgba(139,124,246,0.10))' }}>
          <span className="mr-2 flex flex-col gap-0.5">
            <span className="font-display text-lg font-bold text-[var(--text-primary)]">Nació con un cliente</span>
            <span className="text-xs text-[var(--text-secondary)]">lo que entregaste y guardaste. Si sirve para todos, pasalo a probado.</span>
          </span>
          {nuevos.map((r) => (
            <span key={r.id} className="flex items-center gap-2.5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-3 pr-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF8A3D] text-xs font-bold text-[#1A0E05]" title={r.origen}>{inicial(r.origen || '?')}</span>
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-[var(--text-primary)] hover:underline">{r.titulo}</a>
              <button type="button" onClick={() => cambiarEstado(r, 'probado')} className="h-8 rounded-[10px] bg-[#3DD68C] px-3 text-xs font-semibold text-[#04170D]">Pasar a probado</button>
            </span>
          ))}
        </section>
      )}

      {/* Una columna por etapa */}
      {items !== null && items.length > 0 && (
        <section aria-label="Recursos por etapa" className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {COLUMNAS.filter((c) => !etapa || c.id === etapa).map((c) => {
            const deEtapa = lista.filter((r) => r.etapa === c.id);
            return (
              <div key={c.id} className="flex flex-col gap-2.5">
                <button type="button" onClick={() => setEtapa(etapa === c.id ? '' : c.id)} aria-pressed={etapa === c.id}
                  className="flex h-12 items-center justify-between rounded-2xl px-4" style={{ background: `${c.color}22`, color: c.color === '#9A9DA6' ? 'var(--text-primary)' : c.color }}>
                  <span className="font-display text-base font-semibold">{c.titulo}</span>
                  <span className="font-display text-sm font-semibold opacity-80">{deEtapa.length}</span>
                </button>
                {deEtapa.length === 0 && <p className="px-1 text-xs text-[var(--text-tertiary)]">{texto || area ? 'Nada con ese filtro.' : 'Todavía nada.'}</p>}
                {deEtapa.map((r) => {
                  const tipo = tipoDeRecurso(r);
                  const col = colorDeRecurso(tipo);
                  const est = ESTADO_CHIP[r.estado];
                  const tienen = clientesConRecurso(projects, r);
                  const abierto = habilitando === r.id;
                  return (
                    <article key={r.id} className={`flex flex-col overflow-hidden rounded-[18px] border bg-[var(--bg-surface)] ${r.estado === 'archivado' ? 'border-dashed border-[var(--border-strong)] opacity-60' : 'border-[var(--border-subtle)]'}`}>
                      <div className="flex h-[72px] items-start justify-between border-b border-[var(--border-subtle)] p-2.5" style={{ background: `${col}22` }}>
                        <span className="rounded-lg px-2 py-1 text-[11px] font-bold" style={{ background: col, color: '#0E0F12' }}>{tipo}</span>
                        <span className="rounded-full px-2 py-1 text-[11px] font-semibold" style={{ background: est.bg, color: est.fg, border: r.estado === 'archivado' ? '1px solid var(--border-strong)' : undefined }}>{est.label}</span>
                      </div>
                      <div className="flex flex-col gap-2 p-3.5 pt-3">
                        <span className="text-[15px] font-medium leading-snug text-[var(--text-primary)]">{r.titulo}</span>
                        {r.descripcion && <p className="line-clamp-3 whitespace-pre-line text-xs text-[var(--text-secondary)]">{r.descripcion}</p>}
                        <span className="text-xs text-[var(--text-tertiary)]">{r.area}{r.hito ? ` · ${hitoLabel(r.hito)}` : ''}{r.origen ? ` · nació con ${r.origen}` : ''}</span>
                        <div className="flex min-h-[26px] items-center gap-1.5">
                          {tienen.slice(0, 4).map((n) => <span key={n} title={n} className="flex h-6 w-6 items-center justify-center rounded-full bg-[#5AA9FF] text-[11px] font-bold text-[#04121F]">{inicial(n)}</span>)}
                          <span className="text-xs text-[var(--text-tertiary)]">{tienen.length ? `Lo tiene${tienen.length > 1 ? 'n' : ''} ${tienen.join(', ')}` : 'Ningún cliente lo tiene'}</span>
                        </div>
                        <div className="flex gap-1.5">
                          <a href={r.url} target="_blank" rel="noopener noreferrer" className="flex h-10 flex-1 items-center justify-center gap-1 rounded-[10px] bg-[var(--bg-surface-muted)] text-xs font-semibold text-[var(--text-primary)]">Abrir <ExternalLink className="h-3 w-3 opacity-60" /></a>
                          {onUpdateProject && r.estado !== 'archivado' && (
                            <button type="button" onClick={() => setHabilitando(abierto ? null : r.id)} aria-expanded={abierto}
                              className="h-10 flex-1 rounded-[10px] text-xs font-semibold" style={abierto ? { background: '#FF8A3D', color: '#1A0E05' } : { border: '1px solid #FF8A3D', color: '#FF8A3D' }}>Habilitar a…</button>
                          )}
                        </div>
                        {abierto && (
                          <ul className="flex flex-col gap-1.5 pt-1" aria-label="Habilitar a un cliente">
                            {clientesPaf.length === 0 && <li className="text-[11px] text-[var(--text-tertiary)]">No hay clientes PAF activos.</li>}
                            {clientesPaf.map((p) => {
                              const m = modoDeRecurso(p, r.id);
                              return (
                                <li key={p.id} className="flex items-center gap-2 rounded-xl bg-[var(--bg-surface-muted)] p-1.5">
                                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF8A3D] text-[11px] font-bold text-[#1A0E05]">{inicial(p.clientName)}</span>
                                  <span className="flex-1 truncate text-[13px] text-[var(--text-primary)]">{p.clientName}</span>
                                  <BotonModo on={m === 'ver'} color="#3DD68C" onClick={() => habilitar(p, r, 'ver')}>{m === 'ver' ? '✓ Ve' : 'Ver'}</BotonModo>
                                  <BotonModo on={m === 'completar'} color="#5AA9FF" onClick={() => habilitar(p, r, 'completar')}>{m === 'completar' ? '✓ Completa' : 'Completar'}</BotonModo>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        <div className="flex gap-3 pt-0.5 text-[11px]">
                          <button type="button" onClick={() => { setForm({ ...r }); setFormError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="inline-flex items-center gap-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"><Pencil className="h-3 w-3" />Editar</button>
                          {r.estado === 'archivado'
                            ? <button type="button" onClick={() => cambiarEstado(r, 'borrador')} className="inline-flex items-center gap-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"><RotateCcw className="h-3 w-3" />Recuperar</button>
                            : <button type="button" onClick={() => cambiarEstado(r, 'archivado')} className="inline-flex items-center gap-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"><Archive className="h-3 w-3" />Archivar</button>}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            );
          })}
        </section>
      )}
      {(items || []).some((r) => r.estado === 'archivado') && (
        <label className="flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]"><input type="checkbox" checked={verArchivados} onChange={(e) => setVerArchivados(e.target.checked)} />Ver archivados</label>
      )}
    </div>
  );
};
