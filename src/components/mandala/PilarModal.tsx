import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Sun, Trash2, X } from 'lucide-react';
import { ModalPortal } from '../ModalPortal';
import { Anillo, EstadoCasilla, Mandala, MandalaCasilla, MandalaPilar } from '../../mandala/types';
import {
  ESTADOS,
  addTarea,
  avanceCasilla,
  avancePilar,
  casillasHechas,
  removeTarea,
  setPilarNombre,
  sugerenciasPendientes,
  toggleTarea,
  updateCasilla,
  updateTarea,
} from '../../mandala/core';
import { SUGERENCIAS } from '../../mandala/sugerencias';

interface Props {
  pilar: MandalaPilar;
  focusCasillaId?: string | null;
  esPilarDeHoy: boolean;
  onApply: (fn: (m: Mandala) => Mandala) => void;
  onTrabajarHoy: (on: boolean) => void;
  onClose: () => void;
}

const ANILLOS: { id: Anillo; label: string; cls: string }[] = [
  { id: 'hoy', label: 'Hoy', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  { id: 'semana', label: 'Semana', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  { id: 'mes', label: 'Mes', cls: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/40' },
];

export const ESTADO_STYLE: Record<EstadoCasilla, string> = {
  sin_empezar: 'bg-zinc-800 text-zinc-400 border-zinc-700',
  en_curso: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  hecha: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  a_definir: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
};

export const PilarModal: React.FC<Props> = ({ pilar, focusCasillaId, esPilarDeHoy, onApply, onTrabajarHoy, onClose }) => {
  const [abiertas, setAbiertas] = useState<Set<string>>(() => new Set(focusCasillaId ? [focusCasillaId] : []));
  const [soloPendientes, setSoloPendientes] = useState(false);
  const focusRef = useRef<HTMLDivElement | null>(null);
  const av = avancePilar(pilar);

  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: 'center' });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleAbierta = (id: string) =>
    setAbiertas((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const casillas = soloPendientes
    ? pilar.casillas.filter((c) => c.estado !== 'hecha' && (c.tareas.length === 0 || c.tareas.some((t) => !t.hecha)))
    : pilar.casillas;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
        <div
          className="bg-zinc-950 border border-zinc-800 rounded-t-3xl sm:rounded-3xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label={`Pilar ${pilar.nombre}`}
        >
          {/* Encabezado */}
          <div className="p-4 sm:p-5 border-b border-zinc-800/80" style={{ boxShadow: `inset 0 4px 0 ${pilar.color}` }}>
            <div className="flex items-start gap-3">
              <span className="mt-1.5 w-3.5 h-3.5 rounded-full shrink-0" style={{ background: pilar.color }} />
              <div className="flex-1 min-w-0">
                <input
                  value={pilar.nombre}
                  onChange={(e) => onApply((m) => setPilarNombre(m, pilar.id, e.target.value))}
                  className="w-full bg-transparent text-lg sm:text-xl font-extrabold text-zinc-100 outline-none focus:bg-zinc-900 rounded-lg px-1 -mx-1"
                  aria-label="Nombre del pilar"
                />
                <p className="text-xs text-zinc-400 mt-0.5">
                  {casillasHechas(pilar)}/8 casillas hechas · {av.hechas}/{av.total} tareas
                </p>
              </div>
              <button onClick={onClose} className="p-2 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800" aria-label="Cerrar">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-3 h-2 rounded-full bg-zinc-800 overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${av.pct}%`, background: pilar.color }} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                onClick={() => onTrabajarHoy(!esPilarDeHoy)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  esPilarDeHoy ? 'bg-orange-500/20 text-orange-300 border-orange-500/50' : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-zinc-500'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                {esPilarDeHoy ? 'Hoy trabajás en este pilar' : 'Trabajar hoy en este pilar'}
              </button>
              <label className="inline-flex items-center gap-1.5 text-xs text-zinc-400 cursor-pointer select-none">
                <input type="checkbox" checked={soloPendientes} onChange={(e) => setSoloPendientes(e.target.checked)} className="accent-orange-500" />
                Solo pendientes
              </label>
            </div>
          </div>

          {/* Casillas */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
            {casillas.length === 0 && <p className="text-sm text-zinc-500 text-center py-8">No queda nada pendiente en este pilar.</p>}
            {casillas.map((c) => (
              <CasillaCard
                key={c.id}
                pilar={pilar}
                casilla={c}
                abierta={abiertas.has(c.id)}
                onToggle={() => toggleAbierta(c.id)}
                onApply={onApply}
                cardRef={c.id === focusCasillaId ? focusRef : undefined}
              />
            ))}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

const CasillaCard: React.FC<{
  pilar: MandalaPilar;
  casilla: MandalaCasilla;
  abierta: boolean;
  onToggle: () => void;
  onApply: (fn: (m: Mandala) => Mandala) => void;
  cardRef?: React.Ref<HTMLDivElement>;
}> = ({ pilar, casilla: c, abierta, onToggle, onApply, cardRef }) => {
  const [nueva, setNueva] = useState('');
  const av = avanceCasilla(c);
  const sugeridas = sugerenciasPendientes(c, SUGERENCIAS);
  const estado = ESTADOS.find((e) => e.id === c.estado)!;
  const agregar = () => {
    if (!nueva.trim()) return;
    onApply((m) => addTarea(m, pilar.id, c.id, nueva));
    setNueva('');
  };

  return (
    <div ref={cardRef} className={`rounded-2xl border bg-zinc-900/60 ${abierta ? 'border-zinc-600' : 'border-zinc-800'}`}>
      <button onClick={onToggle} className="w-full flex items-center gap-3 p-3 text-left" aria-expanded={abierta}>
        <span
          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${c.estado === 'hecha' ? 'bg-emerald-500 border-emerald-500' : 'border-zinc-600'}`}
        >
          {c.estado === 'hecha' && <Check className="w-3.5 h-3.5 text-zinc-950" />}
          {c.estado === 'a_definir' && <span className="text-[11px] font-bold text-violet-300">?</span>}
        </span>
        <span className={`flex-1 text-sm font-semibold ${c.estado === 'hecha' ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>{c.texto || 'Sin título'}</span>
        {av.total > 0 && <span className="text-[11px] text-zinc-400 tabular-nums">{av.hechas}/{av.total}</span>}
        <span className={`hidden sm:inline text-[10px] px-2 py-0.5 rounded-full border ${ESTADO_STYLE[c.estado]}`}>{estado.label}</span>
        <ChevronDown className={`w-4 h-4 text-zinc-500 transition-transform ${abierta ? 'rotate-180' : ''}`} />
      </button>

      {abierta && (
        <div className="px-3 pb-3 space-y-3">
          <label className="block">
            <span className="text-[11px] uppercase tracking-wide text-zinc-500 font-bold">Casilla</span>
            <input
              value={c.texto}
              onChange={(e) => onApply((m) => updateCasilla(m, pilar.id, c.id, { texto: e.target.value }))}
              className="mt-1 w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
            />
          </label>
          <label className="block">
            <span className="text-[11px] uppercase tracking-wide text-zinc-500 font-bold">Listo cuando…</span>
            <input
              value={c.listoCuando}
              placeholder="Cómo sé que está cumplida"
              onChange={(e) => onApply((m) => updateCasilla(m, pilar.id, c.id, { listoCuando: e.target.value }))}
              className="mt-1 w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500 placeholder:text-zinc-600"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {ESTADOS.map((e) => (
              <button
                key={e.id}
                onClick={() => onApply((m) => updateCasilla(m, pilar.id, c.id, { estado: e.id }))}
                className={`text-xs px-2.5 py-1 rounded-full border transition ${c.estado === e.id ? ESTADO_STYLE[e.id] : 'border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}
              >
                {e.label}
              </button>
            ))}
          </div>

          <div>
            <span className="text-[11px] uppercase tracking-wide text-zinc-500 font-bold">Tareas</span>
            <ul className="mt-1 space-y-1">
              {c.tareas.map((t) => (
                <li key={t.id} className="group flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-2 py-1.5">
                  <button
                    onClick={() => onApply((m) => toggleTarea(m, pilar.id, c.id, t.id))}
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${t.hecha ? 'bg-emerald-500 border-emerald-500' : 'border-zinc-600 hover:border-zinc-400'}`}
                    aria-label={t.hecha ? 'Destildar' : 'Tildar'}
                  >
                    {t.hecha && <Check className="w-3.5 h-3.5 text-zinc-950" />}
                  </button>
                  <input
                    value={t.texto}
                    onChange={(e) => onApply((m) => updateTarea(m, pilar.id, c.id, t.id, { texto: e.target.value }))}
                    className={`flex-1 min-w-0 bg-transparent text-sm outline-none ${t.hecha ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}
                  />
                  <div className="flex gap-1 shrink-0">
                    {ANILLOS.map((a) => (
                      <button
                        key={a.id}
                        title={`Poner en ${a.label}`}
                        onClick={() => onApply((m) => updateTarea(m, pilar.id, c.id, t.id, { anillo: t.anillo === a.id ? null : a.id }))}
                        className={`text-[10px] px-1.5 py-0.5 rounded-md border ${t.anillo === a.id ? a.cls : 'border-zinc-800 text-zinc-600 hover:text-zinc-300'}`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => onApply((m) => removeTarea(m, pilar.id, c.id, t.id))}
                    className="p-1 text-zinc-600 hover:text-rose-400 sm:opacity-0 group-hover:opacity-100"
                    aria-label="Borrar tarea"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-1.5 flex gap-2">
              <input
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && agregar()}
                placeholder="Nueva tarea y Enter"
                className="flex-1 min-w-0 bg-zinc-950 border border-dashed border-zinc-700 rounded-xl px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500 placeholder:text-zinc-600"
              />
              <button onClick={agregar} className="px-3 rounded-xl bg-zinc-800 text-zinc-200 hover:bg-zinc-700" aria-label="Agregar tarea">
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {sugeridas.length > 0 && (
              <div className="mt-2">
                <span className="text-[11px] text-zinc-500">Sugeridas (tocá para sumar):</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {sugeridas.map((s) => (
                    <button
                      key={s}
                      onClick={() => onApply((m) => addTarea(m, pilar.id, c.id, s))}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border border-dashed border-zinc-700 text-zinc-400 hover:text-zinc-100 hover:border-zinc-500"
                    >
                      <Plus className="w-3 h-3" /> {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <label className="block">
            <span className="text-[11px] uppercase tracking-wide text-zinc-500 font-bold">Notas</span>
            <textarea
              value={c.notas}
              rows={2}
              onChange={(e) => onApply((m) => updateCasilla(m, pilar.id, c.id, { notas: e.target.value }))}
              className="mt-1 w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500 resize-y"
            />
          </label>
        </div>
      )}
    </div>
  );
};
