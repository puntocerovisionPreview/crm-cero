import React, { useState, useMemo, useEffect } from 'react';
import {
  WeeklyMission,
  AgendaTask,
  AgendaMeeting,
  Project,
  IncomeRecord,
  DailyAllocation,
  MissionFrente,
  MissionTipo,
  DiaSemana,
  MissionPaso,
  WeeklyReviewHistoryItem
} from '../types';
import {
  DIAS_SEMANA,
  FRENTE_CONFIG,
  OBJETIVOS_MAX,
  alternarObjetivo,
  calculateMissionProgress,
  calculateWeekRitmo,
  cobrosDeLaSemana,
  esReunionPersonal,
  getMissionRealHours,
  getWeekCapacityHours,
  checkMissionLimit,
  generateAutoCobroMissions,
  getSuggestedHorizonProjects,
  getMissionsConfig,
  getWeeklyReviewHistory,
  objetivosDeLaSemana,
  saveWeeklyReviewHistoryItem,
  getDateForDiaSemana,
} from '../utils/missions';
import { getTodayString, getWeekMonday, addDays } from '../utils/storage';
import { hapticFeedback } from '../utils/haptics';
import { ObjetivosSemana } from '../components/ObjetivosSemana';
import {
  Plus,
  CheckCircle2,
  Clock,
  Calendar,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Sparkles,
  Check,
  X,
  History,
  Building2,
  ListTodo,
  RotateCcw
} from 'lucide-react';

interface Props {
  missions: WeeklyMission[];
  tasks: AgendaTask[];
  meetings: AgendaMeeting[];
  projects: Project[];
  incomes: IncomeRecord[];
  dailyAllocations?: DailyAllocation[];
  onSaveMission: (mission: WeeklyMission) => void;
  onDeleteMission: (missionId: string) => void;
  onAddTask: (task: Omit<AgendaTask, 'id' | 'createdAt'>) => void;
  onToggleTask: (taskId: string) => void;
  onNavigate: (path: string) => void;
  selectedMissionId?: string;
}

const campo = 'w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--border-strong)]';
const etiqueta = 'block text-xs font-semibold text-[var(--text-secondary)] mb-1';
const botonSec = 'inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition';
const fmtMonto = (n: number | undefined, moneda: 'ARS' | 'USD') => (n ? `${moneda === 'USD' ? 'USD ' : '$ '}${n.toLocaleString('es-AR')}` : '');
const diaCorto = (f?: string) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' }) : '');

