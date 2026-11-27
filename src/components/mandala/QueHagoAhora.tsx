import React, { useState } from 'react';
import { Check, ChevronRight, Shuffle, Wand2 } from 'lucide-react';
import { Mandala } from '../../mandala/types';
import { siguienteTarea, toggleTarea } from '../../mandala/core';

interface Props {
  mandala: Mandala;
  hoy: string;
  onApply: (fn: (m: Mandala) => Mandala) => void;
  onOpen: (pilarId: string, casillaId: string) => void;
}

/** Botón para los días trabados: muestra UNA cosa para hacer (pilar de hoy primero, si no el más atrasado) */
export const QueHagoAhora: React.FC<Props> = ({ mandala, hoy, onApply, onOpen }) => {
  const [abierto, setAbierto] = useState(false);
  const [saltear, setSaltear] = useState<string[]>([]);
  const sig = abierto ? siguienteTarea(mandala, hoy, saltear) : null;

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => { setSaltear([]); setAbierto(true); }}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-90 transition"
      >
        <Wand2 className="w-4 h-4" /> ¿Qué hago ahora?
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3" aria-live="polite">
      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">Ahora hacé esto</p>
      {sig ? (
        <>
          <p className="mt-1 text-base font-bold text-[var(--text-primary)]">
            {sig.tarea ? sig.tarea.texto : `Definí 2 o 3 tareas para "${sig.casilla.texto}"`}
          </p>
          <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ background: sig.pilar.color }} />
            {sig.pilar.nombre} · {sig.casilla.texto}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {sig.tarea && (
              <button
                type="button"
                onClick={() => onApply((m) => toggleTarea(m, sig.pilar.id, sig.casilla.id, sig.tarea!.id))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 text-zinc-950"
              >
                <Check className="w-3.5 h-3.5" /> Hecha
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpen(sig.pilar.id, sig.casilla.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-[var(--border-subtle)] text-[var(--text-primary)]"
            >
              Abrir <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSaltear((s) => [...s, sig.tarea ? sig.tarea.id : sig.casilla.id])}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--text-secondary)]"
            >
              <Shuffle className="w-3.5 h-3.5" /> Otra
            </button>
            <button type="button" onClick={() => setAbierto(false)} className="px-2 py-1.5 text-xs text-[var(--text-tertiary)]">
              Cerrar
            </button>
          </div>
        </>
      ) : (
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="text-sm text-[var(--text-secondary)]">No queda nada pendiente. Sumá tareas en algún pilar.</p>
          <button type="button" onClick={() => setAbierto(false)} className="text-xs text-[var(--text-tertiary)]">Cerrar</button>
        </div>
      )}
    </div>
  );
};
