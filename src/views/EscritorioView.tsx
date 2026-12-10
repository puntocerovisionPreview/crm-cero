import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, BookOpen, CalendarDays, ChevronDown, Lock, MessageSquare, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import type { AgendaMeeting, AgendaTask, IncomeRecord, Project, WeeklyMission } from '../types';
import { getCollectedEntries, monthMatcher } from '../utils/ledger';
import { DEFAULT_USD_RATE } from '../utils/currency';
import { carrilesDe } from '../components/PafCarriles';
import { ObjetivosSemana } from '../components/ObjetivosSemana';
import { esReunionPersonal } from '../utils/missions';
import { estadosDelCamino } from '../portal/camino';
import { useVisitas } from '../portal/useVisitas';
import { saludCliente } from '../portal/salud';
import { pasoAhora, pasosSiguientes } from '../portal/camino';
import { newItemId } from '../panels/model';
import { safeHttpsUrl } from '../portal/model';
import {
  LINKS_SUGERIDOS, accesosDeCliente, chatDeCliente, clientesDelEscritorio, hitoLabel, lunesDe, recursosParaHito,
  type EscritorioDoc, type LinkEscritorio, type Recurso,
} from '../biblioteca/model';
import { loadBiblioteca, saveEscritorio, subscribeEscritorio } from '../biblioteca/store';

const input = 'w-full rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]';
const pill = 'inline-flex h-8 items-center gap-1 rounded-[10px] bg-[var(--bg-surface-muted)] px-2.5 text-xs text-[var(--text-primary)] hover:ring-1 hover:ring-[var(--border-strong)]';
const META_USD = 3000;
const META_PAF = 4;
/** Estos dos quedan a la vista en cada cliente; el resto va en "Abrir ▾" */
const A_LA_VISTA = ['Ficha', 'WhatsApp'];

/**
 * Mi escritorio: lo que se abre todos los días, en una pantalla.
 * Arriba la plata en una franja, "Esta semana quiero lograr" (la misma lista que Semana y Hoy),
 * los clientes y lo de hoy. En el celular, los clientes van antes que la semana.
 */