/** Ventana: se cierra con Escape, tocando afuera y con la X */
const Ventana: React.FC<{ titulo: string; onClose: () => void; ancho?: string; children: React.ReactNode }> = ({ titulo, onClose, ancho = 'max-w-lg', children }) => {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className={`cd-card t-modal-enter w-full ${ancho} p-5 shadow-2xl sm:p-6`}>
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">{titulo}</h3>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1 text-[var(--text-tertiary)] transition hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const SemanaView: React.FC<Props> = ({
  missions,
  tasks,
  meetings,
  projects,
  incomes: _incomes,
  dailyAllocations = [],
  onSaveMission,
  onDeleteMission,
  onAddTask,
  onToggleTask,
  onNavigate,
  selectedMissionId: initialSelectedMissionId,
}) => {
  const today = getTodayString();
  const currentWeekMonday = getWeekMonday(today);

  // Semana activa en visualización
  const [selectedWeek, setSelectedWeek] = useState<string>(currentWeekMonday);
  const [masDetalle, setMasDetalle] = useState(false);
  const [verHistorial, setVerHistorial] = useState(false);
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(initialSelectedMissionId || null);

  useEffect(() => {
    if (initialSelectedMissionId) setSelectedMissionId(initialSelectedMissionId);
  }, [initialSelectedMissionId]);

  // Ventana "Objetivo con todos los datos" (lo que antes era "Nueva misión": ahora todo opcional menos el título)
  const [showNewMissionModal, setShowNewMissionModal] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState('');
  const [newResultado, setNewResultado] = useState('');
  const [newFrente, setNewFrente] = useState<MissionFrente>('Otros');
  const [newTipo, setNewTipo] = useState<MissionTipo>('mision');
  const [newProjectId, setNewProjectId] = useState<string>('');
  const [newPresupuestoHoras, setNewPresupuestoHoras] = useState<string>('');
  const [newDias, setNewDias] = useState<DiaSemana[]>(['lunes', 'martes', 'miercoles', 'jueves', 'viernes']);
  const [newPasos, setNewPasos] = useState<string[]>(['']);
  const [formError, setFormError] = useState<string | null>(null);

  // Cierre de semana
  const [showWeeklyClose, setShowWeeklyClose] = useState<boolean>(false);
  const [closeLearnings, setCloseLearnings] = useState<string>('');
  const [carryDecisions, setCarryDecisions] = useState<Record<string, { action: 'arrastrar' | 'descartar' | 'terminar'; motivo?: string }>>({});

  const config = useMemo(() => getMissionsConfig(), []);

  // Los cobros de la semana salen solos de las cuotas (misma fuente que Finanzas)
  useEffect(() => {
    const autoCobros = generateAutoCobroMissions(selectedWeek, projects, missions);
    autoCobros.forEach(cobro => onSaveMission(cobro));
  }, [selectedWeek, projects, missions, onSaveMission]);

  const weekMissions = useMemo(() => missions.filter(m => m.weekStart === selectedWeek), [missions, selectedWeek]);
  const objetivos = useMemo(() => objetivosDeLaSemana(missions, selectedWeek), [missions, selectedWeek]);
  const cobros = useMemo(() => cobrosDeLaSemana(missions, selectedWeek, projects), [missions, selectedWeek, projects]);
  const activeWeekMissions = useMemo(() => weekMissions.filter(m => m.estado !== 'descartada'), [weekMissions]);

  const weekCapacityHours = useMemo(() => getWeekCapacityHours(selectedWeek, dailyAllocations), [selectedWeek, dailyAllocations]);
  const committedHours = useMemo(() => activeWeekMissions.reduce((acc, m) => acc + (Number(m.presupuestoHoras) || 0), 0), [activeWeekMissions]);
  const totalRealHours = useMemo(() => activeWeekMissions.reduce((acc, m) => acc + getMissionRealHours(m, tasks, meetings, selectedWeek), 0), [activeWeekMissions, tasks, meetings, selectedWeek]);
  const capacityRatio = weekCapacityHours > 0 ? (committedHours / weekCapacityHours) : 0;
  const isOverCapacity = committedHours > weekCapacityHours;

  // Clientes activos sin objetivo esta semana (antes "Sugeridas desde Horizonte")
  const suggestedProjects = useMemo(() => getSuggestedHorizonProjects(projects, selectedWeek, missions), [projects, selectedWeek, missions]);
  const reviewHistory = useMemo(() => getWeeklyReviewHistory(), [showWeeklyClose, verHistorial]);

  // Lo agendado: tareas y reuniones de la semana, por día
  const agendado = useMemo(() => {
    return DIAS_SEMANA.map(d => {
      const fecha = getDateForDiaSemana(selectedWeek, d.key);
      const ts = tasks.filter(t => t.date === fecha).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
      const ms = meetings.filter(m => m.date === fecha).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
      return { ...d, fecha, tareas: ts, reuniones: ms };
    }).filter(d => d.tareas.length || d.reuniones.length);
  }, [tasks, meetings, selectedWeek]);

  const handlePrevWeek = () => { hapticFeedback.light(); setSelectedWeek(prev => addDays(prev, -7)); setSelectedMissionId(null); };
  const handleNextWeek = () => { hapticFeedback.light(); setSelectedWeek(prev => addDays(prev, 7)); setSelectedMissionId(null); };
  const handleCurrentWeek = () => { hapticFeedback.selection(); setSelectedWeek(currentWeekMonday); setSelectedMissionId(null); };

  const handleOpenNewMission = () => {
    hapticFeedback.medium();
    setFormError(null);
    setNewTitle(''); setNewResultado(''); setNewFrente('Otros'); setNewTipo('mision'); setNewProjectId('');
    setNewPresupuestoHoras(''); setNewDias(['lunes', 'martes', 'miercoles', 'jueves', 'viernes']); setNewPasos(['']);
    setShowNewMissionModal(true);
  };

  // Objetivo con todos los datos: solo el título es obligatorio
  const handleCreateMission = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const titleTrim = newTitle.trim();
    if (!titleTrim) { setFormError('Escribí qué querés lograr.'); return; }

    if (newTipo === 'mision' && objetivos.length >= OBJETIVOS_MAX) {
      setFormError(`Ya tenés ${OBJETIVOS_MAX} objetivos esta semana. Terminá o pasá uno a la semana que viene.`);
      return;
    }
    if (newTipo === 'mantenimiento') {
      const limitCheck = checkMissionLimit(selectedWeek, newTipo, missions, config);
      if (!limitCheck.allowed) { setFormError(limitCheck.reason || 'Ya hay una de mantenimiento esta semana.'); return; }
    }

    const cleanedPasos: MissionPaso[] = newPasos.map(p => p.trim()).filter(Boolean)
      .map((titulo, i) => ({ id: `paso-${Date.now()}-${i}`, titulo, hecho: false }));

    onSaveMission({
      id: `mision-${Date.now()}`,
      title: titleTrim,
      weekStart: selectedWeek,
      resultadoEsperado: newResultado.trim() || titleTrim,
      frente: newFrente,
      tipo: newTipo,
      projectId: newProjectId || undefined,
      presupuestoHoras: Number(newPresupuestoHoras) || 0,
      pasos: cleanedPasos,
      diasPlanificados: newDias.length > 0 ? newDias : ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'],
      estado: 'activa',
      orden: weekMissions.length,
      completed: false,
      createdAt: new Date().toISOString(),
    });
    setShowNewMissionModal(false);
    hapticFeedback.success();
  };

  // Sumar un cliente activo como objetivo con un toque (sin pasos ni horas inventadas)
  const handleQuickConvertProjectToMission = (proj: Project) => {
    if (objetivos.length >= OBJETIVOS_MAX) return;
    const isPaf = proj.serviceType === 'paf' || proj.projectType?.startsWith('paf');
    onSaveMission({
      id: `mision-${Date.now()}`,
      title: `Avanzar con ${proj.clientName}`,
      weekStart: selectedWeek,
      resultadoEsperado: `Avanzar con ${proj.clientName}`,
      frente: isPaf ? 'PAF' : 'Webs',
      tipo: 'mision',
      projectId: proj.id,
      presupuestoHoras: 0,
      pasos: [],
      diasPlanificados: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'],
      estado: 'activa',
      orden: objetivos.length,
      completed: false,
      createdAt: new Date().toISOString(),
    });
    hapticFeedback.success();
  };

  const handleTogglePaso = (mission: WeeklyMission, pasoId: string) => {
    hapticFeedback.light();
    const updatedPasos = (mission.pasos || []).map(p => p.id === pasoId ? { ...p, hecho: !p.hecho } : p);
    const allDone = updatedPasos.length > 0 && updatedPasos.every(p => p.hecho);
    onSaveMission({
      ...mission,
      pasos: updatedPasos,
      estado: allDone ? 'terminada' : (mission.estado === 'terminada' ? 'activa' : mission.estado),
      completed: allDone,
    });
  };

  // Pasar a la semana que viene (antes "arrastrar")
  const handleArrastrarMission = (mission: WeeklyMission) => {
    hapticFeedback.medium();
    const nextWeekStart = addDays(mission.weekStart, 7);
    onSaveMission({ ...mission, estado: 'arrastrada', completed: false });
    onSaveMission({
      ...mission,
      id: `mision-${Date.now()}`,
      weekStart: nextWeekStart,
      estado: 'activa',
      completed: false,
      arrastradaFromWeek: mission.weekStart,
      createdAt: new Date().toISOString(),
    });
    hapticFeedback.success();
  };

  const handleDescartarMission = (mission: WeeklyMission, motivo: string = '') => {
    hapticFeedback.medium();
    onSaveMission({ ...mission, estado: 'descartada', descarteMotivo: motivo.trim() || 'Descartada', completed: false });
  };

  const handleTerminarMission = (mission: WeeklyMission) => {
    hapticFeedback.success();
    onSaveMission({ ...mission, estado: 'terminada', completed: true, pasos: (mission.pasos || []).map(p => ({ ...p, hecho: true })) });
  };

  const handleOpenWeeklyClose = () => {
    hapticFeedback.selection();
    const decisions: Record<string, { action: 'arrastrar' | 'descartar' | 'terminar'; motivo?: string }> = {};
    activeWeekMissions.forEach(m => { if (m.estado !== 'terminada' && m.estado !== 'arrastrada') decisions[m.id] = { action: 'arrastrar' }; });
    setCarryDecisions(decisions);
    setCloseLearnings('');
    setShowWeeklyClose(true);
  };

  const pendientesCierre = activeWeekMissions.filter(m => m.estado !== 'terminada' && m.estado !== 'arrastrada');

  const handleConfirmWeeklyClose = () => {
    hapticFeedback.success();
    pendientesCierre.forEach(m => {
      const dec = carryDecisions[m.id];
      if (dec?.action === 'arrastrar') handleArrastrarMission(m);
      else if (dec?.action === 'descartar') handleDescartarMission(m, dec.motivo);
      else if (dec?.action === 'terminar') handleTerminarMission(m);
    });
    const historyItem: WeeklyReviewHistoryItem = {
      id: `cierre-${selectedWeek}`,
      weekStart: selectedWeek,
      closedAt: new Date().toISOString(),
      balance: {
        total: activeWeekMissions.length,
        terminadas: activeWeekMissions.filter(m => m.estado === 'terminada').length,
        aMedias: pendientesCierre.length,
        descartadas: weekMissions.filter(m => m.estado === 'descartada').length,
        arrastradas: Object.values(carryDecisions).filter(d => d.action === 'arrastrar').length,
        horasPresupuestadas: committedHours,
        horasReales: totalRealHours,
      },
      aprendizaje: closeLearnings.trim() || 'Semana cerrada.',
    };
    saveWeeklyReviewHistoryItem(historyItem);
    setShowWeeklyClose(false);
  };

  const currentSelectedMission = useMemo(() => {
    if (!selectedMissionId) return null;
    return missions.find(m => m.id === selectedMissionId) || null;
  }, [missions, selectedMissionId]);

  if (currentSelectedMission) {
    return (
      <MissionDedicatedScreen
        mission={currentSelectedMission}
        tasks={tasks}
        meetings={meetings}
        projects={projects}
        onBack={() => setSelectedMissionId(null)}
        onSaveMission={onSaveMission}
        onDeleteMission={(id) => { onDeleteMission(id); setSelectedMissionId(null); }}
        onArrastrar={handleArrastrarMission}
        onDescartar={handleDescartarMission}
        onTerminar={handleTerminarMission}
        onTogglePaso={handleTogglePaso}
        onAddTask={onAddTask}
        onToggleTask={onToggleTask}
        onNavigate={onNavigate}
      />
    );
  }

  const esEstaSemana = selectedWeek === currentWeekMonday;
  const rango = `${new Date(`${selectedWeek}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })} al ${new Date(`${addDays(selectedWeek, 6)}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Encabezado chico: en el celular lo primero que se ve son tus objetivos */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">Semana</h1>
          <p className="text-xs text-[var(--text-secondary)]">del {rango}</p>
        </div>
        <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-xs">
          <button type="button" onClick={handlePrevWeek} aria-label="Semana anterior" className="rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-muted)]"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={handleCurrentWeek} className={`rounded-lg px-3 py-1 font-semibold transition ${esEstaSemana ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'}`}>
            {esEstaSemana ? 'Esta semana' : 'Volver a esta semana'}
          </button>
          <button type="button" onClick={handleNextWeek} aria-label="Semana siguiente" className="rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-muted)]"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </header>

      {/* 1. Tus objetivos: la misma lista que Escritorio y Hoy */}
      <ObjetivosSemana
        weekStart={selectedWeek}
        missions={missions}
        projects={projects}
        onSave={onSaveMission}
        onOpen={(id) => { hapticFeedback.light(); setSelectedMissionId(id); }}
        conOpciones
        titulo={esEstaSemana ? 'Esta semana quiero lograr' : 'Esa semana quería lograr'}
      />

      {/* 2. Cobros de la semana: recordatorios, no objetivos */}
      <section aria-label="Cobros de la semana" className="space-y-2.5">
        <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">Cobros de la semana</h2>
        {cobros.length === 0 ? (
          <p className="text-sm text-[var(--text-tertiary)]">No vence ninguna cuota esta semana.</p>
        ) : (
          <ul className="cd-card divide-y divide-[var(--border-subtle)] overflow-hidden">
            {cobros.map(c => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <button type="button" onClick={() => onSaveMission({ ...c.mission, ...alternarObjetivo(c.mission) })}
                  aria-label={c.cobrado ? 'Marcar como pendiente' : 'Marcar como cobrado'}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2"
                  style={c.cobrado ? { borderColor: '#3DD68C', background: '#3DD68C', color: '#0B0C0F' } : { borderColor: 'var(--border-strong)' }}>
                  {c.cobrado && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </button>
                <span className="min-w-0 flex-1">
                  <span className={`block break-words text-sm font-medium ${c.cobrado ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-primary)]'}`}>
                    {c.cliente}{c.detalle ? ` · ${c.detalle}` : ''}
                  </span>
                  <span className="block text-xs text-[var(--text-tertiary)]">
                    {[fmtMonto(c.monto, c.moneda), c.vence ? `vence ${diaCorto(c.vence)}` : ''].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {c.cobrado
                  ? <span className="cd-chip" style={{ background: '#3DD68C26', color: '#2FB878' }}>Cobrado</span>
                  : c.projectId && <button type="button" onClick={() => onNavigate(`/clientes/${c.projectId}/cobro/nuevo`)} className={botonSec}>Registrar cobro</button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Lo agendado, por día */}
      <section aria-label="Lo agendado" className="space-y-2.5">
        <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">Lo agendado</h2>
        {agendado.length === 0 ? (
          <p className="text-sm text-[var(--text-tertiary)]">Nada agendado esta semana.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {agendado.map(d => (
              <div key={d.key} className="cd-card p-4" style={d.fecha === today ? { borderColor: 'var(--border-strong)' } : undefined}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                  {d.label} {d.fecha.slice(8)}{d.fecha === today ? ' · hoy' : ''}
                </p>
                <ul className="space-y-1.5">
                  {d.reuniones.map(m => {
                    const personal = esReunionPersonal(m);
                    return (
                      <li key={m.id} className="flex items-start gap-2 text-sm">
                        <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: personal ? 'var(--text-tertiary)' : '#8B7CF6' }} />
                        <span className={`min-w-0 flex-1 break-words ${personal ? 'text-[var(--text-tertiary)]' : m.completed ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-primary)]'}`}>
                          {m.time && <span className="mr-1.5 tabular-nums text-[var(--text-secondary)]">{m.time}</span>}{personal ? 'Personal' : m.title}
                        </span>
                      </li>
                    );
                  })}
                  {d.tareas.map(t => (
                    <li key={t.id} className="flex items-start gap-2 text-sm">
                      <button type="button" onClick={() => onToggleTask(t.id)} aria-label={t.completed ? 'Marcar pendiente' : 'Marcar hecha'}
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${t.completed ? 'border-[#3DD68C] bg-[#3DD68C] text-[#0B0C0F]' : 'border-[var(--border-strong)]'}`}>
                        {t.completed && <Check className="h-3 w-3" strokeWidth={3} />}
                      </button>
                      <span className={`min-w-0 flex-1 break-words ${t.completed ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-primary)]'}`}>
                        {t.time && <span className="mr-1.5 tabular-nums text-[var(--text-secondary)]">{t.time}</span>}{t.title}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Más detalle: horas, por día, clientes sin objetivo, cierre e historial */}
      <section className="space-y-4">
        <button type="button" onClick={() => setMasDetalle(v => !v)} aria-expanded={masDetalle} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          Más detalle <ChevronDown className={`h-4 w-4 transition-transform ${masDetalle ? 'rotate-180' : ''}`} />
        </button>

        {masDetalle && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleOpenNewMission} className={botonSec}><Plus className="h-3.5 w-3.5" />Objetivo con todos los datos</button>
              <button type="button" onClick={handleOpenWeeklyClose} className={botonSec}><Sparkles className="h-3.5 w-3.5" />Cerrar la semana</button>
              <button type="button" onClick={() => setVerHistorial(v => !v)} aria-expanded={verHistorial} className={botonSec}><History className="h-3.5 w-3.5" />{verHistorial ? 'Ocultar semanas cerradas' : 'Semanas cerradas'}</button>
            </div>

            {verHistorial && (
              <WeeklyHistoryView history={reviewHistory} missions={missions} onSelectWeek={(w) => { setSelectedWeek(w); setVerHistorial(false); }} />
            )}

            {/* Horas de la semana (antes "Capacidad vs. Compromiso") */}
            <div className="cd-card space-y-2 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-[var(--text-secondary)]">
                <span className="text-sm font-semibold text-[var(--text-primary)]">Horas de la semana</span>
                <span>
                  Pensaste <strong className="text-[var(--text-primary)]">{committedHours}h</strong> de <strong className="text-[var(--text-primary)]">{weekCapacityHours}h</strong> que tenés · registradas <strong className="text-[var(--text-primary)]">{totalRealHours.toFixed(1)}h</strong>
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                <div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, capacityRatio * 100)}%`, background: isOverCapacity ? '#F43F5E' : capacityRatio > 0.85 ? '#F5B942' : '#3DD68C' }} />
              </div>
              {isOverCapacity && (
                <p className="flex items-center gap-1.5 text-xs text-[#F43F5E]"><AlertTriangle className="h-3.5 w-3.5 shrink-0" />Pensaste más horas de las que tenés esta semana.</p>
              )}
              <p className="text-[11px] text-[var(--text-tertiary)]">Las horas son opcionales: se cargan en el detalle de cada objetivo.</p>
            </div>

            {/* Por día (antes la grilla Lun–Dom de "Misión & Frente") */}
            {weekMissions.length > 0 && (
              <div className="cd-card overflow-x-auto p-4">
                <p className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Qué días trabajás cada cosa</p>
                <div className="min-w-[640px] space-y-2">
                  <div className="grid grid-cols-12 gap-2 text-[11px] font-semibold text-[var(--text-tertiary)]">
                    <div className="col-span-5" />
                    <div className="col-span-7 grid grid-cols-7 gap-1 text-center">
                      {DIAS_SEMANA.map(dia => {
                        const dayDate = getDateForDiaSemana(selectedWeek, dia.key);
                        return <div key={dia.key} className={dayDate === today ? 'text-[var(--text-primary)]' : ''}>{dia.short} {dayDate.slice(8)}</div>;
                      })}
                    </div>
                  </div>
                  {weekMissions.filter(m => m.estado !== 'descartada').map(mission => {
                    const progress = calculateMissionProgress(mission, tasks, meetings, selectedWeek);
                    const ritmo = calculateWeekRitmo(mission, progress, today, selectedWeek);
                    const frenteCfg = FRENTE_CONFIG[mission.frente || 'Otros'];
                    return (
                      <button type="button" key={mission.id} onClick={() => setSelectedMissionId(mission.id)} className="grid w-full grid-cols-12 items-center gap-2 rounded-xl px-1 py-1.5 text-left hover:bg-[var(--bg-surface-muted)]">
                        <div className="col-span-5 min-w-0">
                          <div className="truncate text-sm font-medium text-[var(--text-primary)]">{mission.title}</div>
                          <div className="text-[11px] text-[var(--text-tertiary)]">
                            {mission.tipo === 'cobro' ? 'Cobro' : mission.estado === 'arrastrada' ? 'Pasó a la semana siguiente' : `${progress.avancePct}% · ${ritmo.mensaje}`}
                          </div>
                        </div>
                        <div className="col-span-7 grid grid-cols-7 gap-1">
                          {DIAS_SEMANA.map(dia => (
                            <div key={dia.key} className="h-7 rounded-md" style={mission.diasPlanificados?.includes(dia.key) ? { background: `${frenteCfg.hex}33`, border: `1px solid ${frenteCfg.hex}55` } : { background: 'var(--bg-surface-muted)', opacity: 0.4 }} />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Clientes sin objetivo (antes "Sugeridas desde Horizonte") */}
            {suggestedProjects.length > 0 && (
              <div className="cd-card p-4">
                <p className="mb-2 text-sm font-semibold text-[var(--text-primary)]">Clientes sin objetivo esta semana</p>
                <ul className="space-y-1.5">
                  {suggestedProjects.map(proj => (
                    <li key={proj.id} className="flex items-center gap-3">
                      <span className="min-w-0 flex-1 break-words text-sm text-[var(--text-primary)]">{proj.clientName}</span>
                      <button type="button" disabled={objetivos.length >= OBJETIVOS_MAX} onClick={() => handleQuickConvertProjectToMission(proj)} className={`${botonSec} disabled:opacity-40`} title={objetivos.length >= OBJETIVOS_MAX ? `Ya tenés ${OBJETIVOS_MAX}` : undefined}>
                        <Plus className="h-3 w-3" />Sumar
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Ventana: objetivo con todos los datos (todo opcional menos el título) */}
      {showNewMissionModal && (
        <Ventana titulo="Objetivo con todos los datos" onClose={() => setShowNewMissionModal(false)}>
          <form onSubmit={handleCreateMission} className="space-y-4">
            {formError && (
              <div className="flex items-start gap-2 rounded-xl border border-[#F43F5E55] bg-[#F43F5E14] p-3 text-xs text-[#F43F5E]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{formError}</span>
              </div>
            )}
            <div>
              <label className={etiqueta}>¿Qué querés lograr?</label>
              <input type="text" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="ej: Mandar el Kit a Adrede" className={campo} autoFocus />
            </div>
            <div>
              <label className={etiqueta}>¿Cómo te das cuenta de que está hecho? (opcional)</label>
              <input type="text" value={newResultado} onChange={(e) => setNewResultado(e.target.value)} placeholder="ej: Adrede aprobó el Kit" className={campo} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={etiqueta}>Área</label>
                <select value={newFrente} onChange={(e) => setNewFrente(e.target.value as MissionFrente)} className={campo}>
                  {(['PAF', 'Webs', 'Contenido', 'Comercial', 'Otros'] as MissionFrente[]).map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div>
                <label className={etiqueta}>Tipo</label>
                <select value={newTipo} onChange={(e) => setNewTipo(e.target.value as MissionTipo)} className={campo}>
                  <option value="mision">Objetivo</option>
                  <option value="mantenimiento">Mantenimiento</option>
                  <option value="cobro">Cobro (recordatorio)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={etiqueta}>Cliente</label>
                <select value={newProjectId} onChange={(e) => setNewProjectId(e.target.value)} className={campo}>
                  <option value="">Sin cliente</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.clientName}</option>)}
                </select>
              </div>
              <div>
                <label className={etiqueta}>Horas que le pensás dar</label>
                <input type="number" min="0" max="60" step="0.5" value={newPresupuestoHoras} onChange={(e) => setNewPresupuestoHoras(e.target.value)} placeholder="opcional" className={campo} />
              </div>
            </div>
            <div>
              <label className={etiqueta}>Qué días lo trabajás</label>
              <div className="grid grid-cols-7 gap-1">
                {DIAS_SEMANA.map(dia => {
                  const isSelected = newDias.includes(dia.key);
                  return (
                    <button type="button" key={dia.key} aria-pressed={isSelected}
                      onClick={() => setNewDias(prev => isSelected ? prev.filter(d => d !== dia.key) : [...prev, dia.key])}
                      className={`rounded-lg py-1.5 text-xs font-semibold transition ${isSelected ? 'bg-[var(--solid-contrast-bg,var(--text-primary))] text-[var(--solid-contrast-text,var(--bg-surface))]' : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
                      {dia.short}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">Pasos (opcional)</label>
                {newPasos.length < 5 && <button type="button" onClick={() => setNewPasos(prev => [...prev, ''])} className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">+ Paso</button>}
              </div>
              <div className="space-y-1.5">
                {newPasos.map((paso, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input type="text" value={paso} onChange={(e) => { const u = [...newPasos]; u[idx] = e.target.value; setNewPasos(u); }} placeholder={`Paso ${idx + 1}`} className={campo} />
                    {newPasos.length > 1 && <button type="button" aria-label="Quitar paso" onClick={() => setNewPasos(prev => prev.filter((_, i) => i !== idx))} className="p-1 text-[var(--text-tertiary)] hover:text-[#F43F5E]"><X className="h-3.5 w-3.5" /></button>}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button type="button" onClick={() => setShowNewMissionModal(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]">Cancelar</button>
              <button type="submit" className="btn-solid-primary px-4 py-2 text-xs">Guardar</button>
            </div>
          </form>
        </Ventana>
      )}

      {/* Ventana: cerrar la semana */}
      {showWeeklyClose && (
        <Ventana titulo="Cerrar la semana" ancho="max-w-xl" onClose={() => setShowWeeklyClose(false)}>
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-[var(--bg-surface-muted)] p-3 text-center text-xs">
              <div><div className="text-[var(--text-tertiary)]">Hechas</div><div className="text-lg font-bold text-[#2FB878]">{activeWeekMissions.filter(m => m.estado === 'terminada').length}</div></div>
              <div><div className="text-[var(--text-tertiary)]">Quedaron</div><div className="text-lg font-bold text-[#D9A02F]">{pendientesCierre.length}</div></div>
              <div><div className="text-[var(--text-tertiary)]">Horas (registradas / pensadas)</div><div className="text-lg font-bold text-[var(--text-primary)]">{totalRealHours.toFixed(1)} / {committedHours}</div></div>
            </div>

            {pendientesCierre.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-bold text-[var(--text-primary)]">Lo que quedó: ¿qué hacemos?</h4>
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {pendientesCierre.map(m => {
                    const dec = carryDecisions[m.id] || { action: 'arrastrar' };
                    const op = (action: 'arrastrar' | 'terminar' | 'descartar', label: string) => (
                      <button type="button" onClick={() => setCarryDecisions(prev => ({ ...prev, [m.id]: { action, motivo: action === 'descartar' ? '' : undefined } }))}
                        aria-pressed={dec.action === action}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${dec.action === action ? 'bg-[var(--text-primary)] text-[var(--bg-surface)]' : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'}`}>
                        {label}
                      </button>
                    );
                    return (
                      <div key={m.id} className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3 text-xs">
                        <div className="break-words font-semibold text-[var(--text-primary)]">{m.title}</div>
                        <div className="flex flex-wrap items-center gap-2">
                          {op('arrastrar', 'Pasar a la semana que viene')}
                          {op('terminar', 'Ya está hecha')}
                          {op('descartar', 'Dejarla')}
                        </div>
                        {dec.action === 'descartar' && (
                          <input type="text" value={dec.motivo || ''} onChange={(e) => setCarryDecisions(prev => ({ ...prev, [m.id]: { action: 'descartar', motivo: e.target.value } }))} placeholder="¿Por qué? (opcional)" className={campo} />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className={etiqueta}>¿Qué funcionó y qué te trabó?</label>
              <textarea value={closeLearnings} onChange={(e) => setCloseLearnings(e.target.value)} rows={3} placeholder="ej: Agrupar llamadas los martes me dejó el miércoles libre." className={campo} />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button type="button" onClick={() => setShowWeeklyClose(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]">Cancelar</button>
              <button type="button" onClick={handleConfirmWeeklyClose} className="btn-solid-primary px-4 py-2 text-xs">Cerrar la semana</button>
            </div>
          </div>
        </Ventana>
      )}
    </div>
  );
};

/**
 * PANTALLA DEDICADA DE MISIÓN (NO MODAL)
 * Tocar una misión en los carriles abre esta vista completa
 */
interface MissionScreenProps {
  mission: WeeklyMission;
  tasks: AgendaTask[];
  meetings: AgendaMeeting[];
  projects: Project[];
  onBack: () => void;
  onSaveMission: (m: WeeklyMission) => void;
  onDeleteMission: (id: string) => void;
  onArrastrar: (m: WeeklyMission) => void;
  onDescartar: (m: WeeklyMission, motivo?: string) => void;
  onTerminar: (m: WeeklyMission) => void;
  onTogglePaso: (m: WeeklyMission, pasoId: string) => void;
  onAddTask: (task: Omit<AgendaTask, 'id' | 'createdAt'>) => void;
  onToggleTask: (taskId: string) => void;
  onNavigate: (path: string) => void;
}

const MissionDedicatedScreen: React.FC<MissionScreenProps> = ({
  mission,
  tasks,
  meetings,
  projects,
  onBack,
  onSaveMission,
  onDeleteMission,
  onArrastrar,
  onDescartar,
  onTerminar,
  onTogglePaso,
  onAddTask,
  onToggleTask,
  onNavigate,
}) => {
  const today = getTodayString();
  const progress = calculateMissionProgress(mission, tasks, meetings, mission.weekStart);
  const ritmo = calculateWeekRitmo(mission, progress, today, mission.weekStart);
  const frenteCfg = FRENTE_CONFIG[mission.frente || 'Otros'];
  const projectLinked = projects.find(p => p.id === mission.projectId);

  const [newStepText, setNewStepText] = useState('');
  const [newLinkedTaskText, setNewLinkedTaskText] = useState('');
  const [descarteMotivoInput, setDescarteMotivoInput] = useState('');
  const [showDescartePrompt, setShowDescartePrompt] = useState(false);

  // Tareas vinculadas a esta misión
  const linkedTasks = useMemo(() => {
    return tasks.filter(t => t.missionId === mission.id);
  }, [tasks, mission.id]);

  // Reuniones de la semana que sumaron horas a esta misión
  const linkedMeetings = useMemo(() => {
    const weekSunday = addDays(mission.weekStart, 6);
    return meetings.filter(m => {
      const inWeek = m.date && m.date >= mission.weekStart && m.date <= weekSunday;
      if (!inWeek) return false;
      return m.missionId === mission.id || (mission.projectId && m.projectId === mission.projectId);
    });
  }, [meetings, mission]);

  // Añadir un nuevo paso a la misión
  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStepText.trim()) return;

    const newPaso: MissionPaso = {
      id: `p-${Date.now()}`,
      titulo: newStepText.trim(),
      hecho: false,
    };

    onSaveMission({
      ...mission,
      pasos: [...(mission.pasos || []), newPaso],
    });
    setNewStepText('');
    hapticFeedback.light();
  };

  // Añadir una tarea vinculada a esta misión para hoy
  const handleAddLinkedTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLinkedTaskText.trim()) return;

    onAddTask({
      title: newLinkedTaskText.trim(),
      date: today,
      completed: false,
      missionId: mission.id,
      projectId: mission.projectId,
      projectName: projectLinked?.clientName,
    });

    setNewLinkedTaskText('');
    hapticFeedback.success();
  };

  const hecho = mission.estado === 'terminada' || !!mission.completed;
  const estadoLabel = hecho ? 'Hecho' : mission.estado === 'arrastrada' ? 'Pasó a la semana siguiente' : mission.estado === 'descartada' ? 'Lo dejaste' : 'En curso';
  const esCobroMision = mission.tipo === 'cobro' || !!mission.isAutoCobro;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Arriba: volver y acciones */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]">
          <ArrowLeft className="h-4 w-4" /><span>Volver a la semana</span>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {!hecho && (
            <button type="button" onClick={() => onTerminar(mission)} className="btn-solid-primary flex items-center gap-1.5 px-3 py-1.5 text-xs">
              <CheckCircle2 className="h-4 w-4" /><span>Ya está hecho</span>
            </button>
          )}
          {!esCobroMision && mission.estado !== 'arrastrada' && (
            <button type="button" onClick={() => onArrastrar(mission)} title="Pasarlo a la semana que viene" className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]">
              <RotateCcw className="h-3.5 w-3.5" /><span>A la semana que viene</span>
            </button>
          )}
          <button type="button" onClick={() => setShowDescartePrompt(true)} className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[#F43F5E66] hover:text-[#F43F5E]">
            <X className="h-3.5 w-3.5" /><span>Dejarlo</span>
          </button>
        </div>
      </div>

      {showDescartePrompt && (
        <div className="cd-card space-y-2 p-4 text-xs" style={{ borderColor: '#F43F5E66' }}>
          <div className="font-semibold text-[var(--text-primary)]">¿Lo dejás? Si querés, anotá por qué:</div>
          <input type="text" value={descarteMotivoInput} onChange={(e) => setDescarteMotivoInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setShowDescartePrompt(false); }} placeholder="ej: el cliente cambió la prioridad"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-1.5 text-sm text-[var(--text-primary)]" autoFocus />
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={() => setShowDescartePrompt(false)} className="rounded-lg px-3 py-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Cancelar</button>
            <button type="button" onClick={() => { onDescartar(mission, descarteMotivoInput); setShowDescartePrompt(false); onBack(); }} className="rounded-lg bg-[#F43F5E] px-3 py-1 font-semibold text-white">Dejarlo</button>
          </div>
        </div>
      )}

      {/* El objetivo */}
      <div className="cd-card space-y-5 p-5 sm:p-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="cd-chip" style={hecho ? { background: '#3DD68C26', color: '#2FB878' } : { background: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}>{estadoLabel}</span>
            {mission.frente && mission.frente !== 'Otros' && <span className="cd-chip" style={{ background: `${frenteCfg.hex}22`, color: frenteCfg.hex }}>{mission.frente}</span>}
            {esCobroMision && <span className="cd-chip" style={{ background: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}>Cobro</span>}
            {mission.tipo === 'mantenimiento' && <span className="cd-chip" style={{ background: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}>Mantenimiento</span>}
          </div>
          <h1 className="break-words font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">{mission.title}</h1>
          {projectLinked && (
            <button type="button" onClick={() => onNavigate(`/clientes/${projectLinked.id}`)} className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline">
              <Building2 className="h-3.5 w-3.5" /><span>{projectLinked.clientName} · ver ficha</span>
            </button>
          )}
          {mission.resultadoEsperado && mission.resultadoEsperado.trim() !== mission.title.trim() && (
            <p className="text-sm text-[var(--text-secondary)]">Está hecho cuando: <span className="text-[var(--text-primary)]">{mission.resultadoEsperado}</span></p>
          )}
        </div>

        {/* Avance: solo si hay pasos u horas */}
        {(progress.totalPasos > 0 || progress.presupuestoHoras > 0 || progress.horasReales > 0) && (
          <div className="space-y-1.5 rounded-xl bg-[var(--bg-surface-muted)] p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Avance</span>
              <span className="font-semibold text-[var(--text-primary)]">{progress.avancePct}% · {ritmo.mensaje}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-surface)]">
              <div className="h-full rounded-full transition-all duration-300" style={{ width: `${progress.avancePct}%`, backgroundColor: frenteCfg.hex }} />
            </div>
            <div className="text-[11px] text-[var(--text-tertiary)]">{progress.labelProgreso}</div>
          </div>
        )}

        {/* Pasos */}
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <ListTodo className="h-4 w-4 text-[var(--text-secondary)]" /><span>Pasos{progress.totalPasos ? ` (${progress.pasosHechos}/${progress.totalPasos})` : ''}</span>
          </h3>
          <div className="space-y-1.5">
            {(mission.pasos || []).map((paso) => (
              <button type="button" key={paso.id} onClick={() => onTogglePaso(mission, paso.id)} aria-pressed={paso.hecho}
                className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${paso.hecho ? 'border-[var(--border-subtle)] opacity-60' : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'}`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${paso.hecho ? 'bg-[#3DD68C] text-[#0B0C0F]' : 'border border-[var(--border-strong)]'}`}>
                  {paso.hecho && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
                <span className={`flex-1 text-sm ${paso.hecho ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-primary)]'}`}>{paso.titulo}</span>
              </button>
            ))}
          </div>
          <form onSubmit={handleAddStep} className="mt-2 flex items-center gap-2">
            <input type="text" value={newStepText} onChange={(e) => setNewStepText(e.target.value)} placeholder="+ Sumar un paso (opcional)"
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]" />
            <button type="submit" className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]">Sumar</button>
          </form>
        </div>

        {/* Tareas de la agenda ligadas a este objetivo */}
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Clock className="h-4 w-4 text-[var(--text-secondary)]" /><span>Tareas de la agenda ({linkedTasks.length})</span>
          </h3>
          <div className="space-y-1.5">
            {linkedTasks.length === 0 ? (
              <p className="text-xs text-[var(--text-tertiary)]">Todavía no hay tareas ligadas a este objetivo.</p>
            ) : linkedTasks.map(task => (
              <div key={task.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-2.5 text-sm">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button type="button" onClick={() => onToggleTask(task.id)} aria-label={task.completed ? 'Marcar pendiente' : 'Marcar hecha'}
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${task.completed ? 'bg-[#3DD68C] text-[#0B0C0F]' : 'border border-[var(--border-strong)]'}`}>
                    {task.completed && <Check className="h-3 w-3" strokeWidth={3} />}
                  </button>
                  <span className={`break-words ${task.completed ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-primary)]'}`}>{task.title}</span>
                  <span className="shrink-0 text-[11px] text-[var(--text-tertiary)]">{task.date ? diaCorto(task.date) : ''}</span>
                </div>
                {task.tiempoRealMin ? <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-secondary)]">{task.tiempoRealMin} min</span> : null}
              </div>
            ))}
          </div>
          <form onSubmit={handleAddLinkedTask} className="mt-2 flex items-center gap-2">
            <input type="text" value={newLinkedTaskText} onChange={(e) => setNewLinkedTaskText(e.target.value)} placeholder="+ Tarea para hoy ligada a este objetivo"
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]" />
            <button type="submit" className="btn-solid-primary px-3 py-2 text-xs">Crear tarea</button>
          </form>
        </div>

        {/* Reuniones que suman horas */}
        {linkedMeetings.length > 0 && (
          <div>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Calendar className="h-4 w-4 text-[var(--text-secondary)]" /><span>Reuniones que suman horas ({linkedMeetings.length})</span>
            </h3>
            <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              {linkedMeetings.map(m => (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-2">
                  <span className="break-words">{esReunionPersonal(m) ? 'Personal' : m.title} · {diaCorto(m.date)}</span>
                  <span className="tabular-nums">+{m.durationHours || 1}h</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Borrar */}
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-5">
          <button type="button"
            onClick={() => {
              if (window.confirm('¿Borrar este objetivo? No se puede deshacer.')) {
                hapticFeedback.heavy();
                onDeleteMission(mission.id);
                onBack();
              }
            }}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text-tertiary)] transition hover:bg-[#F43F5E14] hover:text-[#F43F5E]">
            <Trash2 className="h-4 w-4" /><span>Borrar objetivo</span>
          </button>
        </div>
      </div>
    </div>
  );
};


/**
 * VISTA HISTÓRICA DE SEMANAS ANTERIORES
 */
interface HistoryProps {
  history: WeeklyReviewHistoryItem[];
  missions: WeeklyMission[];
  onSelectWeek: (weekStart: string) => void;
}

const WeeklyHistoryView: React.FC<HistoryProps> = ({
  history,
  missions,
  onSelectWeek,
}) => {
  if (history.length === 0) {
    return (
      <div className="cd-card p-8 text-center">
        <History className="w-10 h-10 mx-auto text-[var(--text-tertiary)] mb-3 opacity-60" />
        <h3 className="text-base font-bold text-[var(--text-primary)]">
          Todavía no cerraste ninguna semana
        </h3>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Al terminar la semana, en "Más detalle" tocá "Cerrar la semana".
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {history.map(item => (
        <div 
          key={item.id}
          className="cd-card p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#3DD68C]" />
              <h4 className="text-sm font-bold text-[var(--text-primary)]">
                Semana del {item.weekStart.split("-").reverse().join("/")}
              </h4>
            </div>

            <button
              type="button"
              onClick={() => onSelectWeek(item.weekStart)}
              className="text-xs text-[var(--accent)] hover:underline font-semibold cursor-pointer"
            >
              Ver esa semana →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]">
              <div className="text-[var(--text-tertiary)] text-[10.5px]">Terminadas</div>
              <div className="text-base font-bold text-[#2FB878]">{item.balance.terminadas}/{item.balance.total}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]">
              <div className="text-[var(--text-tertiary)] text-[10.5px]">Pasaron</div>
              <div className="text-base font-bold text-[#D9A02F]">{item.balance.arrastradas}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]">
              <div className="text-[var(--text-tertiary)] text-[10.5px]">Dejadas</div>
              <div className="text-base font-bold text-[var(--text-secondary)]">{item.balance.descartadas}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]">
              <div className="text-[var(--text-tertiary)] text-[10.5px]">Horas</div>
              <div className="text-base font-bold text-[var(--text-primary)]">{item.balance.horasReales}h / {item.balance.horasPresupuestadas}h</div>
            </div>
          </div>

          {item.aprendizaje && (
            <div className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-0.5">
                Lo que anotaste
              </span>
              <p className="text-[var(--text-secondary)] italic">
                "{item.aprendizaje}"
              </p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
