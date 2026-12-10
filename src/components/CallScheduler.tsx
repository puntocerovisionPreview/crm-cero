import React, { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Prospect } from '../types';
import { ProspectAction, callMeetingFor } from '../prospecting/core';
import { friendlyError } from '../prospecting/actions';
import { addDays, todayLocal } from '../utils/dates';
import { saveMeetingToFirestore, saveTaskToFirestore } from '../utils/firestoreService';
import { PrepTask, prepDateFor, prepDayLabel, prepTaskId, suggestedPrepTasks } from '../prospecting/callPrep';

// Agendador de llamadas: el mismo en Prospección y en Oportunidades
const btn = 'px-3 py-2 rounded-[var(--radius-control)] text-sm font-semibold flex items-center gap-1.5 transition active:scale-95 disabled:opacity-40';
const btnPrimary = `${btn} bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent-strong)]`;
const btnGhost = `${btn} border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]`;
const input =
  'w-full px-3 py-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]';

/**
 * Agendar la llamada: día, hora y duración. Además de cambiar la etapa, la crea en tu
 * agenda (y en Google Calendar si está conectado) con recordatorio 15 minutos antes.
 * Si la reprogramás, se actualiza la misma reunión.
 */
export const CallScheduler: React.FC<{ prospect: Prospect; onAct: (p: Prospect, a: ProspectAction, n?: string) => unknown; onClose: () => void }> = ({ prospect: p, onAct, onClose }) => {
  const today = todayLocal();
  const [date, setDate] = useState(p.callDate && p.callDate >= today ? p.callDate : addDays(today, 1));
  const [time, setTime] = useState(p.callTime || '11:00');
  const [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Preparación: tareas para el día anterior (o hoy, si la llamada es mañana u hoy)
  const [prep, setPrep] = useState<PrepTask[]>(() => suggestedPrepTasks(p));
  const [extra, setExtra] = useState('');
  const prepDate = date ? prepDateFor(date, today) : today;

  const save = async () => {
    if (!date || !time) return setErr('Elegí el día y la hora.');
    setBusy(true);
    setErr(null);
    try {
      await saveMeetingToFirestore(callMeetingFor(p, date, time, minutes, today) as any);
      const chosen = [...prep.filter((t) => t.on), ...(extra.trim() ? [{ key: 'propia', title: extra.trim(), on: true }] : [])];
      await Promise.all(
        chosen.map((t) =>
          saveTaskToFirestore({
            id: prepTaskId(p.id, t.key),
            title: t.title,
            date: prepDate,
            completed: false,
            createdAt: today,
            priority: 'alta',
            projectName: p.studio || p.name,
            notes: `Para la llamada del ${date.slice(8, 10)}/${date.slice(5, 7)} a las ${time}.`,
          } as any)
        )
      );
      await onAct(p, 'call', `${date} ${time}`);
      onClose();
    } catch (e) {
      setErr(`No se pudo agendar: ${friendlyError(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 p-3 rounded-[var(--radius-control)] bg-[var(--bg-app)] border border-[var(--border-subtle)]">
      <p className="text-xs font-semibold text-[var(--text-primary)]">¿Cuándo es la llamada con {p.studio || p.name}? (hora de Argentina)</p>
      <div className="flex items-center gap-1.5 flex-wrap">
        <input type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} className={`${input} w-auto text-xs py-1.5`} aria-label="Día de la llamada" />
        <input type="time" value={time} step={900} onChange={(e) => setTime(e.target.value)} className={`${input} w-auto text-xs py-1.5`} aria-label="Hora de la llamada" />
        <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={`${input} w-auto text-xs py-1.5`} aria-label="Duración">
          {[20, 30, 45, 60].map((m) => (
            <option key={m} value={m}>
              {m} min
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5 pt-1">
        <p className="text-xs font-semibold text-[var(--text-primary)]">Para prepararla, ¿qué agendo para {prepDayLabel(prepDate, today)}?</p>
        <ul className="space-y-1">
          {prep.map((t, i) => (
            <li key={t.key}>
              <label className="flex items-start gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={t.on}
                  onChange={(e) => setPrep((arr) => arr.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))}
                  className="mt-0.5 w-4 h-4 accent-[var(--accent)] shrink-0"
                />
                <span className={t.on ? 'text-[var(--text-primary)]' : ''}>{t.title}</span>
              </label>
            </li>
          ))}
        </ul>
        <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Otra tarea (opcional)" aria-label="Otra tarea de preparación" className={`${input} text-xs py-1.5`} />
      </div>
      {err && <p className="text-xs text-red-400">{err}</p>}
      <div className="flex gap-1.5">
        <button type="button" disabled={busy} className={`${btnPrimary} py-1.5 text-xs`} onClick={save}>
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Agendar llamada
          {prep.some((t) => t.on) || extra.trim() ? ` y ${prep.filter((t) => t.on).length + (extra.trim() ? 1 : 0)} tareas` : ''}
        </button>
        <button type="button" disabled={busy} className={`${btnGhost} py-1.5 text-xs`} onClick={onClose}>
          Cancelar
        </button>
      </div>
      <p className="text-[11px] text-[var(--text-tertiary)]">La llamada queda en tu Agenda con aviso 1 hora antes (y en Google Calendar si está conectado). Las tareas aparecen en Hoy ese día.</p>
    </div>
  );
};
