import type { AgendaTask } from '../types';

export type KanbanStage = 'todo' | 'inprogress' | 'done';

/**
 * Qué hay que hacer al mover una tarea en el Kanban.
 * - `toggle`: pasa por el tildado normal (crea la próxima si se repite y guarda el día en que se terminó).
 * - `updates`: lo demás (columna y, si corresponde, la fecha). Nunca se mueve la fecha a mañana sin pedirlo.
 */
export function kanbanMove(
  task: Pick<AgendaTask, 'completed' | 'date' | 'kanbanStatus'>,
  target: KanbanStage,
  today: string,
): { toggle: boolean; updates: Partial<AgendaTask> | null } {
  if (target === 'done') {
    // Ya hecha: nada. Si no, el tildado normal (completed + completedAt + repetición)
    return { toggle: !task.completed, updates: null };
  }
  const toggle = Boolean(task.completed);
  if (target === 'inprogress') {
    const updates: Partial<AgendaTask> = { kanbanStatus: 'inprogress' };
    // Empezar algo de una fecha futura lo trae a hoy (como antes)
    if (task.date && task.date > today) updates.date = today;
    return { toggle, updates };
  }
  // "Por hacer": solo cambia la columna, la fecha queda como estaba
  return { toggle, updates: { kanbanStatus: 'todo' } };
}

/** "Por hacer" muestra lo de hoy y lo atrasado (o todo, si se pide). */
export function kanbanTodoVisible(task: Pick<AgendaTask, 'date'>, today: string, showAll: boolean): boolean {
  return showAll || !task.date || task.date <= today;
}
