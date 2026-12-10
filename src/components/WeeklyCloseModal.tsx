import React, { useEffect, useState } from 'react';
import { AgendaTask, AgendaMeeting, Project, IncomeRecord, WeeklyGoal } from '../types';
import { getTodayString, getWeekMonday, addDays } from '../utils/storage';
import { formatCurrency } from '../utils/pricingCatalog';
import { hapticFeedback } from '../utils/haptics';
import { 
  CheckCircle2, 
  X, 
  Sparkles, 
  TrendingUp, 
  Calendar, 
  Clock, 
  DollarSign, 
  Target, 
  Plus, 
  Check, 
  Loader2,
  Award,
  AlertCircle
} from 'lucide-react';
import { getAuthHeaders } from '../utils/authAccess';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  tasks: AgendaTask[];
  meetings: AgendaMeeting[];
  projects: Project[];
  incomes: IncomeRecord[];
  onAddWeeklyGoal: (title: string, category?: 'ventas' | 'produccion' | 'organizacion' | 'general') => void;
  privacyMode?: boolean;
}

interface SuggestedGoal {
  title: string;
  category: 'ventas' | 'produccion' | 'organizacion' | 'general';
  added?: boolean;
}

export const WeeklyCloseModal: React.FC<Props> = ({
  isOpen,
  onClose,
  tasks,
  meetings,
  projects,
  incomes,
  onAddWeeklyGoal,
  privacyMode = false,
}) => {
  const today = getTodayString();
  const weekMonday = getWeekMonday(today);
  const weekSunday = addDays(weekMonday, 6);

  const [loadingAi, setLoadingAi] = useState(false);
  const [aiGoals, setAiGoals] = useState<SuggestedGoal[]>([]);
  const [errorAi, setErrorAi] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // 1. Calculations for current week
  const weekTasks = tasks.filter(t => t.date && t.date >= weekMonday && t.date <= weekSunday);
  const completedTasks = weekTasks.filter(t => t.completed);
  const taskCompletionRate = weekTasks.length > 0 
    ? Math.round((completedTasks.length / weekTasks.length) * 100) 
    : 100;

  const weekMeetings = meetings.filter(m => m.date && m.date >= weekMonday && m.date <= weekSunday);
  const completedMeetings = weekMeetings.filter(m => m.completed);
  
  // Hours of consulting: 1h per completed meeting by default or custom
  const pafConsultingSessions = completedMeetings.filter(m => 
    m.title.toLowerCase().includes('paf') || 
    m.notes?.toLowerCase().includes('paf') ||
    projects.some(p => p.id === m.projectId && p.projectType?.startsWith('paf'))
  );
  // Sin horas inventadas: se cuentan las sesiones hechas

  // Incomes collected this week
  const weekIncomes = incomes.filter(inc => inc.date && inc.date >= weekMonday && inc.date <= weekSunday && inc.status === 'cobrado');
  const totalArs = weekIncomes.filter(i => i.currency === 'ARS').reduce((acc, i) => acc + i.amount, 0);
  const totalUsd = weekIncomes.filter(i => i.currency === 'USD').reduce((acc, i) => acc + i.amount, 0);

  // Active PAF Clients in progress
  const activePafClients = projects.filter(p => !p.archived && p.projectType?.startsWith('paf'));

  const handleGenerateAiGoals = async () => {
    hapticFeedback.medium();
    setLoadingAi(true);
    setErrorAi(null);

    try {
      const summaryPayload = {
        weekStart: weekMonday,
        weekEnd: weekSunday,
        taskCompletionRate: `${taskCompletionRate}%`,
        tasksCompleted: completedTasks.length,
        tasksPending: weekTasks.length - completedTasks.length,
        pafSessionsCompleted: pafConsultingSessions.length,
        incomesCollectedARS: totalArs,
        incomesCollectedUSD: totalUsd,
        activePafClients: activePafClients.map(p => ({
          name: p.clientName,
          stage: p.pafStage || 'En curso',
        })),
      };

      const res = await fetch('/api/ai/suggest-weekly-goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({ summary: summaryPayload }),
      });

      if (!res.ok) {
        throw new Error('No se pudo conectar con el asistente de IA.');
      }

      const data = await res.json();
      if (data.success && Array.isArray(data.goals)) {
        setAiGoals(data.goals.map((g: any) => ({ ...g, added: false })));
      } else {
        throw new Error('Respuesta inválida de IA.');
      }
    } catch (err: any) {
      console.error('Error generating AI goals:', err);
      setErrorAi(err.message || 'Error al sugerir objetivos.');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleAddGoal = (index: number) => {
    hapticFeedback.success();
    const goal = aiGoals[index];
    if (!goal || goal.added) return;

    onAddWeeklyGoal(goal.title, goal.category);
    setAiGoals(prev => prev.map((g, i) => (i === index ? { ...g, added: true } : g)));
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div 
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-t-[22px] sm:rounded-[22px] shadow-2xl p-6 safe-area-pb overflow-hidden relative max-h-[90vh] flex flex-col t-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--semantic-indigo)]/20 border border-[var(--semantic-indigo)]/30 flex items-center justify-center text-[var(--semantic-indigo)]">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Cierre de la semana
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Semana del {weekMonday.split('-').reverse().slice(0, 2).join('/')} al {weekSunday.split('-').reverse().slice(0, 2).join('/')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto py-4 space-y-4 pr-1">
          {/* Metrics 4-grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
              <span className="text-[10px] text-[var(--text-secondary)] uppercase font-bold tracking-wider block">
                Cumplimiento Tareas
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-lg font-black text-[var(--text-primary)] font-mono">
                  {taskCompletionRate}%
                </span>
                <span className="text-xs text-[var(--text-secondary)]">
                  ({completedTasks.length}/{weekTasks.length})
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
              <span className="text-[10px] text-[var(--text-secondary)] uppercase font-bold tracking-wider block">
                Sesiones PAF
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-lg font-black text-[var(--text-primary)] font-mono">
                  {pafConsultingSessions.length}
                </span>
                <span className="text-xs text-[var(--text-secondary)]">
                  {pafConsultingSessions.length === 1 ? 'hecha' : 'hechas'}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
              <span className="text-[10px] text-[var(--text-secondary)] uppercase font-bold tracking-wider block">
                Cobrado en ARS
              </span>
              <span className="text-lg font-black text-[var(--semantic-green)] font-mono block mt-1">
                {privacyMode ? '$ ••••••' : formatCurrency(totalArs, 'ARS')}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
              <span className="text-[10px] text-[var(--text-secondary)] uppercase font-bold tracking-wider block">
                Cobrado en USD
              </span>
              <span className="text-lg font-black text-[var(--semantic-green)] font-mono block mt-1">
                {privacyMode ? '$ ••••••' : formatCurrency(totalUsd, 'USD')}
              </span>
            </div>
          </div>

          {/* AI Strategy Suggestion Section */}
          <div className="p-4 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--semantic-indigo)]" />
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Ideas para la próxima semana
                </span>
              </div>

              <button
                type="button"
                onClick={handleGenerateAiGoals}
                disabled={loadingAi}
                className="px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-strong)] text-[var(--on-accent)] text-xs font-semibold flex items-center gap-1.5 shadow transition-[color,background-color,border-color,opacity,box-shadow,transform,width,stroke-dashoffset] disabled:opacity-50 cursor-pointer"
              >
                {loadingAi ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Analizando…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Sugerir</span>
                  </>
                )}
              </button>
            </div>

            {errorAi && (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorAi}</span>
              </div>
            )}

            {aiGoals.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-secondary)] font-medium block">
                  Sugerencias (aceptá las que te sirvan):
                </span>
                {aiGoals.map((g, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text-primary)] leading-snug">
                        {g.title}
                      </p>
                      <span className="text-[10px] text-[var(--text-secondary)] uppercase font-mono tracking-wider">
                        {g.category}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddGoal(idx)}
                      disabled={g.added}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 transition ${
                        g.added
                          ? 'bg-[var(--semantic-green)]/20 text-[var(--semantic-green)] border border-[var(--semantic-green)]/30'
                          : 'bg-[var(--bg-surface-muted)] hover:bg-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer'
                      }`}
                    >
                      {g.added ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Agregado</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>Aceptar</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-[var(--border-subtle)] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--bg-surface-muted)] hover:bg-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