export const EscritorioView: React.FC<{
  projects: Project[]; meetings?: AgendaMeeting[]; incomes?: IncomeRecord[]; tasks?: AgendaTask[]; usdRate?: number;
  navigate: (path: string) => void; showToast: (msg: string) => void; onUpdateProject?: (id: string, updates: Partial<Project>) => void;
  /** Objetivos de la semana (misiones): la misma lista que Semana y Hoy */
  missions?: WeeklyMission[]; onSaveMission?: (m: WeeklyMission) => void;
  /** Pagos de Mercado Pago que llegaron y todavía no se registraron */
  pagosSinRegistrar?: number;
}> = ({ projects, meetings = [], incomes = [], tasks = [], usdRate = DEFAULT_USD_RATE, navigate, showToast, onUpdateProject, missions = [], onSaveMission, pagosSinRegistrar = 0 }) => {
  const visitas = useVisitas();
  const today = new Date().toLocaleDateString('en-CA');
  const [doc, setDoc] = useState<EscritorioDoc | null>(null);
  const [recursos, setRecursos] = useState<Recurso[]>([]);
  const [error, setError] = useState('');
  const [editLinks, setEditLinks] = useState<LinkEscritorio[] | null>(null);
  /** Asana y chat de Claude de un cliente (se guardan en su ficha) */
  const [editCliente, setEditCliente] = useState<{ id: string; asana: string; chat: string } | null>(null);
  const guardarCliente = () => {
    if (!editCliente || !onUpdateProject) return;
    const asana = editCliente.asana.trim();
    if (asana && !safeHttpsUrl(asana)) { setError('El link de Asana tiene que empezar con https://'); return; }
    onUpdateProject(editCliente.id, { asanaUrl: asana ? safeHttpsUrl(asana)! : '', chatClaude: editCliente.chat.trim() });
    setEditCliente(null);
    showToast('Guardado en su ficha');
  };

  useEffect(() => subscribeEscritorio(setDoc, (e) => setError(e.message)), []);
  // Una lectura con caché (la comparte con la ficha del cliente): no queda escuchando la Biblioteca
  useEffect(() => { loadBiblioteca().then(setRecursos).catch(() => undefined); }, []);

  const clientes = useMemo(() => clientesDelEscritorio(projects), [projects]);
  // Tu ingreso del mes, en dólares (lo cobrado en pesos se pasa al dólar del día)
  const ingresoMes = useMemo(() => {
    const entries = getCollectedEntries(incomes, projects, monthMatcher(today.slice(0, 7)));
    return Math.round(entries.reduce((t, e) => t + (e.currency === 'USD' ? e.amount : e.amount / (usdRate || DEFAULT_USD_RATE)), 0));
  }, [incomes, projects, today, usdRate]);
  const pafActivos = clientes.filter((p) => p.serviceType === 'paf' && !enPausa(p)).length;
  // Hoy y los próximos 7 días: reuniones y tareas con fecha, más lo que te mandaron para revisar
  const hoy = useMemo(() => {
    const hasta = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA');
    const nombre = (id?: string) => projects.find((p) => p.id === id)?.clientName;
    const items: { id: string; fecha: string; hora?: string; titulo: string; sub?: string; tipo: 'reunion' | 'personal' | 'tarea' | 'revisar'; ir?: string }[] = [
      // Las reuniones de Google sin título son tu calendario personal: no ocupan lugar acá (están en Calendario)
      ...meetings.filter((m) => !m.completed && m.date >= today && m.date <= hasta && !esReunionPersonal(m)).map((m) => {
        const personal = esReunionPersonal(m);
        return { id: m.id, fecha: m.date, hora: m.time, titulo: personal ? 'Personal' : m.title, sub: nombre(m.projectId), tipo: (personal ? 'personal' : 'reunion') as 'personal' | 'reunion', ir: m.projectId ? `/clientes/${m.projectId}` : undefined };
      }),
      ...tasks.filter((t) => !t.completed && t.date && t.date <= hasta).map((t) => ({ id: t.id, fecha: t.date < today ? today : t.date, hora: t.time, titulo: t.title, sub: t.date < today ? 'atrasada' : undefined, tipo: 'tarea' as const })),
      ...clientes.flatMap((p) => (p.pafTareas || []).filter((t) => t.estado === 'enviada').map((t) => ({ id: `${p.id}-${t.id}`, fecha: today, titulo: `Revisar: ${t.titulo}`, sub: p.clientName, tipo: 'revisar' as const, ir: `/clientes/${p.id}` }))),
    ];
    return items.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora || '99').localeCompare(b.hora || '99')).slice(0, 12);
  }, [meetings, tasks, clientes, projects, today]);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const guardar = (updates: Partial<EscritorioDoc>, msg: string) =>
    saveEscritorio(updates).then(() => showToast(msg)).catch((e: Error) => setError(e.message));

  const guardarLinks = () => {
    if (!editLinks) return;
    const malos = editLinks.filter((l) => l.url.trim() && !safeHttpsUrl(l.url));
    if (malos.length) { setError(`El link de "${malos[0].nombre || 'sin nombre'}" tiene que empezar con https://`); return; }
    guardar({ links: editLinks.filter((l) => l.nombre.trim() && l.url.trim()).map((l) => ({ ...l, nombre: l.nombre.trim(), url: safeHttpsUrl(l.url)! })) }, 'Accesos guardados');
    setEditLinks(null);
  };

  const fechaLarga = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  const pct = Math.min(100, (ingresoMes / META_USD) * 100);
  const lunes = lunesDe(new Date());

  return (
    // Una grilla: en la compu la semana va arriba de clientes + hoy; en el celular los clientes van primero
    <div className="mx-auto grid max-w-7xl items-start gap-5 px-4 py-4 sm:py-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      {error && <p role="alert" className="text-sm text-rose-400 lg:col-span-2">{error}</p>}

      {/* Barra superior: fecha y lanzador de herramientas */}
      <header className="order-none flex flex-wrap items-center gap-4 lg:col-span-2">
        <div className="flex flex-1 basis-60 items-baseline gap-3.5">
          <span className="font-display text-[26px] font-bold tracking-tight text-[var(--text-primary)]">.CERO</span>
          <span className="text-sm first-letter:uppercase text-[var(--text-secondary)]">{fechaLarga}</span>
        </div>
        {!editLinks && (
          <nav aria-label="Herramientas" className="flex flex-wrap items-center gap-2">
            {(doc?.links || []).map((l, i) => (
              <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="flex h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]">
                <span className="h-2 w-2 rounded-full" style={{ background: ['#FFB37D', '#9FD0FF', '#7BE3B0', '#C9C3FF'][i % 4] }} aria-hidden />{l.nombre}
              </a>
            ))}
            {/* Biblioteca: secundaria, como los demás accesos */}
            <button type="button" onClick={() => navigate('/biblioteca')} className="flex h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"><BookOpen className="h-4 w-4 text-[var(--text-secondary)]" />Biblioteca</button>
            <button type="button" aria-label="Editar herramientas" title="Editar herramientas" onClick={() => setEditLinks((doc?.links.length ? doc.links : LINKS_SUGERIDOS.map((nombre) => ({ id: newItemId(), nombre, url: '' }))).map((l) => ({ ...l })))} className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-tertiary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"><Pencil className="h-4 w-4" /></button>
          </nav>
        )}
      </header>
      {editLinks && (
        <section className="cd-card space-y-1.5 p-4 lg:col-span-2" aria-label="Editar herramientas">
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Tus herramientas</h2>
          {editLinks.map((l) => (
            <div key={l.id} className="grid gap-1.5 sm:grid-cols-[220px_1fr_auto]">
              <input className={input} value={l.nombre} placeholder="Nombre" onChange={(e) => setEditLinks(editLinks.map((x) => (x.id === l.id ? { ...x, nombre: e.target.value } : x)))} />
              <input className={input} value={l.url} placeholder="https://" onChange={(e) => setEditLinks(editLinks.map((x) => (x.id === l.id ? { ...x, url: e.target.value } : x)))} />
              <button type="button" aria-label="Quitar" onClick={() => setEditLinks(editLinks.filter((x) => x.id !== l.id))} className="px-1 text-[var(--text-tertiary)] hover:text-rose-400"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          <div className="flex items-center gap-3 pt-1">
            <button type="button" onClick={() => setEditLinks([...editLinks, { id: newItemId(), nombre: '', url: '' }])} className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><Plus className="h-3 w-3" />Agregar</button>
            <span className="text-[11px] text-[var(--text-tertiary)]">Los que quedan sin link no se guardan.</span>
            <button type="button" onClick={guardarLinks} className="btn-solid-primary ml-auto px-3 py-1.5 text-sm">Guardar</button>
            <button type="button" onClick={() => setEditLinks(null)} className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">Cancelar</button>
          </div>
        </section>
      )}

      {/* La plata y los PAF activos: una franja chica */}
      <section aria-label="Meta del mes" className="cd-card order-1 flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 lg:col-span-2">
        <div className="min-w-[200px] flex-1 space-y-1.5">
          <div className="flex items-baseline justify-between gap-2 text-[13px] text-[var(--text-secondary)]">
            <span><span className="font-display text-lg font-semibold text-[var(--text-primary)]">USD {ingresoMes.toLocaleString('es-AR')}</span> cobrado este mes</span>
            <span className="text-[11px] text-[var(--text-tertiary)]">meta {META_USD.toLocaleString('es-AR')}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-surface-muted)]" title={`Los pesos, al dólar de ${Math.round(usdRate).toLocaleString('es-AR')}`}><div className="h-full rounded-full bg-[#FF8A3D]" style={{ width: `${Math.max(pct, ingresoMes > 0 ? 2 : 0)}%` }} /></div>
          {pagosSinRegistrar > 0 && (
            <button type="button" onClick={() => navigate('/dinero')} className="inline-flex items-center gap-1.5 text-left text-xs font-medium text-[#D9A02F] hover:underline">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />Tenés {pagosSinRegistrar} {pagosSinRegistrar === 1 ? 'pago sin registrar' : 'pagos sin registrar'}: el ingreso del mes puede ser mayor →
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[13px] text-[var(--text-secondary)]">PAF activos</span>
          {Array.from({ length: Math.max(META_PAF, pafActivos) }, (_, i) => (
            <span key={i} className="h-4 w-4 rounded-full" style={i < pafActivos ? { background: '#FF8A3D' } : { border: '2px dashed var(--border-strong)' }} />
          ))}
          <span className="font-display text-base font-semibold text-[var(--text-primary)]">{pafActivos} de {META_PAF}</span>
        </div>
      </section>

      {/* Esta semana quiero lograr: la misma lista que Semana y Hoy */}
      <div className="order-3 lg:order-2 lg:col-span-2">
        {onSaveMission ? (
          <ObjetivosSemana
            weekStart={lunes}
            missions={missions}
            projects={projects}
            escritorio={doc}
            onSave={onSaveMission}
            onOpen={(id) => navigate(`/semana/mision/${id}`)}
            onVerSemana={() => navigate('/semana')}
          />
        ) : (
          <p className="cd-card p-4 text-sm text-[var(--text-tertiary)]">Tus objetivos de la semana están en <button type="button" className="underline" onClick={() => navigate('/semana')}>Semana</button>.</p>
        )}
      </div>

      {/* Clientes */}
      <section aria-label="Clientes" className="order-2 min-w-0 space-y-3.5 lg:order-3 lg:col-start-1">
        <h2 className="font-display text-[22px] font-semibold text-[var(--text-primary)]">Clientes</h2>
        {clientes.length === 0 && <p className="text-sm text-[var(--text-tertiary)]">No hay clientes activos.</p>}
        <ul className="grid gap-3.5 xl:grid-cols-2">
          {clientes.map((p) => {
            const accesos = accesosDeCliente(p, origin);
            const visibles = accesos.filter((a) => A_LA_VISTA.includes(a.nombre));
            const resto = accesos.filter((a) => !A_LA_VISTA.includes(a.nombre));
            const hito = p.pafPortal?.hito;
            const sugeridos = p.serviceType === 'paf' && hito ? recursosParaHito(recursos, hito).slice(0, 3) : [];
            const pausa = enPausa(p);
            const salud = saludCliente(p, { meetings, visita: p.pafClienteId ? visitas.get(p.pafClienteId) : undefined, today });
            const luz = SEMAFORO[salud.nivel];
            const paso = p.serviceType === 'paf' ? pasoAhora(p) : undefined;
            const despues = paso ? pasosSiguientes(p, 1)[0] : undefined;
            const carriles = carrilesDe(p, today);
            const estados = p.serviceType === 'paf' ? Object.values(estadosDelCamino(p)) : [];
            const enJuego = estados.filter((e) => e !== 'no').length;
            const avance = enJuego ? estados.filter((e) => e === 'hecho').length / enJuego : 0;
            return (
              <li key={p.id} className="flex min-w-0 flex-col gap-4 rounded-[22px] border p-4 sm:p-5"
                style={pausa ? { borderStyle: 'dashed', borderColor: 'var(--border-strong)', background: 'var(--bg-app)' } : { borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}>
                <div className="flex items-center gap-3 sm:gap-4">
                  <Anillo valor={avance} centro={paso ? String(paso.n) : pausa ? '‖' : '·'} apagado={pausa} />
                  <div className="min-w-0 flex-1">
                    {/* Sin cortar el nombre: si es largo, baja de línea */}
                    <button type="button" onClick={() => navigate(`/clientes/${p.id}`)} className="block max-w-full break-words text-left font-display text-[19px] font-semibold leading-tight text-[var(--text-primary)] hover:underline sm:text-[21px]">{p.clientName}</button>
                    <div className="break-words text-[13px] text-[var(--text-secondary)]">{p.pafClienteId || p.serviceType?.toUpperCase()}{paso ? ` · paso ${paso.n} · ${paso.titulo}` : hito ? ` · ${hitoLabel(hito)}` : ''}</div>
                    <div className="mt-1.5">{pausa
                      ? <span className="cd-chip shrink-0" style={{ background: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}>Pausado</span>
                      : <span className="cd-chip shrink-0 gap-1.5" style={{ background: `${luz.color}24`, color: luz.color }} title={salud.motivos.map((m) => m.texto).join(' · ') || 'Al día'}><span className="h-2 w-2 rounded-full" style={{ background: luz.color }} />{luz.label}</span>}</div>
                  </div>
                </div>
                {!pausa && salud.motivos[0] && <p className="-mt-2 text-xs" style={{ color: luz.color }}>{salud.motivos[0].texto}{salud.motivos.length > 1 ? ` (+${salud.motivos.length - 1})` : ''}</p>}
                {paso && !pausa && (
                  <button type="button" onClick={() => navigate(`/clientes/${p.id}`)} className="flex items-center gap-2.5 rounded-[14px] border-l-[3px] border-[#FF8A3D] px-3.5 py-3 text-left" style={{ background: 'linear-gradient(90deg, rgba(255,138,61,0.22), rgba(255,138,61,0.04))' }}>
                    <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#FF8A3D]">Próximo</span>
                    <span className="flex-1 text-sm font-medium text-[var(--text-primary)]">{despues ? despues.titulo : 'Cerrar el paso de ahora'}</span>
                  </button>
                )}
                {!pausa && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1 rounded-[14px] bg-[#5AA9FF]/10 px-3.5 py-3">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5AA9FF]">Le toca al estudio</span>
                      <span className="text-sm text-[var(--text-primary)]">{carriles.estudio[0] ? `${carriles.estudio[0].titulo}${carriles.estudio.length > 1 ? ` (+${carriles.estudio.length - 1})` : ''}` : 'Nada pendiente'}</span>
                    </div>
                    <div className="flex flex-col gap-1 rounded-[14px] bg-[#FF8A3D]/10 px-3.5 py-3">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FF8A3D]">Te toca a vos</span>
                      <span className="text-sm text-[var(--text-primary)]">{carriles.nos[0] ? `${carriles.nos[0].titulo}${carriles.nos.length > 1 ? ` (+${carriles.nos.length - 1})` : ''}` : 'Nada pendiente'}</span>
                    </div>
                  </div>
                )}
                {/* Ficha y WhatsApp a la vista; Drive, Asana, portal, chat de Claude y Biblioteca en "Abrir ▾" */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {visibles.map((a) => (
                    <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" className={pill} title={a.interno ? 'Interno: no se comparte con el cliente' : undefined}>
                      {a.interno && <Lock className="h-3 w-3 text-[#F5B942]" />}{a.nombre}
                    </a>
                  ))}
                  {accesos.length === 0 && <span className="text-xs text-[var(--text-tertiary)]">Sin links cargados: cargalos en su ficha.</span>}
                </div>
                <details className="group -mt-2">
                  <summary className={`${pill} w-fit cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden`}>Abrir<ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" /></summary>
                  <div className="mt-2.5 space-y-2.5 rounded-xl border border-[var(--border-subtle)] p-2.5">
                    {resto.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {resto.map((a) => (
                          <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" className={pill} title={a.interno ? 'Interno: no se comparte con el cliente' : undefined}>
                            {a.interno && <Lock className="h-3 w-3 text-[#F5B942]" />}{a.nombre}
                          </a>
                        ))}
                      </div>
                    )}
                    {editCliente?.id === p.id ? (
                      <div className="space-y-1.5">
                        <input className={input} value={editCliente.asana} placeholder="Link de su proyecto en Asana (https://app.asana.com/…)" onChange={(e) => setEditCliente({ ...editCliente, asana: e.target.value })} />
                        <input className={input} value={editCliente.chat} placeholder={`Chat de Claude (ej. 06_CLIENTES/${p.clientName.split(' ')[0]})`} onChange={(e) => setEditCliente({ ...editCliente, chat: e.target.value })} />
                        <div className="flex items-center gap-3">
                          <button type="button" onClick={guardarCliente} className="btn-solid-primary px-3 py-1 text-xs">Guardar</button>
                          <button type="button" onClick={() => setEditCliente(null)} className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">Cancelar</button>
                        </div>
                      </div>
                    ) : (
                      <p className="flex flex-wrap items-center gap-1 text-[11px] text-[var(--text-tertiary)]">
                        <MessageSquare className="h-3 w-3" />Chat de Claude: <code className="break-all text-[var(--text-secondary)]">{chatDeCliente(p)}</code>
                        {onUpdateProject && <button type="button" onClick={() => setEditCliente({ id: p.id, asana: p.asanaUrl || '', chat: p.chatClaude || '' })} className="ml-auto inline-flex items-center gap-1 hover:text-[var(--text-primary)]"><Pencil className="h-3 w-3" />{p.asanaUrl ? 'Asana y chat' : 'Sumar Asana y chat'}</button>}
                      </p>
                    )}
                    {sugeridos.length > 0 && !pausa && (
                      <div>
                        <p className="text-[11px] text-[var(--text-tertiary)]">De la Biblioteca para esta etapa:</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {sugeridos.map((r) => <a key={r.id} href={r.url} target="_blank" rel="noopener noreferrer" className={pill}><BookOpen className="h-3 w-3" />{r.titulo}</a>)}
                        </div>
                      </div>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={() => navigate('/clientes')} className="flex h-14 w-full items-center justify-center gap-2 rounded-[18px] border border-dashed border-[var(--border-strong)] text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><Plus className="h-4 w-4" />Nuevo cliente</button>
      </section>

      {/* Hoy, en una columna */}
      <aside aria-label="Hoy" className="order-4 min-w-0 space-y-3.5 lg:col-start-2">
        <h2 className="font-display text-[22px] font-semibold text-[var(--text-primary)]">Hoy</h2>
        <div className="cd-card divide-y divide-[var(--border-subtle)] overflow-hidden">
          {hoy.length === 0 && <p className="p-4 text-sm text-[var(--text-tertiary)]">Nada con fecha para esta semana.</p>}
          {hoy.map((h) => {
            const dia = h.fecha === today ? (h.hora || 'hoy') : new Date(`${h.fecha}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' });
            const color = h.tipo === 'reunion' ? '#8B7CF6' : h.tipo === 'personal' ? 'var(--text-tertiary)' : h.tipo === 'revisar' ? '#F5B942' : h.sub === 'atrasada' ? '#F43F5E' : '#5AA9FF';
            const Fila = h.ir ? 'button' : 'div';
            return (
              <Fila key={h.id} {...(h.ir ? { type: 'button' as const, onClick: () => navigate(h.ir!) } : {})} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[var(--bg-surface-muted)]">
                <span className="w-14 shrink-0 pt-0.5 text-xs font-semibold tabular-nums" style={{ color }}>{dia}</span>
                <span className="min-w-0 flex-1">
                  <span className={`flex items-center gap-1.5 text-sm font-medium ${h.tipo === 'personal' ? 'text-[var(--text-tertiary)]' : 'text-[var(--text-primary)]'}`}>{(h.tipo === 'reunion' || h.tipo === 'personal') && <CalendarDays className="h-3.5 w-3.5 shrink-0" style={{ color }} />}<span className="break-words">{h.titulo}</span></span>
                  {h.sub && <span className="block text-xs text-[var(--text-tertiary)]">{h.sub}</span>}
                </span>
              </Fila>
            );
          })}
        </div>
        <div className="cd-card space-y-3 p-5">
          <span className="font-display text-lg font-semibold text-[var(--text-primary)]">Vender</span>
          <p className="text-[13px] text-[var(--text-secondary)]">Para llegar a {META_PAF} PAF activos te {META_PAF - pafActivos === 1 ? 'falta 1 cliente' : `faltan ${Math.max(0, META_PAF - pafActivos)} clientes`}. Cargá a quién le escribís esta semana.</p>
          <button type="button" onClick={() => navigate('/prospeccion')} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#3DD68C] text-[13px] font-semibold text-[#0B0C0F]"><UserPlus className="h-4 w-4" />Abrir prospección</button>
        </div>
      </aside>
    </div>
  );
};

const SEMAFORO = {
  ok: { color: '#2FB878', label: 'Al día' },
  atencion: { color: '#D9A02F', label: 'Para mirar' },
  riesgo: { color: '#F43F5E', label: 'Para atender' },
} as const;

/** En pausa: lo dice su estado (ej. "Pausado") */
const enPausa = (p: Project) => /paus/i.test(p.status || '');

/** Anillo de avance del camino (pasos hechos sobre los que van) */
function Anillo({ valor, centro, apagado }: { valor: number; centro: string; apagado?: boolean }) {
  const r = 27;
  const largo = 2 * Math.PI * r;
  return (
    <div className="relative h-14 w-14 shrink-0 sm:h-16 sm:w-16">
      <svg className="h-full w-full" viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" stroke="var(--bg-surface-muted)" strokeWidth="7" />
        {!apagado && valor > 0 && <circle cx="32" cy="32" r={r} fill="none" stroke="#FF8A3D" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${largo * valor} ${largo}`} transform="rotate(-90 32 32)" />}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-[15px] font-semibold text-[var(--text-primary)]">{centro}</span>
    </div>
  );
}
