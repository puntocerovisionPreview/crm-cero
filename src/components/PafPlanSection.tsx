import React, { useState } from 'react';
import { BookOpen, CalendarPlus, Check, ChevronDown, ExternalLink, ListChecks, Package, Play } from 'lucide-react';
import { AgendaMeeting, Project } from '../types';
import { newItemId } from '../panels/model';
import { BASE_DEL_TEMA, entregaHecha, hitosCompletados } from '../portal/model';
import { ETAPAS, ETAPA_HITOS, SERVICIOS, TEMA_FASE_LABEL, type Etapa, faseDelTema, kitDelTema, temasDelAlcance, type Servicio, type TemaFase, type TemaId, type TemaPlantilla } from '../portal/presencia';
import { conHistorial } from '../portal/historial';
import { republishIfPublished } from '../portal/store';
import { getTodayString } from '../utils/storage';
import { hapticFeedback } from '../utils/haptics';
import { PafPlanAuto } from './PafPlanAuto';
import { inicioPrograma, mesesDelPrograma, tareasNuestras } from '../portal/presenciaAuto';
import { linkDeTarea } from '../portal/altaLinks';
import type { AgendaTask } from '../types';

const FASE_STYLE: Record<TemaFase, string> = {
  sin_empezar: 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]',
  en_curso: 'bg-sky-500/15 text-[var(--semantic-indigo)]',
  esperando: 'bg-amber-400/15 text-[var(--semantic-amber)]',
  completo: 'bg-emerald-500/15 text-[var(--semantic-green)]',
};
const ddmm = (d: string) => d.split('-').reverse().slice(0, 2).join('/');

/**
 * PLAN DEL PROGRAMA: las etapas que contrató (Presencia, Adquisición, Conversión), cada una con
 * sus temas agrupados por hito. "Empezar tema" carga sus tareas (ocultas) y entregas (por
 * preparar); el checklist dice cuándo está completo y con todos los temas de un hito se confirma.
 * Una etapa nueva empieza solo cuando la activás vos (nunca por fecha ni por pago).
 */
