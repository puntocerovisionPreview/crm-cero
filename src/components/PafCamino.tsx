import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Check, ExternalLink, Plus, Trash2 } from 'lucide-react';
import type { AgendaMeeting, Project } from '../types';
import { newItemId } from '../panels/model';
import {
  ESTADO_PASO_LABEL, LETRA_ETAPA, PASOS_CAMINO, avanzarCamino, cambiarExtra, estadosDelCamino, habilitarRecurso, modoDeRecurso,
  ponerEstado, recursosDelPaso, sumarExtra, type EstadoPaso, type LetraEtapa, type ModoHabilitar, type PasoCamino,
} from '../portal/camino';
import { loadBiblioteca } from '../biblioteca/store';
import type { Recurso } from '../biblioteca/model';
import { republishIfPublished } from '../portal/store';
import { conHistorial } from '../portal/historial';

const COLOR: Record<LetraEtapa, string> = { P: '#FF8A3D', A: '#8B7CF6', F: '#3DD68C' };

function bola(paso: PasoCamino, e: EstadoPaso, sel: boolean, size = 34): React.CSSProperties {
  const c = COLOR[paso.etapa];
  const base: React.CSSProperties = { width: size, height: size, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, flex: 'none', boxSizing: 'border-box' };
  const s: React.CSSProperties =
    e === 'hecho' ? { background: c, color: '#0B0C0F' }
      : e === 'ahora' ? { background: '#0B0C0F', color: c, border: `3px solid ${c}`, boxShadow: `0 0 0 4px ${c}33` }
        : e === 'no' ? { background: 'transparent', color: '#52525b', border: '2px dashed #3f3f46' }
          : { background: '#18181b', color: '#a1a1aa', border: '2px solid #3f3f46' };
  return { ...base, ...s, ...(sel ? { outline: '2px solid #f4f4f5', outlineOffset: 3 } : {}) };
}

/**
 * El camino de PAF del cliente: los pasos grandes con flechas, siempre uno en "Ahora".
 * Tocás un paso y ves qué hacés vos, qué hacen ellos y qué les habilitás de la Biblioteca.
 * Nada obliga: cada paso se marca a mano y entre medio se suman tareas sueltas.
 */
