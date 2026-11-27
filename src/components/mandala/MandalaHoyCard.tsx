import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, LayoutGrid } from 'lucide-react';
import { Mandala } from '../../mandala/types';
import { pendientesDelPilar, pilarDeHoyId, setPilarDeHoy, toggleTarea } from '../../mandala/core';
import { saveMandala, subscribeMandala } from '../../mandala/store';
import { todayLocal } from '../../utils/dates';
import { QueHagoAhora } from './QueHagoAhora';

const MAX_TAREAS = 5;

/**
 * El Mandala dentro de Hoy: el pilar elegido para hoy con sus tareas pendientes para tildar,
 * o los 8 pilares para elegir uno. Lee settings/mandala (1 documento).
 */
export const MandalaHoyCard: React.FC<{ onNavigate?: (path: string) => void }> = ({ onNavigate }) => {
  const [mandala, setMandala] = useState<Mandala | null>(null);
  const latest = useRef<Mandala | null>(null);
  const hoy = todayLocal();

  useEffect(() => {
    const unsub = subscribeMandala((m) => {
      latest.current = m;
      setMandala(m);
    });
    return () => unsub();
  }, []);

  const apply = useCallback((fn: (m: Mandala) => Mandala) => {
    if (!latest.current) return;
    const next = fn(latest.current);
    latest.current = next;
    setMandala(next);
    saveMandala(next).catch((err) => console.warn('MandalaHoyCard save error:', err));
  }, []);

  if (!mandala) return null;

  const hoyId = pilarDeHoyId(mandala, hoy);
  const pilar = mandala.pilares.find((p) => p.id === hoyId) || null;
  const abrir = () => onNavigate?.('/objetivos');

  return (
    <section className="card-swiss p-3.5 sm:p-4 space-y-3" aria-label="Pilar de hoy">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-secondary)] flex items-center gap-1.5">
          <LayoutGrid className="w-3.5 h-3.5" /> {pilar ? 'Hoy trabajo en' : '¿En qué pilar trabajás hoy?'}
        </p>
        <button type="button" onClick={abrir} className="text-xs font-semibold text-[var(--text-secondary)] inline-flex items-center gap-0.5 hover:text-[var(--text-primary)]">
          Objetivos <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {pilar ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
              <span className="w-3 h-3 rounded-full" style={{ background: pilar.color }} />
              {pilar.nombre}
            </span>
            <button type="button" onClick={() => apply((m) => setPilarDeHoy(m, null, hoy))} className="text-[11px] text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">
              Cambiar
            </button>
          </div>
          {(() => {
            const pendientes = pendientesDelPilar(pilar);
            if (pendientes.length === 0) {
              return (
                <button type="button" onClick={abrir} className="text-sm text-[var(--text-secondary)] underline underline-offset-4">
                  No hay tareas pendientes: sumá algunas en Objetivos
                </button>
              );
            }
            return (
              <ul className="space-y-1.5">
                {pendientes.slice(0, MAX_TAREAS).map(({ casilla, tarea }) => (
                  <li key={tarea.id} className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => apply((m) => toggleTarea(m, pilar.id, casilla.id, tarea.id))}
                      className="mt-0.5 w-5 h-5 rounded-md border border-[var(--border-subtle)] flex items-center justify-center shrink-0 hover:border-emerald-500"
                      aria-label={`Tildar ${tarea.texto}`}
                    >
                      {tarea.hecha && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                    </button>
                    <span className="min-w-0">
                      <span className="block text-[14px] text-[var(--text-primary)]">{tarea.texto}</span>
                      <span className="block text-[11px] text-[var(--text-tertiary)]">{casilla.texto}</span>
                    </span>
                  </li>
                ))}
                {pendientes.length > MAX_TAREAS && (
                  <li>
                    <button type="button" onClick={abrir} className="text-xs text-[var(--text-secondary)]">
                      y {pendientes.length - MAX_TAREAS} más en Objetivos
                    </button>
                  </li>
                )}
              </ul>
            );
          })()}
        </>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {mandala.pilares.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => apply((m) => setPilarDeHoy(m, p.id, hoy))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--text-secondary)]"
            >
              <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
              {p.nombre}
            </button>
          ))}
        </div>
      )}

      <QueHagoAhora mandala={mandala} hoy={hoy} onApply={apply} onOpen={() => abrir()} />
    </section>
  );
};