export const PafPlanSection: React.FC<{
  project: Project;
  meetings: AgendaMeeting[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  onAgendar: (tema: TemaPlantilla) => void;
  onVer: (section: 'tareas' | 'entregas') => void;
  onConfirmarHito: (hito: number, evidencia: string, etapa: Etapa) => void;
  onActivarEtapa: (etapa: Etapa) => void;
  /** Para mandar lo tuyo de cada tema a tu agenda */
  onAddTask?: (task: Omit<AgendaTask, 'id' | 'createdAt'>) => void;
}> = ({ project, meetings, onUpdateProject, onAgendar, onVer, onConfirmarHito, onActivarEtapa, onAddTask }) => {
  const actual: Etapa = project.pafEtapa || 'presencia';
  const contratadas: Etapa[] = (['presencia', 'adquisicion', 'conversion'] as Etapa[]).filter((e) => e === 'presencia' || e === actual || (project.pafEtapasContratadas || []).includes(e));
  const [vista, setVista] = useState<Etapa>(actual);
  const alcance = project.pafAlcance || [];
  const temas = temasDelAlcance(alcance, vista);
  const estados = project.pafTemas || {};
  const tareas = project.pafTareas || [];
  const entregas = project.pafEntregas || [];
  const hechos = hitosCompletados(project.pafHitos, vista);
  const hitos = ETAPA_HITOS[vista];
  const infoVista = ETAPAS.find((x) => x.id === vista)!;
  const [abierto, setAbierto] = useState<TemaId | null>(() => temasDelAlcance(alcance, actual).find((t) => faseDelTema(t, estados[t.id], tareas) !== 'completo')?.id || null);
  const [error, setError] = useState('');

  const save = (updates: Partial<Project>) => {
    setError('');
    onUpdateProject(project.id, updates);
    republishIfPublished({ ...project, ...updates }, meetings).catch((e: Error) => setError(e.message));
  };

  const toggleServicio = (s: Servicio) => {
    const next = alcance.includes(s) ? alcance.filter((x) => x !== s) : [...alcance, s];
    onUpdateProject(project.id, { pafAlcance: next });
  };
  const toggleEtapa = (e: Etapa) => {
    const cont = project.pafEtapasContratadas || [];
    save({ pafEtapasContratadas: cont.includes(e) ? cont.filter((x) => x !== e) : [...cont, e] });
  };

  /** Empieza uno o varios temas: sus tareas (ocultas) y entregas, y lo tuyo a tu agenda */
  const empezarVarios = (ts: TemaPlantilla[]) => {
    if (!ts.length) return;
    hapticFeedback.light();
    const hoy = getTodayString();
    let nTareas = [...tareas];
    let nEntregas = [...entregas];
    const nTemas = { ...estados };
    ts.forEach((t) => {
      const kit = kitDelTema(t, { tareas: nTareas, entregas: nEntregas }, newItemId);
      // Si el alta ya trajo el archivo (ej. su Excel), la tarea lo abre directo
      nTareas = [...nTareas, ...kit.tareas.map((x) => { const link = linkDeTarea(x.titulo, project.pafDrive); return link ? { ...x, link } : x; })];
      nEntregas = [...nEntregas, ...kit.entregas];
      nTemas[t.id] = { ...nTemas[t.id], empezado: hoy, ...(onAddTask ? { agendado: hoy } : {}) };
      if (onAddTask) tareasNuestras(t, project, hoy, hoy).forEach(onAddTask);
    });
    save({
      pafTemas: nTemas,
      pafTareas: nTareas,
      pafEntregas: nEntregas,
      ...conHistorial(project, `Empezó ${ts.length === 1 ? 'el tema' : 'los temas'} ${ts.map((t) => t.titulo).join(', ')}`),
    });
  };
  const empezar = (t: TemaPlantilla) => empezarVarios([t]);
  /** Temas ya empezados: lo tuyo a la agenda, desde el día en que empezaron (nunca antes de hoy) */
  const agendar = (ts: TemaPlantilla[]) => {
    if (!onAddTask) return;
    const hoy = getTodayString();
    const nTemas = { ...estados };
    ts.forEach((t) => {
      tareasNuestras(t, project, estados[t.id]?.empezado || hoy, hoy).forEach(onAddTask);
      nTemas[t.id] = { ...nTemas[t.id], agendado: hoy };
    });
    onUpdateProject(project.id, { pafTemas: nTemas });
    hapticFeedback.success();
  };

  const toggleCheck = (t: TemaPlantilla, i: number) => {
    const checks = [...(estados[t.id]?.checks || t.completoCuando.map(() => false))];
    checks[i] = !checks[i];
    const completo = t.completoCuando.every((_, j) => checks[j]);
    const antes = faseDelTema(t, estados[t.id], tareas) === 'completo';
    onUpdateProject(project.id, {
      pafTemas: { ...estados, [t.id]: { empezado: estados[t.id]?.empezado || getTodayString(), checks } },
      ...(completo && !antes ? conHistorial(project, `Tema completo: ${t.titulo}`) : {}),
    });
    if (completo && !antes) hapticFeedback.success();
  };

  /** Libertad: marcar el tema completo (o reabrirlo) y decir que no aplica a este cliente */
  const setTema = (t: TemaPlantilla, cambio: 'completo' | 'reabrir' | 'omitir' | 'aplicar') => {
    const prev = estados[t.id] || {};
    const base = { ...prev, empezado: prev.empezado || getTodayString() };
    const next =
      cambio === 'completo' ? { ...base, checks: t.completoCuando.map(() => true), omitido: false }
      : cambio === 'reabrir' ? { ...base, checks: t.completoCuando.map(() => false), omitido: false }
      : cambio === 'omitir' ? { ...prev, omitido: true }
      : { ...prev, omitido: false };
    const nota = { completo: `Tema completo: ${t.titulo}`, reabrir: `Tema reabierto: ${t.titulo}`, omitir: `Tema que no aplica: ${t.titulo}`, aplicar: `Tema que vuelve a aplicar: ${t.titulo}` }[cambio];
    onUpdateProject(project.id, { pafTemas: { ...estados, [t.id]: next }, ...conHistorial(project, nota) });
    hapticFeedback.light();
  };

  const completos = temas.filter((t) => faseDelTema(t, estados[t.id], tareas) === 'completo').length;
  const siguiente = contratadas[contratadas.indexOf(actual) + 1];

  return (
    <div className="space-y-4">
      {actual === 'presencia' && <PafPlanAuto project={project} onUpdateProject={onUpdateProject} onEmpezar={empezarVarios} onAgendar={onAddTask ? agendar : undefined} />}
      <ClientTimeline project={project} meetings={meetings} onUpdateProject={onUpdateProject} />

      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/30 p-3 space-y-3">
        <div>
          <h3 className="text-xs font-bold text-[var(--text-primary)]">Qué contrató</h3>
          <p className="text-[11px] text-[var(--text-tertiary)]">Lo que no contrató no aparece en su plan ni en su portal.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full border border-[var(--border-strong)] bg-white/[0.04] px-3 py-1 text-[11px] text-[var(--text-secondary)]">Presencia</span>
          {(['adquisicion', 'conversion'] as Etapa[]).map((e) => {
            const on = (project.pafEtapasContratadas || []).includes(e) || actual === e;
            return (
              <button key={e} type="button" onClick={() => actual !== e && toggleEtapa(e)} aria-pressed={on}
                className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${on ? 'border-zinc-100 bg-[var(--solid-contrast-bg)] text-[var(--solid-contrast-text)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'}`}>
                {on ? '✓ ' : '+ '}{ETAPAS.find((x) => x.id === e)!.label}<span className="ml-1 font-normal opacity-60">(borrador)</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SERVICIOS.map((s) => (
            <button key={s.id} type="button" onClick={() => toggleServicio(s.id)} aria-pressed={alcance.includes(s.id)} title={s.hint}
              className={`rounded-full border px-3 py-1 text-[11px] transition ${alcance.includes(s.id) ? 'border-zinc-400 bg-white/[0.08] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-tertiary)] hover:border-[var(--border-strong)]'}`}>
              {alcance.includes(s.id) ? '✓ ' : '+ '}{s.label}
            </button>
          ))}
        </div>
      </section>

      {/* Etapas: la actual marcada, y la que viene para activar cuando corresponda */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Etapas">
        {contratadas.map((e) => {
          const info = ETAPAS.find((x) => x.id === e)!;
          return (
            <button key={e} type="button" role="tab" aria-selected={vista === e} onClick={() => setVista(e)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${vista === e ? 'bg-[var(--solid-contrast-bg)] text-[var(--solid-contrast-text)]' : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
              {info.label}{e === actual && <span className={`ml-1.5 text-[10px] font-normal ${vista === e ? 'text-[var(--text-tertiary)]' : 'text-[var(--semantic-indigo)]'}`}>· en curso</span>}
            </button>
          );
        })}
        <span className="ml-auto text-[11px] text-[var(--text-secondary)]">{completos} de {temas.length} temas completos</span>
      </div>

      {infoVista.borrador && (
        <p className="rounded-lg border border-amber-400/30 bg-amber-400/[0.05] px-3 py-2 text-[11px] text-[var(--semantic-amber)]">Etapa en borrador: sale de los módulos “por desarrollar”. Revisá cada tarea y entrega antes de habilitarla.</p>
      )}
      {vista !== actual && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-strong)] p-2.5">
          <p className="flex-1 text-[11px] text-[var(--text-secondary)]">{contratadas.indexOf(vista) > contratadas.indexOf(actual) ? `${infoVista.label} todavía no empezó.` : `Ahora está en ${ETAPAS.find((x) => x.id === actual)!.label}.`} Pasa cuando vos quieras (no hace falta terminar los hitos): su portal empieza a mostrar esta etapa.</p>
          {<button type="button" onClick={() => window.confirm(`¿Pasar a ${infoVista.label}? El cliente empieza a ver esta etapa en su portal.`) && onActivarEtapa(vista)} className="btn-solid-primary px-2.5 py-1 text-[11px]">Activar {infoVista.label}</button>}
        </div>
      )}

      {hitos.map((h, i) => {
        const n = i + 1;
        const delHito = temas.filter((t) => t.hito === n);
        if (!delHito.length) return null;
        const listo = delHito.every((t) => faseDelTema(t, estados[t.id], tareas) === 'completo');
        const confirmado = hechos.includes(n);
        return (
          <section key={h.titulo} className="space-y-2">
            <h3 className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <span className={`flex w-5 h-5 items-center justify-center rounded-full text-[10px] ${confirmado ? 'bg-emerald-500 text-[var(--solid-contrast-text)]' : 'border border-[var(--border-strong)] text-[var(--text-secondary)]'}`}>{confirmado ? <Check className="w-3 h-3" /> : n}</span>
              Hito {n} · {h.titulo}
              {confirmado && <span className="font-normal text-[var(--semantic-green)]">confirmado</span>}
            </h3>
            {!listo && !confirmado && (
              <button type="button" onClick={() => onConfirmarHito(n, 'Lo marcó Juan', vista)} className="text-[11px] text-[var(--text-tertiary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline">Marcar este hito como hecho igual</button>
            )}
            {listo && !confirmado && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.05] p-2.5">
                <p className="flex-1 text-[11px] text-[var(--text-primary)]">Todos los temas de este hito están completos. ¿Lo confirmás? Se le marca como hecho en su portal.</p>
                <button type="button" onClick={() => onConfirmarHito(n, `Temas completos: ${delHito.map((t) => t.titulo).join(', ')}`, vista)} className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-[var(--semantic-green)]">Confirmar hito {n}</button>
              </div>
            )}
            <ul className="space-y-1.5">
              {delHito.map((t) => (
                <TemaCard key={t.id} t={t} project={project} meetings={meetings} abierto={abierto === t.id} onToggle={() => setAbierto((a) => (a === t.id ? null : t.id))}
                  onEmpezar={() => empezar(t)} onCheck={(i) => toggleCheck(t, i)} onCambio={(c) => setTema(t, c)} onAgendar={() => onAgendar(t)} onVer={onVer} />
              ))}
            </ul>
          </section>
        );
      })}

      {vista === actual && siguiente && hechos.length === hitos.length && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/[0.05] p-2.5">
          <p className="flex-1 text-[11px] text-[var(--text-primary)]">Completaste {ETAPAS.find((x) => x.id === actual)!.label}. Cuando estén listos, pasá a {ETAPAS.find((x) => x.id === siguiente)!.label}.</p>
          <button type="button" onClick={() => window.confirm(`¿Pasar a ${ETAPAS.find((x) => x.id === siguiente)!.label}?`) && onActivarEtapa(siguiente)} className="btn-solid-primary px-2.5 py-1 text-[11px]">Activar {ETAPAS.find((x) => x.id === siguiente)!.label}</button>
        </div>
      )}

      {error && <p role="alert" className="text-[11px] text-[var(--semantic-red)]">{error}</p>}
      <Historial items={project.pafHistorial || []} />
    </div>
  );
};

/**
 * LÍNEA DE TIEMPO DEL CLIENTE: un casillero por mes desde que empezó, con la etapa de cada mes,
 * las reuniones (hechas y agendadas) y los hitos confirmados. Abajo, cuánto va del acuerdo.
 */
function ClientTimeline({ project, meetings, onUpdateProject }: { project: Project; meetings: AgendaMeeting[]; onUpdateProject: (id: string, updates: Partial<Project>) => void }) {
  const today = getTodayString();
  const mias = meetings.filter((m) => m.projectId === project.id && !m.proposed);
  const inicio = project.pafEtapasInicio || {};
  // El programa arranca el día que dice Juan (no el de la primera charla de venta)
  const arranque = inicioPrograma(project) || today;
  const [editando, setEditando] = useState(false);
  const [fecha, setFecha] = useState(arranque);
  const guardarArranque = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return;
    onUpdateProject(project.id, {
      startDate: fecha,
      pafStartDate: fecha,
      pafEtapasInicio: { ...inicio, presencia: fecha },
      ...conHistorial(project, `Arranque del programa: ${ddmm(fecha)}`),
    });
    setEditando(false);
    hapticFeedback.success();
  };
  const meses = mesesDelPrograma(arranque, [today, ...mias.map((m) => m.date)].sort().slice(-1)[0]);
  const antes = mias.filter((m) => m.date < arranque);
  const etapaDelPeriodo = (hasta: string): Etapa => (['conversion', 'adquisicion'] as Etapa[]).find((e) => inicio[e] && inicio[e]! <= hasta) || 'presencia';
  const COLOR: Record<Etapa, string> = { presencia: 'bg-orange-400', adquisicion: 'bg-violet-500/70', conversion: 'bg-emerald-500/70' };
  const hitosEntre = (desde: string, hasta: string) => (project.pafHitos || []).filter((h) => h.fecha >= desde && h.fecha <= hasta).length;
  const hechas = mias.filter((m) => m.completed).length;
  const acordadas = project.pafPortal?.reunionesAcordadas;
  const Puntos = ({ lista }: { lista: AgendaMeeting[] }) => (
    <>{lista.map((m) => <span key={m.id} title={`${m.date} · ${m.title}`} className={`w-2 h-2 rounded-full ${m.completed ? 'bg-[var(--solid-contrast-bg)]' : 'border border-zinc-400'}`} />)}</>
  );
  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/30 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-xs font-bold text-[var(--text-primary)]">Línea de tiempo</h3>
        {editando ? (
          <span className="inline-flex items-center gap-1.5 text-[11px]">
            Arrancó el
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-app)] px-1.5 py-0.5 text-[11px] text-[var(--text-primary)]" />
            <button type="button" onClick={guardarArranque} className="rounded-md bg-[var(--solid-contrast-bg)] px-2 py-0.5 font-bold text-[var(--solid-contrast-text)]">Guardar</button>
            <button type="button" onClick={() => setEditando(false)} className="text-[var(--text-tertiary)]">Cancelar</button>
          </span>
        ) : (
          <button type="button" onClick={() => { setFecha(arranque); setEditando(true); }} title="Cambiá la fecha en que arrancó: los meses y las semanas se cuentan desde ahí"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)]">
            Arrancó el {ddmm(arranque)} · <span className="font-semibold">cambiar</span>
          </button>
        )}
        <span className="text-[11px] text-[var(--text-secondary)]">{hechas} reuniones hechas{acordadas ? ` de ${acordadas} del acuerdo` : ''}</span>
      </div>
      <ol className="flex gap-1 overflow-x-auto no-scrollbar pb-1">
        {antes.length > 0 && (
          <li className="min-w-[64px] rounded-lg border border-dashed border-[var(--border-subtle)] p-1.5">
            <p className="text-[10px] text-[var(--text-tertiary)]">Antes (venta)</p>
            <span className="mt-1 block h-1.5 rounded-full bg-[var(--bg-surface-muted)]" />
            <p className="mt-1.5 flex flex-wrap gap-0.5"><Puntos lista={antes} /></p>
          </li>
        )}
        {meses.map((m) => {
          const del = mias.filter((x) => x.date >= m.desde && x.date <= m.hasta);
          const actual = today >= m.desde && today <= m.hasta;
          return (
            <li key={m.n} className={`min-w-[72px] flex-1 rounded-lg border p-1.5 ${actual ? 'border-zinc-400' : 'border-[var(--border-subtle)]'}`}>
              <p className="text-[10px] text-[var(--text-secondary)]">Mes {m.n} · {ddmm(m.desde)}</p>
              <span className={`mt-1 block h-1.5 rounded-full ${m.desde > today ? 'bg-[var(--bg-surface-muted)]' : COLOR[etapaDelPeriodo(m.hasta)]}`} title={ETAPAS.find((x) => x.id === etapaDelPeriodo(m.hasta))!.label} />
              <p className="mt-1.5 flex flex-wrap gap-0.5" aria-label={`${del.length} reuniones`}>
                <Puntos lista={del} />
                {Array.from({ length: hitosEntre(m.desde, m.hasta) }, (_, k) => <span key={`h${k}`} title="Hito confirmado" className="text-[9px] leading-none text-[var(--semantic-green)]">◆</span>)}
              </p>
            </li>
          );
        })}
      </ol>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[var(--text-tertiary)]">
        {ETAPAS.map((x) => <span key={x.id} className="inline-flex items-center gap-1"><span className={`w-2.5 h-1.5 rounded-full ${COLOR[x.id]}`} />{x.label}</span>)}
        <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--solid-contrast-bg)]" />reunión hecha</span>
        <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full border border-zinc-400" />agendada</span>
        <span className="inline-flex items-center gap-1"><span className="text-[var(--semantic-green)]">◆</span>hito</span>
      </p>
    </section>
  );
}

function TemaCard({ t, project, meetings, abierto, onToggle, onEmpezar, onCheck, onCambio, onAgendar, onVer }: {
  t: TemaPlantilla; project: Project; meetings: AgendaMeeting[]; abierto: boolean; onToggle: () => void;
  onEmpezar: () => void; onCheck: (i: number) => void; onCambio: (c: 'completo' | 'reabrir' | 'omitir' | 'aplicar') => void; onAgendar: () => void; onVer: (s: 'tareas' | 'entregas') => void;
}) {
  const estado = project.pafTemas?.[t.id];
  const tareas = (project.pafTareas || []).filter((x) => x.tema === t.id);
  const entregas = (project.pafEntregas || []).filter((x) => x.tema === t.id);
  // Página de la Base que alimenta este tema: se da por cargada con la última entrega entregada
  const base = BASE_DEL_TEMA[t.id];
  const baseHecha = entregas.filter((e) => entregaHecha(e.estado)).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0];
  const fase = faseDelTema(t, estado, project.pafTareas || []);
  const checks = estado?.checks || [];
  const hechos = t.completoCuando.filter((_, i) => checks[i]).length;
  const reunion = meetings.filter((m) => m.projectId === project.id && m.tema === t.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  const tareasTxt = tareas.length
    ? `${tareas.filter((x) => x.estado === 'aprobada').length} completas · ${tareas.filter((x) => x.estado === 'habilitada' || x.estado === 'enviada').length} en marcha · ${tareas.filter((x) => x.estado === 'borrador').length} por preparar`
    : 'sin tareas cargadas';
  return (
    <li className={`rounded-xl border ${fase === 'completo' ? 'border-emerald-500/20' : abierto ? 'border-[var(--border-strong)]' : 'border-[var(--border-subtle)]'}`}>
      <button type="button" onClick={onToggle} aria-expanded={abierto} className="flex w-full items-center gap-2 p-3 text-left">
        <span className="flex-1 min-w-0">
          <span className="block text-xs font-semibold text-[var(--text-primary)]">{t.titulo}</span>
          <span className="block text-[10px] text-[var(--text-tertiary)]">{hechos} de {t.completoCuando.length} del checklist{estado?.empezado ? ` · desde el ${ddmm(estado.empezado)}` : ''}{base ? ` · Base p. ${base.pagina}${baseHecha ? ' ✓' : ''}` : ''}</span>
        </span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${estado?.omitido ? 'bg-[var(--bg-surface-muted)] text-[var(--text-tertiary)]' : FASE_STYLE[fase]}`}>{estado?.omitido ? 'No aplica' : TEMA_FASE_LABEL[fase]}</span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-[var(--text-tertiary)] transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] p-3">
          <p className="text-[11px] text-[var(--text-secondary)]">{t.objetivo}</p>

          {/* Lo decidís vos: no hace falta seguir el checklist ni el orden */}
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {estado?.omitido
              ? <button type="button" onClick={() => onCambio('aplicar')} className="rounded-md border border-[var(--border-strong)] px-2 py-0.5 text-[var(--text-secondary)] hover:border-[var(--border-strong)]">Vuelve a aplicar</button>
              : <>
                {fase === 'completo'
                  ? <button type="button" onClick={() => onCambio('reabrir')} className="rounded-md border border-[var(--border-strong)] px-2 py-0.5 text-[var(--text-secondary)] hover:border-[var(--border-strong)]">Reabrir</button>
                  : <button type="button" onClick={() => onCambio('completo')} className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-[var(--semantic-green)] hover:bg-emerald-500/25">Marcar completo</button>}
                <button type="button" onClick={() => onCambio('omitir')} title="No se le pide a este cliente y no cuenta como pendiente" className="rounded-md border border-[var(--border-subtle)] px-2 py-0.5 text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]">No aplica a este cliente</button>
              </>}
          </div>

          {base && (
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border p-2 text-[11px] ${baseHecha ? 'border-emerald-500/25 bg-emerald-500/[0.04]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/60'}`}>
              <BookOpen className={`w-3.5 h-3.5 shrink-0 ${baseHecha ? 'text-[var(--semantic-green)]' : 'text-[var(--text-tertiary)]'}`} aria-hidden />
              <span className="flex-1 min-w-0 text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--text-primary)]">Base · página {base.pagina}</span> · {base.titulo}
                <span className="block text-[10px] text-[var(--text-tertiary)]">
                  {baseHecha ? `Cargada con la entrega del ${baseHecha.fecha ? ddmm(baseHecha.fecha) : '—'}` : `Pendiente: se carga cuando entregás ${t.entregas[0]?.titulo || 'este tema'}`}
                </span>
              </span>
              {project.pafDrive?.carpetaInterna && (
                <a href={project.pafDrive.carpetaInterna} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-[var(--semantic-indigo)] hover:text-[var(--semantic-indigo)]">Carpeta interna <ExternalLink className="w-3 h-3" aria-hidden /></a>
              )}
            </div>
          )}

          {!estado?.empezado && fase !== 'completo' && (
            <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-2.5 space-y-1.5">
              <p className="text-[11px] text-[var(--text-secondary)]">Al empezarlo se cargan {t.tareas.length ? `${t.tareas.length} ${t.tareas.length === 1 ? 'tarea' : 'tareas'} (ocultas)` : 'sus pasos'}{t.entregas.length ? ` y ${t.entregas.length === 1 ? 'su entrega' : 'sus entregas'} (por preparar)` : ''}. El cliente no ve nada hasta que lo habilitás.</p>
              <button type="button" onClick={onEmpezar} className="inline-flex items-center gap-1 btn-solid-primary px-2.5 py-1 text-[11px]"><Play className="w-3 h-3" />Empezar tema</button>
            </div>
          )}

          <div>
            <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Está completo cuando</p>
            <ul className="mt-1 space-y-1">
              {t.completoCuando.map((c, i) => (
                <li key={c}><label className="flex items-start gap-2 text-[11px] text-[var(--text-secondary)]"><input type="checkbox" className="mt-0.5" checked={!!checks[i]} onChange={() => onCheck(i)} /><span className={checks[i] ? 'text-[var(--text-tertiary)] line-through' : ''}>{c}</span></label></li>
              ))}
            </ul>
          </div>

          <div className="grid gap-1.5 text-[11px] sm:grid-cols-3">
            <button type="button" onClick={() => onVer('tareas')} className="flex items-start gap-1.5 rounded-lg bg-[var(--bg-surface)] p-2 text-left text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]">
              <ListChecks className="mt-0.5 w-3.5 h-3.5 shrink-0 text-[var(--text-tertiary)]" /><span><span className="block font-semibold text-[var(--text-primary)]">Tareas</span>{tareasTxt}</span>
            </button>
            <button type="button" onClick={() => onVer('entregas')} className="flex items-start gap-1.5 rounded-lg bg-[var(--bg-surface)] p-2 text-left text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]">
              <Package className="mt-0.5 w-3.5 h-3.5 shrink-0 text-[var(--text-tertiary)]" /><span><span className="block font-semibold text-[var(--text-primary)]">Entregas</span>{entregas.length ? entregas.map((e) => `${e.titulo}${e.version ? ` ${e.version}` : ''}: ${entregaHecha(e.estado) ? `entregado${e.fecha ? ` el ${ddmm(e.fecha)}` : ''}` : e.estado === 'ajustes' ? 'con ajustes' : e.publicada ? 'para revisar' : 'por preparar'}`).join(' · ') : t.entregas.length ? 'sin cargar' : 'no tiene'}</span>
            </button>
            <div className="flex items-start gap-1.5 rounded-lg bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)]">
              <CalendarPlus className="mt-0.5 w-3.5 h-3.5 shrink-0 text-[var(--text-tertiary)]" />
              <span className="min-w-0">
                <span className="block font-semibold text-[var(--text-primary)]">{t.reunion?.titulo || 'Sin reunión fija'}</span>
                {reunion ? (reunion.completed ? `Hecha el ${ddmm(reunion.date)}` : reunion.proposed ? 'Propuesta, sin hora' : `${ddmm(reunion.date)}${reunion.time ? ` · ${reunion.time}` : ''}`)
                  : t.reunion ? <button type="button" onClick={onAgendar} className="font-bold text-[var(--semantic-indigo)]">Agendar</button> : 'Se confirma en la reunión habitual o por mensaje'}
              </span>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function Historial({ items }: { items: { fecha: string; texto: string }[] }) {
  const [todos, setTodos] = useState(false);
  if (!items.length) return null;
  return (
    <section className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-1.5">
      <h3 className="text-xs font-bold text-[var(--text-primary)]">Historial <span className="font-normal text-[var(--text-tertiary)]">· solo para vos</span></h3>
      <ul className="space-y-1">
        {(todos ? items : items.slice(0, 8)).map((h, i) => (
          <li key={i} className="flex gap-2 text-[11px]"><span className="w-20 shrink-0 tabular-nums text-[var(--text-tertiary)]">{new Date(h.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span><span className="text-[var(--text-secondary)]">{h.texto}</span></li>
        ))}
      </ul>
      {items.length > 8 && <button type="button" onClick={() => setTodos((v) => !v)} className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">{todos ? 'Ver menos' : `Ver los ${items.length}`}</button>}
    </section>
  );
}
