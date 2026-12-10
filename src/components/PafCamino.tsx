import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Plus, Trash2, User, Users } from 'lucide-react';
import type { AgendaMeeting, Project } from '../types';
import { newItemId } from '../panels/model';
import {
  ESTADO_PASO_LABEL, LETRA_ETAPA, PASOS_CAMINO, avanzarCamino, cambiarExtra, estadosDelCamino,
  pasosSiguientes, ponerEstado, sumarExtra, type EstadoPaso, type LetraEtapa, type PasoCamino,
} from '../portal/camino';
import { loadBiblioteca } from '../biblioteca/store';
import type { Recurso } from '../biblioteca/model';
import { republishIfPublished } from '../portal/store';
import { PRESENCIA_HITOS } from '../portal/model';
import { conHistorial } from '../portal/historial';
import { PafPedidos } from './PafPedidos';

export const COLOR_ETAPA: Record<LetraEtapa, string> = { P: '#FF8A3D', A: '#8B7CF6', F: '#3DD68C' };
const NOTA_ETAPA: Record<LetraEtapa, string> = { P: 'que se entienda qué hacen', A: 'que los encuentren', F: 'que cierren más' };

export function estiloEstacion(paso: PasoCamino, e: EstadoPaso, size = 34, sel = false): React.CSSProperties {
  const c = COLOR_ETAPA[paso.etapa];
  const base: React.CSSProperties = {
    width: size, height: size, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
    boxSizing: 'border-box', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: Math.round(size * 0.36),
  };
  const s: React.CSSProperties =
    e === 'hecho' ? { background: c, color: '#0B0C0F' }
      : e === 'ahora' ? { background: 'var(--bg-surface)', color: c, border: `${size > 40 ? 4 : 3}px solid ${c}`, boxShadow: `0 0 0 ${size > 40 ? 6 : 4}px ${c}33, 0 0 22px ${c}55` }
        : e === 'no' ? { background: 'transparent', color: 'var(--text-tertiary)', border: '2px dashed var(--border-strong)' }
          : { background: 'var(--bg-surface-muted)', color: 'var(--text-secondary)', border: '2px solid var(--border-strong)' };
  return { ...base, ...s, ...(sel ? { outline: '2px solid var(--text-primary)', outlineOffset: 4 } : {}) };
}

/** Qué está pendiente en el paso de ahora, en una línea (para la carta naranja) */
function situacion(project: Project, paso: PasoCamino): string {
  const tareas = (project.pafTareas || []).filter((t) => t.estado === 'habilitada' && (t.responsable || 'estudio') === 'estudio' && (!paso.tema || !t.tema || t.tema === paso.tema));
  if (tareas.length) {
    const fecha = tareas.map((t) => t.fecha).filter(Boolean).sort()[0];
    const dd = fecha ? ` · ${new Date(`${fecha}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' })}` : '';
    return `Le toca al estudio: ${tareas.length === 1 ? `«${tareas[0].titulo}»` : `${tareas.length} cosas`}${dd}`;
  }
  const revisar = (project.pafTareas || []).filter((t) => t.estado === 'enviada').length;
  if (revisar) return `Te toca revisar ${revisar === 1 ? 'lo que mandó' : `${revisar} cosas que mandó`}`;
  return `Está listo cuando: ${paso.listo.toLowerCase()}`;
}

/**
 * El camino de PAF del cliente (diseño de dic. 2026): carta grande con el paso de ahora, lo que viene,
 * el mapa con una línea por etapa y, al tocar un paso, qué hacés vos, qué hacen ellos y qué les habilitás.
 * Nada obliga: cada paso se marca a mano y entre medio se suman tareas sueltas.
 */
