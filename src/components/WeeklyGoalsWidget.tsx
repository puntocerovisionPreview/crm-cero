import React from 'react';
import { WeeklyGoal, WeeklyMission } from '../types';
import { ObjetivosSemana } from './ObjetivosSemana';
import { navigateTo } from '../utils/router';

interface Props {
  weekStart: string; // YYYY-MM-DD Monday
  goals: WeeklyGoal[];
  /** Se acepta por compatibilidad: la lista ya es corta y siempre se ve */
  defaultCollapsed?: boolean;
  onAddGoal: (title: string, category?: 'ventas' | 'produccion' | 'organizacion' | 'general') => void;
  onToggleGoal: (id: string) => void;
  onUpdateGoal: (id: string, updates: Partial<WeeklyGoal>) => void;
  onDeleteGoal: (id: string) => void;
  onViewAll?: () => void;
}

/**
 * Widget de Hoy: "Esta semana quiero lograr". Es la MISMA lista que Semana y el Escritorio
 * (misiones de la semana sin cobros, más las propuestas del viernes como sugerencia).
 * Crear es un solo campo; el detalle (pasos, horas, borrar) está en Semana.
 */
export const WeeklyGoalsWidget: React.FC<Props> = ({ weekStart, goals, onAddGoal, onUpdateGoal, onViewAll }) => {
  const verSemana = onViewAll || (() => navigateTo('/semana'));
  return (
    <div className="cd-card mb-4 p-4 sm:p-5">
      <ObjetivosSemana
        compacto
        weekStart={weekStart}
        missions={goals as WeeklyMission[]}
        onCreateTitle={(t) => onAddGoal(t, 'general')}
        onUpdate={(id, updates) => onUpdateGoal(id, updates as Partial<WeeklyGoal>)}
        onOpen={(id) => navigateTo(`/semana/mision/${id}`)}
        onVerSemana={verSemana}
      />
    </div>
  );
};
