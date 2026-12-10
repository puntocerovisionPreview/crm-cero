import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Clock,
  FolderKanban,
  CheckCircle2,
  Circle,
  Trash2,
  Plus,
  Phone,
  MessageCircle,
  AlertCircle,
  Check,
  ListTodo,
  ChevronDown,
  X,
} from 'lucide-react';
import { AgendaTask, AgendaMeeting, Project, DailyAllocationBucketId, TaskPriority, SecondBrainNote, WeeklyMission } from '../types';
import { TASK_CATEGORIES, TASK_PRIORITIES } from '../utils/taskCategories';
import { hapticFeedback } from '../utils/haptics';
import { addDays, getTodayString, getWeekMonday } from '../utils/storage';
import { formatWhatsAppUrl, formatTelUrl } from '../utils/contact';
import { BacklinksPanel } from '../components/BacklinksPanel';
import { LocalGraphWidget } from '../components/LocalGraphWidget';
import { buildLinkCatalog, extractAllAppRelations } from '../lib/links';
import { resolveTaskProject } from '../utils/taskProject';
import { RECURRENCE_OPTIONS, makeRecurrence } from '../utils/recurrence';
import type { TaskRecurrencePreset } from '../types';

interface Props {
  itemId: string;
  tasks: AgendaTask[];
  meetings: AgendaMeeting[];
  projects: Project[];
  missions?: WeeklyMission[];
  allNotes?: SecondBrainNote[];
  onBack: () => void;
  onNavigateToProject?: (projectId: string) => void;
  onNavigate?: (path: string) => void;
  onToggleTask: (id: string) => void;
  onToggleMeeting: (id: string) => void;
  onMoveTaskDate: (id: string, targetDate: string) => void;
  onMoveMeetingDate: (id: string, targetDate: string) => void;
  onDeleteTask: (id: string) => void;
  onDeleteMeeting: (id: string) => void;
  onUpdateTask?: (id: string, updates: Partial<AgendaTask>) => void;
  onUpdateMeeting?: (id: string, updates: Partial<AgendaMeeting>) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => void;
  onAddSubtask?: (taskId: string, title: string) => void;
  onDeleteSubtask?: (taskId: string, subtaskId: string) => void;
  privacyMode?: boolean;
}

type Patch = Partial<AgendaTask> & Partial<AgendaMeeting>;

const inputCls =
  'w-full bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:border-[var(--text-secondary)]';
const labelCls = 'text-[13px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5 mb-1.5';
const chipCls = (active: boolean) =>
  `h-9 px-3.5 rounded-full text-[13px] font-medium border transition cursor-pointer ${
    active
      ? 'bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]'
      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
  }`;

const isFullDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number(v.slice(0, 4)) >= 2000;

/** Busca la tarea o reunión. Si se borró mientras estaba abierta, muestra un aviso (sin romper los hooks). */
export const TaskDetailView: React.FC<Props> = (props) => {
  const task = props.tasks.find(t => t.id === props.itemId);
  const meeting = !task ? props.meetings.find(m => m.id === props.itemId) : undefined;

  if (!task && !meeting) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-[var(--text-primary)]">
        <AlertCircle className="w-10 h-10 text-[var(--text-tertiary)] mb-3" />
        <h2 className="text-[17px] font-semibold">No está más</h2>
        <p className="text-[13px] text-[var(--text-secondary)] mt-1 mb-4">
          La tarea o reunión que querés abrir ya se borró. Si fue sin querer, está en la papelera.
        </p>
        <button
          type="button"
          onClick={props.onBack}
          className="h-11 px-5 rounded-[12px] bg-[var(--accent)] text-[var(--on-accent)] text-[14px] font-semibold"
        >
          Volver
        </button>
      </div>
    );
  }

  return <TaskDetailBody key={props.itemId} {...props} task={task} meeting={meeting} />;
};

