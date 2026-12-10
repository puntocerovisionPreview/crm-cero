import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

/** El control de siempre antes de que el estudio vea una entrega (no bloquea: es para no olvidarse) */
export const CONTROL_ENTREGA = [
  'Versión y fecha correctas',
  'Arriba está el resumen de lo que entregamos',
  'Nada interno: sin notas, ficha, Tally ni borradores',
  'Subida a su carpeta › Resultados',
];

/**
 * "Antes de mostrarla": las 4 casillas en línea. Arrancan destildadas (sobre todo "Nada interno").
 * Se puede seguir igual ("Mostrarla igual"), pero siempre se ven antes de que le llegue.
 */
export const ControlEntrega: React.FC<{
  onConfirmar: () => void;
  onCancelar: () => void;
  /** Texto del botón con todo tildado (ej. "Entregar") */
  accion?: string;
  busy?: boolean;
}> = ({ onConfirmar, onCancelar, accion = 'Mostrarla', busy }) => {
  const [checks, setChecks] = useState<boolean[]>(() => CONTROL_ENTREGA.map(() => false));
  const todo = checks.every(Boolean);
  return (
    <div role="group" aria-label="Antes de mostrarla" className="rounded-xl border border-amber-400/40 bg-amber-400/[0.06] p-3 space-y-1.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"><ShieldCheck className="h-3.5 w-3.5 text-[var(--semantic-amber)]" aria-hidden />Antes de mostrarla</p>
      {CONTROL_ENTREGA.map((c, i) => (
        <label key={c} className="flex min-h-[32px] items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input type="checkbox" className="h-4 w-4" checked={!!checks[i]} onChange={(e) => setChecks((x) => x.map((v, j) => (j === i ? e.target.checked : v)))} />{c}
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button type="button" onClick={onConfirmar} disabled={busy} className="btn-solid-primary inline-flex h-9 items-center px-3.5 text-xs disabled:opacity-50">{todo ? accion : `${accion} igual`}</button>
        <button type="button" onClick={onCancelar} className="inline-flex h-9 items-center rounded-xl px-3 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Todavía no</button>
      </div>
    </div>
  );
};