export const PafCamino: React.FC<{
  project: Project;
  meetings: AgendaMeeting[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  /** Para que el portal del estudio muestre el hito del paso nuevo */
  hitoPortal?: number;
  onHito?: (hito: number) => void;
}> = ({ project, meetings, onUpdateProject, hitoPortal, onHito }) => {
  const estados = useMemo(() => estadosDelCamino(project), [project]);
  const ahora = PASOS_CAMINO.find((p) => estados[p.id] === 'ahora');
  const [selId, setSelId] = useState<string | undefined>(ahora?.id);
  const sel = PASOS_CAMINO.find((p) => p.id === selId) || ahora || PASOS_CAMINO[0];
  const [biblio, setBiblio] = useState<Recurso[] | null>(null);
  const [extra, setExtra] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { loadBiblioteca().then(setBiblio).catch(() => setBiblio([])); }, []);
  useEffect(() => { if (ahora && !selId) setSelId(ahora.id); }, [ahora, selId]);

  const save = (updates: Partial<Project>, republicar = false) => {
    setError('');
    onUpdateProject(project.id, updates);
    if (republicar) republishIfPublished({ ...project, ...updates }, meetings).catch((e: Error) => setError(e.message));
  };

  const avanzar = () => {
    if (!ahora) return;
    const { camino, siguiente } = avanzarCamino(project);
    save({ pafCamino: camino, ...conHistorial(project, `Camino: ${ahora.titulo} hecho${siguiente ? ` · ahora ${siguiente.titulo}` : ''}`) });
    if (siguiente) setSelId(siguiente.id);
    if (siguiente?.hito && onHito && siguiente.hito > (hitoPortal || 1)) onHito(siguiente.hito);
  };

  const habilitar = (r: Recurso, modo: ModoHabilitar) => {
    try {
      const cambios = habilitarRecurso(project, r, modo, {
        id: newItemId(), ahora: new Date().toISOString(), tema: sel.tema,
        grupo: sel.etapa === 'P' ? 'Para esta etapa' : LETRA_ETAPA[sel.etapa].nombre,
      });
      const antes = modoDeRecurso(project, r.id);
      const nota = antes === modo ? `Le sacó «${r.titulo}»` : modo === 'ver' ? `Le habilitó para ver «${r.titulo}»` : `Le habilitó para completar «${r.titulo}»`;
      save({ ...cambios, ...conHistorial(project, nota) }, true);
    } catch (e) { setError((e as Error).message); }
  };

  const recursos = biblio ? recursosDelPaso(biblio, sel).slice(0, 8) : [];
  const extras = project.pafCamino?.extras?.[sel.id] || [];
  const e = estados[sel.id];

  const etapasVisibles = (['P', 'A', 'F'] as LetraEtapa[]).filter((L) => L === 'P' || PASOS_CAMINO.some((p) => p.etapa === L && estados[p.id] !== 'no'));

  return (
    <section aria-label="El camino de PAF" className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3 sm:p-4 space-y-3">
      {/* Ahora: lo único que hay que mirar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">El camino · {ahora ? `ahora, paso ${ahora.n}` : 'terminado'}</p>
          <p className="text-lg font-bold text-zinc-100" style={{ fontFamily: "'Space Grotesk', Inter, sans-serif" }}>{ahora ? ahora.titulo : 'Todo hecho'}</p>
        </div>
        {ahora && (
          <button type="button" onClick={avanzar} className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-zinc-950" style={{ background: COLOR[ahora.etapa] }}>
            Listo, pasar al siguiente<ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* El mapa: una línea por etapa, con flechas */}
      <div className="space-y-2.5">
        {etapasVisibles.map((L) => (
          <div key={L} className="flex items-start gap-2">
            <span className="mt-1.5 w-5 shrink-0 text-center text-sm font-bold" style={{ color: COLOR[L] }} title={LETRA_ETAPA[L].nombre}>{L}</span>
            <ol className="flex flex-1 flex-wrap items-start gap-y-2">
              {PASOS_CAMINO.filter((p) => p.etapa === L).map((p, i, arr) => {
                const pe = estados[p.id];
                const n = (project.pafCamino?.extras?.[p.id] || []).filter((x) => !x.hecha).length;
                return (
                  <li key={p.id} className="flex items-start">
                    <button type="button" onClick={() => setSelId(p.id)} aria-label={`Paso ${p.n}: ${p.titulo} (${ESTADO_PASO_LABEL[pe]})`} aria-pressed={sel.id === p.id}
                      className="flex w-[74px] flex-col items-center gap-1 rounded-lg py-0.5 hover:bg-white/[0.03]">
                      <span style={bola(p, pe, sel.id === p.id)}>{pe === 'hecho' ? <Check className="h-4 w-4" /> : p.n}</span>
                      <span className={`text-center text-[10px] leading-tight ${pe === 'ahora' ? 'font-bold text-zinc-100' : pe === 'no' ? 'text-zinc-600 line-through' : 'text-zinc-400'}`}>{p.titulo}</span>
                      {n > 0 && <span className="rounded-full bg-zinc-800 px-1.5 text-[9px] text-zinc-300">+{n} tarea{n > 1 ? 's' : ''}</span>}
                    </button>
                    {i < arr.length - 1 && <ArrowRight className="mt-2.5 h-4 w-4 shrink-0" style={{ color: pe === 'hecho' ? COLOR[L] : '#3f3f46' }} aria-hidden />}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>

      {/* El paso elegido */}
      <div className="rounded-xl border bg-zinc-900/60 p-3 space-y-3" style={{ borderColor: `${COLOR[sel.etapa]}55`, boxShadow: `inset 0 2px 0 ${COLOR[sel.etapa]}` }}>
        <div className="flex flex-wrap items-center gap-2">
          <span style={bola(sel, e, false, 30)}>{e === 'hecho' ? <Check className="h-4 w-4" /> : sel.n}</span>
          <p className="min-w-0 flex-1 text-sm font-bold text-zinc-100">{sel.titulo}<span className="ml-2 text-[11px] font-normal text-zinc-500">{LETRA_ETAPA[sel.etapa].nombre}</span></p>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Estado del paso">
            {(Object.keys(ESTADO_PASO_LABEL) as EstadoPaso[]).map((k) => (
              <button key={k} type="button" aria-pressed={e === k} onClick={() => save({ pafCamino: ponerEstado(project, sel.id, k) })}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${e === k ? 'border-zinc-100 bg-zinc-100 text-zinc-950' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}>{ESTADO_PASO_LABEL[k]}</button>
            ))}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg bg-orange-400/[0.07] p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-orange-300">Vos</p>
            <ul className="mt-1 space-y-0.5 text-xs text-zinc-200">{sel.vos.map((v) => <li key={v}>{v}</li>)}</ul>
          </div>
          <div className="rounded-lg bg-sky-400/[0.07] p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-sky-300">Ellos</p>
            <ul className="mt-1 space-y-0.5 text-xs text-zinc-200">{sel.ellos.map((v) => <li key={v}>{v}</li>)}</ul>
          </div>
          <div className="rounded-lg bg-emerald-400/[0.07] p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-300">Está listo cuando</p>
            <p className="mt-1 text-xs text-zinc-200">{sel.listo}</p>
          </div>
        </div>

        {/* Les habilitás: de la Biblioteca al cliente, en un toque */}
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-zinc-400"><BookOpen className="h-3 w-3" />Les habilitás de la Biblioteca</p>
          {biblio === null && <p className="text-[11px] text-zinc-500">Cargando…</p>}
          {biblio && recursos.length === 0 && <p className="text-[11px] text-zinc-500">No hay recursos de la Biblioteca para este paso. Cargalos en Clientes › Biblioteca con su etapa{sel.hito ? ` y el hito ${sel.hito}` : ''}.</p>}
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {recursos.map((r) => {
              const m = modoDeRecurso(project, r.id);
              return (
                <li key={r.id} className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 px-2.5 py-1.5">
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-xs text-zinc-200 hover:text-sky-300" title={r.titulo}>
                    {r.titulo}{r.estado === 'borrador' ? <span className="text-zinc-500"> (borrador)</span> : null} <ExternalLink className="inline h-3 w-3 opacity-50" />
                  </a>
                  <button type="button" onClick={() => habilitar(r, 'ver')} aria-pressed={m === 'ver'} title="Aparece en su portal para mirar"
                    className={`shrink-0 rounded-md border px-2 py-1 text-[10px] font-bold ${m === 'ver' ? 'border-emerald-400 bg-emerald-400 text-zinc-950' : 'border-zinc-700 text-zinc-300 hover:border-emerald-400/60'}`}>{m === 'ver' ? '✓ Lo ve' : 'Para ver'}</button>
                  <button type="button" onClick={() => habilitar(r, 'completar')} aria-pressed={m === 'completar'} title="Le aparece como tarea, con el botón Terminé"
                    className={`shrink-0 rounded-md border px-2 py-1 text-[10px] font-bold ${m === 'completar' ? 'border-sky-400 bg-sky-400 text-zinc-950' : 'border-zinc-700 text-zinc-300 hover:border-sky-400/60'}`}>{m === 'completar' ? '✓ Completa' : 'Para completar'}</button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Tareas sueltas de este paso (no cambian el camino) */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">Tareas sueltas en este paso</p>
          {extras.length > 0 && (
            <ul className="space-y-1">
              {extras.map((x) => (
                <li key={x.id} className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={!!x.hecha} onChange={() => save({ pafCamino: cambiarExtra(project.pafCamino, sel.id, x.id, 'tildar') })} aria-label={`Hecha: ${x.texto}`} />
                  <span className={`flex-1 ${x.hecha ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}>{x.texto}</span>
                  <button type="button" aria-label={`Borrar ${x.texto}`} onClick={() => save({ pafCamino: cambiarExtra(project.pafCamino, sel.id, x.id, 'borrar') })} className="text-zinc-600 hover:text-rose-300"><Trash2 className="h-3 w-3" /></button>
                </li>
              ))}
            </ul>
          )}
          <form className="flex gap-1.5" onSubmit={(ev) => { ev.preventDefault(); if (!extra.trim()) return; save({ pafCamino: sumarExtra(project.pafCamino, sel.id, extra, newItemId()) }); setExtra(''); }}>
            <input value={extra} onChange={(ev) => setExtra(ev.target.value)} placeholder="Ej: revisar Meta Business con David" aria-label="Nueva tarea suelta"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600" />
            <button type="submit" className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-800 px-2.5 text-[11px] font-bold text-zinc-200 hover:bg-zinc-700"><Plus className="h-3 w-3" />Sumar</button>
          </form>
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    </section>
  );
};