const TaskDetailBody: React.FC<Props & { task?: AgendaTask; meeting?: AgendaMeeting }> = ({
  task,
  meeting,
  tasks,
  meetings,
  projects,
  missions = [],
  allNotes = [],
  onBack,
  onNavigateToProject,
  onNavigate,
  onToggleTask,
  onToggleMeeting,
  onMoveTaskDate,
  onMoveMeetingDate,
  onDeleteTask,
  onDeleteMeeting,
  onUpdateTask,
  onUpdateMeeting,
  onToggleSubtask,
  onAddSubtask,
  onDeleteSubtask,
  privacyMode = false,
}) => {
  const isTask = Boolean(task);
  const data = (task || meeting)!;
  const today = getTodayString();
  const tomorrow = addDays(today, 1);
  const nextWeek = addDays(today, 7);

  const [title, setTitle] = useState(data.title);
  const [date, setDate] = useState(data.date);
  const [time, setTime] = useState(data.time || '');
  const [notes, setNotes] = useState(data.notes || '');
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const linkedProject = isTask
    ? resolveTaskProject(data as AgendaTask, projects)
    : projects.find(p => p.id === data.projectId || (p.clientName && p.clientName.toLowerCase() === (data.projectName || '').toLowerCase()));

  // ---- Todo se guarda solo: al salir del campo o 1,5 s después de dejar de escribir.
  // Al salir de la pantalla (flecha de volver) se guarda lo que quedó pendiente.
  const pending = useRef<Patch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef<(u: Patch) => void>(() => {});
  saveRef.current = (u) => {
    if (Object.keys(u).length === 0) return;
    if (isTask) onUpdateTask?.(data.id, u as Partial<AgendaTask>);
    else onUpdateMeeting?.(data.id, u as Partial<AgendaMeeting>);
    setSavedAt(Date.now());
  };
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const u = pending.current;
    pending.current = {};
    saveRef.current(u);
  };
  const queue = (u: Patch, now = false) => {
    pending.current = { ...pending.current, ...u };
    if (now) {
      flush();
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1500);
  };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!savedAt) return;
    const t = setTimeout(() => setSavedAt(null), 2000);
    return () => clearTimeout(t);
  }, [savedAt]);

  const commitTitle = () => {
    const v = title.trim();
    if (!v) {
      setTitle(data.title);
      return;
    }
    if (v !== data.title) queue({ title: v }, true);
  };
  const commitTime = (v: string, now = false) => {
    if ((v || '') !== (data.time || '')) queue({ time: v || undefined }, now);
  };

  const moveTo = (targetDate: string) => {
    if (!isFullDate(targetDate) || targetDate === data.date) return;
    hapticFeedback.selection();
    setDate(targetDate);
    if (isTask) onMoveTaskDate(data.id, targetDate);
    else onMoveMeetingDate(data.id, targetDate);
  };

  const setClient = (projectId: string) => {
    hapticFeedback.selection();
    const p = projects.find(x => x.id === projectId);
    queue(p ? { projectId: p.id, projectName: p.clientName } : { projectId: undefined, projectName: undefined }, true);
  };

  const handleToggle = () => {
    hapticFeedback.medium();
    if (isTask) onToggleTask(data.id);
    else onToggleMeeting(data.id);
  };

  const handleDelete = () => {
    hapticFeedback.heavy();
    pending.current = {};
    if (timer.current) clearTimeout(timer.current);
    if (isTask) onDeleteTask(data.id);
    else onDeleteMeeting(data.id);
    onBack();
  };

  const handleAddSubtaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtaskTitle.trim() || !onAddSubtask) return;
    hapticFeedback.light();
    onAddSubtask(data.id, newSubtaskTitle.trim());
    setNewSubtaskTitle('');
  };

  // Escape cierra la confirmación de borrar
  useEffect(() => {
    if (!showDeleteConfirm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDeleteConfirm(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showDeleteConfirm]);

  const isCompleted = data.completed;
  const subtasks = isTask ? (data as AgendaTask).subtasks || [] : [];
  const completedSubtasks = subtasks.filter(s => s.completed).length;
  const taskCategory = isTask ? ((data as AgendaTask).category || 'general') : 'general';
  const taskPriority: TaskPriority = isTask ? ((data as AgendaTask).priority || 'media') : 'media';
  const missionId = data.missionId || '';
  const thisWeek = getWeekMonday(today);
  const missionOptions = missions.filter(m => (m.weekStart === thisWeek && m.estado !== 'descartada') || m.id === missionId);
  const clientPhone = (data as AgendaMeeting).clientPhone || '';
  const currentProjectId = linkedProject?.id || data.projectId || '';

  return (
    <div className="flex-1 flex flex-col min-h-0 text-[var(--text-primary)] overflow-y-auto animate-in slide-in-from-right-4 duration-150">
      <div className="max-w-3xl w-full mx-auto p-4 sm:p-6 space-y-4 pb-24">
        {/* Estado de guardado + borrar (para volver está la flecha de arriba) */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-[var(--text-tertiary)]" aria-live="polite">
            {savedAt ? (
              <span className="inline-flex items-center gap-1 text-[var(--semantic-green)]">
                <Check className="w-3.5 h-3.5" /> Guardado
              </span>
            ) : (
              <>{isTask ? 'Tarea' : 'Reunión'} · se guarda sola</>
            )}
          </span>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="h-9 px-3.5 rounded-full border border-[var(--border-subtle)] text-[13px] text-[var(--text-secondary)] hover:text-[var(--semantic-red)] flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Eliminar
          </button>
        </div>

        {/* Título y estado */}
        <div className="cd-card p-5 space-y-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={handleToggle}
              className="mt-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition cursor-pointer"
              aria-label={isCompleted ? 'Marcar pendiente' : 'Marcar hecha'}
            >
              {isCompleted ? <CheckCircle2 className="w-6 h-6 text-[var(--semantic-green)]" /> : <Circle className="w-6 h-6" />}
            </button>
            <div className="flex-1 min-w-0">
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={e => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                placeholder="¿Qué hay que hacer?"
                aria-label="Título"
                className="w-full bg-transparent text-[17px] sm:text-[19px] font-semibold text-[var(--text-primary)] focus:outline-none border-b border-transparent focus:border-[var(--border-strong)] pb-1"
              />
              <span className="text-[13px] text-[var(--text-secondary)]">{isCompleted ? 'Hecha' : 'Pendiente'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <span className="text-[13px] text-[var(--text-tertiary)]">Mover a:</span>
            <button type="button" onClick={() => moveTo(today)} className={chipCls(date === today)}>Hoy</button>
            <button type="button" onClick={() => moveTo(tomorrow)} className={chipCls(date === tomorrow)}>Mañana</button>
            <button type="button" onClick={() => moveTo(nextWeek)} className={chipCls(date === nextWeek)}>En una semana</button>
          </div>
        </div>

        {/* Fecha, hora y cliente */}
        <div className="cd-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="detail-date" className={labelCls}>
              <Calendar className="w-3.5 h-3.5" /> Fecha
            </label>
            <input
              id="detail-date"
              type="date"
              value={date}
              onChange={e => {
                setDate(e.target.value);
                moveTo(e.target.value);
              }}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="detail-time" className={labelCls}>
              <Clock className="w-3.5 h-3.5" /> Hora (opcional)
            </label>
            <input
              id="detail-time"
              type="time"
              value={time}
              onChange={e => {
                setTime(e.target.value);
                commitTime(e.target.value);
              }}
              onBlur={e => commitTime(e.target.value, true)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="detail-client" className={labelCls}>
              <FolderKanban className="w-3.5 h-3.5" /> Cliente
            </label>
            <select id="detail-client" value={currentProjectId} onChange={e => setClient(e.target.value)} className={inputCls}>
              <option value="">Sin cliente (personal)</option>
              {projects
                .filter(p => !p.archived || p.id === currentProjectId)
                .map(p => (
                  <option key={p.id} value={p.id}>
                    {p.clientName}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {linkedProject && onNavigateToProject && (
          <div className="cd-card p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14px] font-semibold truncate">{linkedProject.clientName}</p>
              <p className="text-[13px] text-[var(--text-secondary)] truncate">
                {linkedProject.ownerName ? `${linkedProject.ownerName} · ` : ''}
                {linkedProject.projectType === 'web' ? 'Web' : 'PAF'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateToProject(linkedProject.id)}
              className="h-9 px-3.5 rounded-full border border-[var(--border-subtle)] text-[13px] font-medium hover:bg-[var(--bg-surface-muted)] cursor-pointer shrink-0"
            >
              Abrir ficha
            </button>
          </div>
        )}

        {/* Prioridad (tareas) */}
        {isTask && (
          <div className="cd-card p-4">
            <span className={labelCls}>Prioridad</span>
            <div className="grid grid-cols-3 gap-2">
              {(['alta', 'media', 'baja'] as TaskPriority[]).map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    hapticFeedback.selection();
                    if (p !== taskPriority) queue({ priority: p }, true);
                  }}
                  className={`h-10 rounded-xl text-[13px] font-medium border transition cursor-pointer ${
                    taskPriority === p
                      ? 'bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {TASK_PRIORITIES[p].label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Notas (tareas y reuniones) */}
        <div className="cd-card p-4 space-y-3">
          <label htmlFor="detail-notes" className={labelCls}>
            {isTask ? 'Notas' : 'Notas de la reunión'}
          </label>
          <textarea
            id="detail-notes"
            rows={4}
            value={notes}
            onChange={e => {
              setNotes(e.target.value);
              queue({ notes: e.target.value.trim() || undefined });
            }}
            onBlur={() => {
              if (Object.keys(pending.current).length) flush();
            }}
            placeholder={isTask ? 'Lo que tengas que recordar de esta tarea…' : 'Objetivos, acuerdos y próximos pasos…'}
            className={inputCls}
          />
          {!isTask && clientPhone && (
            <div className="flex items-center gap-2 flex-wrap">
              <a
                href={formatWhatsAppUrl(clientPhone, `Hola, nos vemos en nuestra reunión de las ${time || '11:00'} hs!`)}
                target="_blank"
                rel="noreferrer"
                className="h-9 px-3.5 rounded-full border border-[var(--border-subtle)] text-[13px] font-medium flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[var(--semantic-green)]" /> Avisar por WhatsApp
              </a>
              <a
                href={formatTelUrl(clientPhone)}
                className="h-9 px-3.5 rounded-full border border-[var(--border-subtle)] text-[13px] font-medium flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" /> Llamar
              </a>
            </div>
          )}
        </div>

        {/* Pasos (subtareas) */}
        {isTask && (
          <div className="cd-card p-4 space-y-3">
            <span className={labelCls}>
              <ListTodo className="w-3.5 h-3.5" /> Pasos ({completedSubtasks}/{subtasks.length})
            </span>
            <form onSubmit={handleAddSubtaskSubmit} className="flex gap-2">
              <input
                type="text"
                placeholder="Agregar un paso…"
                value={newSubtaskTitle}
                onChange={e => setNewSubtaskTitle(e.target.value)}
                className={inputCls}
              />
              <button
                type="submit"
                className="h-10 px-3.5 rounded-xl border border-[var(--border-subtle)] text-[13px] font-medium flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar
              </button>
            </form>
            {subtasks.length > 0 && (
              <div className="rounded-[12px] bg-[var(--bg-surface-elevated)] divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)]">
                {subtasks.map(s => (
                  <div key={s.id} className="flex items-center justify-between min-h-[44px] px-3">
                    <button
                      type="button"
                      onClick={() => {
                        hapticFeedback.light();
                        onToggleSubtask?.(data.id, s.id);
                      }}
                      className="flex items-center gap-2 text-[14px] text-left flex-1 py-2 cursor-pointer"
                    >
                      {s.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--semantic-green)] shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                      )}
                      <span className={s.completed ? 'line-through text-[var(--text-tertiary)]' : ''}>{s.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSubtask?.(data.id, s.id)}
                      className="text-[var(--text-tertiary)] hover:text-[var(--semantic-red)] p-2 cursor-pointer"
                      aria-label="Borrar paso"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Más opciones: misión, tipo, repetición y vínculos */}
        <div className="cd-card">
          <button
            type="button"
            onClick={() => setShowMore(v => !v)}
            aria-expanded={showMore}
            className="w-full flex items-center justify-between px-4 py-3 text-[14px] font-semibold cursor-pointer"
          >
            Más opciones
            <ChevronDown className={`w-4 h-4 text-[var(--text-tertiary)] transition-transform ${showMore ? 'rotate-180' : ''}`} />
          </button>
          {showMore && (
            <div className="px-4 pb-4 space-y-4 border-t border-[var(--border-subtle)] pt-4">
              {isTask && (
                <div>
                  <label htmlFor="detail-mission" className={labelCls}>
                    Misión de la semana
                  </label>
                  <select
                    id="detail-mission"
                    value={missionId}
                    onChange={e => {
                      hapticFeedback.selection();
                      queue({ missionId: e.target.value || undefined }, true);
                    }}
                    className={inputCls}
                  >
                    <option value="">Sin misión</option>
                    {missionOptions.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {isTask && (
                <div>
                  <span className={labelCls}>Tipo</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {(Object.keys(TASK_CATEGORIES) as (DailyAllocationBucketId | 'general')[]).map(catId => {
                      const cfg = TASK_CATEGORIES[catId];
                      const IconComp = cfg.icon;
                      return (
                        <button
                          key={catId}
                          type="button"
                          onClick={() => {
                            hapticFeedback.selection();
                            if (catId !== taskCategory) queue({ category: catId }, true);
                          }}
                          className={`${chipCls(taskCategory === catId)} flex items-center gap-1.5`}
                        >
                          <IconComp className="w-3.5 h-3.5" />
                          {cfg.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {isTask && (
                <div>
                  <label htmlFor="detail-recurrence" className={labelCls}>
                    Repetir
                  </label>
                  <select
                    id="detail-recurrence"
                    value={(data as AgendaTask).recurrence?.preset || ''}
                    onChange={e => {
                      hapticFeedback.selection();
                      const rec = makeRecurrence(e.target.value as TaskRecurrencePreset | '', data.date);
                      queue({ recurrence: rec, recurrenceSpawned: false } as Patch, true);
                    }}
                    className={inputCls}
                  >
                    <option value="">No se repite</option>
                    {RECURRENCE_OPTIONS.map(o => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  {(data as AgendaTask).recurrence && (
                    <p className="text-[13px] text-[var(--text-tertiary)] mt-1.5">Cuando la termines, se crea sola la próxima.</p>
                  )}
                </div>
              )}
              <LocalGraphWidget
                entityId={data.id}
                catalog={buildLinkCatalog({ notes: allNotes, tasks, projects, meetings })}
                relations={extractAllAppRelations({ notes: allNotes, tasks, projects, meetings })}
                onNavigate={onNavigate}
                privacyMode={privacyMode}
              />
              <BacklinksPanel
                entityId={data.id}
                relations={extractAllAppRelations({ notes: allNotes, tasks, projects, meetings })}
                catalog={buildLinkCatalog({ notes: allNotes, tasks, projects, meetings })}
                onNavigate={onNavigate}
              />
            </div>
          )}
        </div>
      </div>

      {/* Confirmar borrar: se cierra con Escape, tocando afuera o con la X */}
      {showDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-delete-title"
            onClick={e => e.stopPropagation()}
            className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-t-[22px] sm:rounded-[22px] max-w-sm w-full p-5 space-y-4 safe-area-pb"
          >
            <div className="flex items-start justify-between gap-3">
              <h4 id="detail-delete-title" className="text-[17px] font-semibold">
                ¿Eliminar {isTask ? 'esta tarea' : 'esta reunión'}?
              </h4>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                aria-label="Cerrar"
                className="p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[14px] text-[var(--text-secondary)]">Va a la papelera. La podés recuperar.</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="h-10 px-4 rounded-xl border border-[var(--border-subtle)] text-[14px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="h-10 px-4 rounded-xl bg-[var(--semantic-red)] text-white text-[14px] font-semibold cursor-pointer"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