export const PafCamino: React.FC<{
  project: Project;
  meetings: AgendaMeeting[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  /** Para que el portal del estudio muestre el hito del paso nuevo */
  hitoPortal?: number;
  onHito?: (hito: number) => void;
  /** Abre el paso de ahora ya desplegado */
  abiertoDeEntrada?: boolean;
  /** "Lo que sigue", dentro de la misma carta (un solo bloque "Ahora", dic 2026) */
  sigue?: { texto: string; detalle?: string; boton?: string; onAccion?: () => void };
  /** "Está trabado": así la lista de clientes lo puede filtrar */
  trabado?: { on: boolean; onToggle: (on: boolean) => void };
}> = ({ project, meetings, onUpdateProject, hitoPortal, onHito, abiertoDeEntrada = false, sigue, trabado }) => {
  const estados = useMemo(() => estadosDelCamino(project), [project]);
  const ahora = PASOS_CAMINO.find((p) => estados[p.id] === 'ahora');
  const siguientes = useMemo(() => pasosSiguientes(project, 3), [project]);
  const [selId, setSelId] = useState<string | undefined>(ahora?.id);
  const [abierto, setAbierto] = useState(abiertoDeEntrada);
  // El mapa de los 15 pasos ocupa mucho: se abre a pedido
  const [verMapa, setVerMapa] = useState(false);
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
  const ver = (id: string) => { if (id === selId && abierto) setAbierto(false); else { setSelId(id); setAbierto(true); } };

  const avanzar = () => {
    if (!ahora) return;
    const { camino, siguiente } = avanzarCamino(project);
    save({ pafCamino: camino, ...conHistorial(project, `Camino: ${ahora.titulo} hecho${siguiente ? ` · ahora ${siguiente.titulo}` : ''}`) });
    if (siguiente) setSelId(siguiente.id);
    if (siguiente?.hito && onHito && siguiente.hito > (hitoPortal || 1)) onHito(siguiente.hito);
  };

  const extras = project.pafCamino?.extras?.[sel.id] || [];
  const e = estados[sel.id];
  const lineas = (['P', 'A', 'F'] as LetraEtapa[]).filter((L) => L === 'P' || PASOS_CAMINO.some((p) => p.etapa === L && estados[p.id] !== 'no'));
  const heroClase = ahora ? `cd-hero-${ahora.etapa.toLowerCase()}` : 'cd-hero-f';

  return (
    <section aria-label="El camino de PAF" className="space-y-3">
      {/* Ahora + después viene */}
      <div className="grid gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* Ahora: el paso del Camino (el único avance PAF) y lo que sigue, con su botón */}
        <div className={`relative overflow-hidden rounded-[26px] p-5 sm:p-6 ${heroClase}`}>
          <svg width="260" height="260" viewBox="0 0 100 100" aria-hidden className="pointer-events-none absolute -right-12 -top-14 opacity-[0.16]"><path d="M10 50h70M60 25l25 25-25 25" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em]" title={hitoPortal && PRESENCIA_HITOS[hitoPortal - 1] ? `En su portal: ${PRESENCIA_HITOS[hitoPortal - 1]}` : undefined}>{ahora ? `Ahora · paso ${ahora.n} de ${PASOS_CAMINO.length}` : 'El camino'}</p>
          <p className="mt-2 font-display text-[34px] font-bold leading-none tracking-[-0.03em] sm:text-[40px]">{ahora ? ahora.titulo : 'Todo hecho'}</p>
          <p className="mt-3 max-w-[480px] text-[15px] font-medium">{ahora ? situacion(project, ahora) : 'No queda ningún paso en "Después". Podés reabrir cualquiera.'}</p>
          {sigue && (
            <div className="relative mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-black/10 px-3.5 py-3">
              <div className="min-w-[10rem] flex-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] opacity-80">Lo que sigue</p>
                <p className="text-[15px] font-semibold leading-snug">{sigue.texto}</p>
                {sigue.detalle && <p className="text-xs opacity-85">{sigue.detalle}</p>}
              </div>
              {sigue.boton && sigue.onAccion && (
                <button type="button" onClick={sigue.onAccion} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#140A04] px-4 text-sm font-semibold text-[#FFE7D6] hover:opacity-90">
                  {sigue.boton}<ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
          {ahora && (
            <div className="relative mt-4 flex flex-wrap items-center gap-2">
              <button type="button" onClick={avanzar} className={`inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold hover:opacity-90 ${sigue?.boton ? 'border-2 border-current' : 'bg-[#140A04] text-[#FFE7D6]'}`}>
                Listo, pasar al siguiente<ArrowRight className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => { setSelId(ahora.id); setAbierto(!(abierto && selId === ahora.id)); }} aria-expanded={abierto && selId === ahora.id}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border-2 border-current px-4 text-sm font-semibold hover:bg-black/5">
                {abierto && selId === ahora.id ? 'Cerrar' : 'Ver qué incluye'}<ChevronDown className={`h-4 w-4 transition ${abierto && selId === ahora.id ? 'rotate-180' : ''}`} />
              </button>
              {/* En el celular "Después viene" se pliega: los 15 pasos quedan a un toque */}
              <button type="button" onClick={() => setVerMapa((v) => !v)} aria-expanded={verMapa} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold underline-offset-2 hover:underline md:hidden">
                {verMapa ? 'Ocultar los pasos' : `Ver los ${PASOS_CAMINO.length} pasos`}
              </button>
              {trabado && (
                <label className="ml-auto inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="h-4 w-4" checked={trabado.on} onChange={(ev) => trabado.onToggle(ev.target.checked)} />Está trabado
                </label>
              )}
            </div>
          )}
        </div>
        <div className="cd-card hidden flex-col gap-2 p-4 md:flex">
          <p className="cd-eyebrow">Después viene</p>
          {siguientes.length === 0 && <p className="text-sm text-[var(--text-tertiary)]">Nada más en el camino.</p>}
          {siguientes.map((p, i) => (
            <button key={p.id} type="button" onClick={() => ver(p.id)} className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2.5 text-left hover:border-[var(--border-strong)]">
              <span style={estiloEstacion(p, estados[p.id], 34)}>{p.n}</span>
              <span className="flex-1 text-[15px] font-medium text-[var(--text-primary)]">{p.titulo}</span>
              <span className="text-xs text-[var(--text-tertiary)]">{i === 0 ? 'después' : 'más adelante'}</span>
            </button>
          ))}
          <button type="button" onClick={() => setVerMapa((v) => !v)} aria-expanded={verMapa}
            className="mt-auto inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]">
            {verMapa ? 'Ocultar el camino' : `Ver los ${PASOS_CAMINO.length} pasos`}<ChevronDown className={`h-4 w-4 transition ${verMapa ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* Lo que le pedís en el paso (el de ahora, o el que abriste) */}
      {abierto && <PafPedidos project={project} meetings={meetings} onUpdateProject={onUpdateProject} paso={sel} biblio={biblio} esAhora={sel.id === ahora?.id} />}

      {/* El mapa: una línea por etapa, con flechas (a pedido) */}
      {verMapa && <div className="cd-card space-y-4 p-4 sm:p-5">
        {lineas.map((L) => (
          <div key={L} className="grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)]">
            <div className="flex flex-row items-baseline gap-2 rounded-2xl px-3 py-2 sm:flex-col sm:gap-1" style={{ background: `${COLOR_ETAPA[L]}1A`, borderLeft: `4px solid ${COLOR_ETAPA[L]}`, color: COLOR_ETAPA[L] }}>
              <span className="font-display text-2xl font-bold leading-none">{L}</span>
              <span className="text-[13px] font-semibold">{LETRA_ETAPA[L].nombre}</span>
              <span className="hidden text-[11px] opacity-80 sm:block">{NOTA_ETAPA[L]}</span>
            </div>
            <ol className="flex flex-wrap items-start gap-y-3">
              {PASOS_CAMINO.filter((p) => p.etapa === L).map((p, i, arr) => {
                const pe = estados[p.id];
                const n = (project.pafCamino?.extras?.[p.id] || []).filter((x) => !x.hecha).length;
                const elegido = abierto && sel.id === p.id;
                return (
                  <li key={p.id} className="flex items-start">
                    <button type="button" onClick={() => ver(p.id)} aria-label={`Paso ${p.n}: ${p.titulo} (${ESTADO_PASO_LABEL[pe]})`} aria-pressed={elegido}
                      className="flex w-[86px] flex-col items-center gap-1.5 rounded-xl py-1 hover:bg-[var(--bg-surface-muted)]">
                      <span style={estiloEstacion(p, pe, 46, elegido)}>{pe === 'hecho' ? <Check className="h-5 w-5" strokeWidth={3} /> : p.n}</span>
                      <span className={`text-center text-[11px] leading-tight ${pe === 'ahora' ? 'font-bold text-[var(--text-primary)]' : pe === 'no' ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-secondary)]'}`}>{p.titulo}</span>
                      {n > 0 && <span className="cd-chip bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]">+{n} tarea{n > 1 ? 's' : ''}</span>}
                    </button>
                    {i < arr.length - 1 && (
                      <svg width="26" height="46" viewBox="0 0 26 46" aria-hidden className="mt-1 shrink-0"><path d="M2 23h20M15 16l7 7-7 7" fill="none" stroke={pe === 'hecho' ? COLOR_ETAPA[L] : 'var(--border-strong)'} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
        <p className="text-center text-[11px] text-[var(--text-tertiary)]">El orden es una guía: cualquier paso se abre, se salta o se vuelve atrás a mano.</p>
      </div>}

      {/* El paso elegido, abierto */}
      {abierto && (
        <div className="cd-card space-y-4 p-4 sm:p-5" style={{ borderColor: `${COLOR_ETAPA[sel.etapa]}66`, boxShadow: `inset 0 3px 0 ${COLOR_ETAPA[sel.etapa]}` }}>
          <div className="flex flex-wrap items-center gap-3">
            <span style={estiloEstacion(sel, e, 48)}>{e === 'hecho' ? <Check className="h-5 w-5" strokeWidth={3} /> : sel.n}</span>
            <div className="min-w-0 flex-1">
              <p className="cd-eyebrow">{LETRA_ETAPA[sel.etapa].nombre} · {ESTADO_PASO_LABEL[e].toLowerCase()}</p>
              <p className="cd-title text-2xl">{sel.titulo}</p>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estado del paso">
              {(Object.keys(ESTADO_PASO_LABEL) as EstadoPaso[]).map((k) => (
                <button key={k} type="button" aria-pressed={e === k} onClick={() => save({ pafCamino: ponerEstado(project, sel.id, k) })}
                  className={`h-9 rounded-full border px-3.5 text-xs font-semibold ${e === k ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-surface)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--text-tertiary)]'}`}>{ESTADO_PASO_LABEL[k]}</button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-2xl p-4" style={{ background: '#FF8A3D14' }}>
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: '#FF8A3D' }}><User className="h-3.5 w-3.5" />Vos</p>
              <ul className="mt-2 space-y-1.5 text-sm text-[var(--text-primary)]">{sel.vos.map((v) => <li key={v}>{v}</li>)}</ul>
            </div>
            <div className="rounded-2xl p-4" style={{ background: '#5AA9FF14' }}>
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: '#5AA9FF' }}><Users className="h-3.5 w-3.5" />Ellos</p>
              <ul className="mt-2 space-y-1.5 text-sm text-[var(--text-primary)]">{sel.ellos.map((v) => <li key={v}>{v}</li>)}</ul>
            </div>
            <div className="flex flex-col rounded-2xl p-4" style={{ background: '#3DD68C14' }}>
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: '#3DD68C' }}><Check className="h-3.5 w-3.5" strokeWidth={3} />Está listo cuando</p>
              <p className="mt-2 font-display text-lg font-medium leading-snug text-[var(--text-primary)]">{sel.listo}</p>
            </div>
          </div>

          {/* Tareas sueltas de este paso */}
          <div className="space-y-2">
            <p className="cd-eyebrow">Lo nuestro en este paso (no lo ve)</p>
            {extras.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {extras.map((x) => (
                  <li key={x.id} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] py-1 pl-2.5 pr-1.5 text-xs">
                    <input type="checkbox" checked={!!x.hecha} onChange={() => save({ pafCamino: cambiarExtra(project.pafCamino, sel.id, x.id, 'tildar') })} aria-label={`Hecha: ${x.texto}`} />
                    <span className={x.hecha ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-primary)]'}>{x.texto}</span>
                    <button type="button" aria-label={`Borrar ${x.texto}`} onClick={() => save({ pafCamino: cambiarExtra(project.pafCamino, sel.id, x.id, 'borrar') })} className="text-[var(--text-tertiary)] hover:text-rose-400"><Trash2 className="h-3 w-3" /></button>
                  </li>
                ))}
              </ul>
            )}
            <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); if (!extra.trim()) return; save({ pafCamino: sumarExtra(project.pafCamino, sel.id, extra, newItemId()) }); setExtra(''); }}>
              <input value={extra} onChange={(ev) => setExtra(ev.target.value)} placeholder="Ej: revisar Meta Business con David" aria-label="Nueva tarea suelta"
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]" />
              <button type="submit" className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-dashed border-[var(--border-strong)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><Plus className="h-3.5 w-3.5" />Sumar tarea</button>
            </form>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </section>
  );
};

export function BotonModo({ on, color, onClick, title, children }: { on: boolean; color: string; onClick: () => void; title?: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} title={title}
      className="h-8 flex-1 rounded-lg border px-2 text-[11px] font-bold"
      style={on ? { background: color, borderColor: color, color: '#0B0C0F' } : { borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}>
      {children}
    </button>
  );
}
