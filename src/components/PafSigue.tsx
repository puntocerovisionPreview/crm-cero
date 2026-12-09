import React from 'react';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import type { LoQueSigue } from '../portal/sigue';
import { WEB_HITOS, WEB_HITO_INFO } from '../portal/model';

/** "Lo que sigue": una sola cosa, con su botón (debajo del paso, en PAF y web) */
export const PafSigue: React.FC<{ sigue: LoQueSigue; onAccion: () => void }> = ({ sigue, onAccion }) => (
  <section aria-label="Lo que sigue" className="flex flex-wrap items-center gap-3 rounded-2xl border border-orange-500/30 bg-gradient-to-r from-orange-500/[0.12] to-transparent px-4 py-3">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-500 text-zinc-950" aria-hidden>
      {sigue.accion ? <Sparkles className="h-4 w-4" /> : <Check className="h-4 w-4" strokeWidth={3} />}
    </span>
    <div className="min-w-[12rem] flex-1">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-orange-400">Lo que sigue</p>
      <p className="text-[15px] font-semibold text-[var(--text-primary)]">{sigue.texto}</p>
      {sigue.detalle && <p className="text-xs text-[var(--text-secondary)]">{sigue.detalle}</p>}
    </div>
    {sigue.accion && sigue.boton && (
      <button type="button" onClick={onAccion} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-orange-500 px-4 text-sm font-bold text-zinc-950 hover:bg-orange-400">
        {sigue.boton}<ArrowRight className="h-4 w-4" />
      </button>
    )}
  </section>
);

/** El camino de una web: 5 etapas, en qué está y el botón para pasar a la siguiente */
export const WebEtapas: React.FC<{ hito: number; rondas: number; rondasIncluidas: number; onHito: (h: number) => void }> = ({ hito, rondas, rondasIncluidas, onHito }) => {
  const i = Math.min(Math.max(hito, 1), WEB_HITOS.length) - 1;
  const ultima = i === WEB_HITOS.length - 1;
  return (
    <section aria-label="Dónde está la web" className="relative overflow-hidden rounded-[22px] p-5 text-white sm:p-6" style={{ background: 'linear-gradient(135deg, #0EA5E9, #075985)' }}>
      <p className="text-xs opacity-90">Ahora · etapa {i + 1} de {WEB_HITOS.length}</p>
      <h2 className="mt-1 font-display text-[34px] font-bold leading-tight">{WEB_HITOS[i]}</h2>
      <p className="mt-1 max-w-xl text-sm opacity-95">{WEB_HITO_INFO[i].trabajo} <span className="opacity-80">Se cierra cuando: {WEB_HITO_INFO[i].seCompleta.charAt(0).toLowerCase()}{WEB_HITO_INFO[i].seCompleta.slice(1)}</span></p>
      <ol className="mt-4 grid grid-cols-5 gap-2">
        {WEB_HITOS.map((h, n) => (
          <li key={h}>
            <button type="button" onClick={() => onHito(n + 1)} aria-current={n === i ? 'step' : undefined} className="flex w-full flex-col gap-1.5 text-left">
              <span className={`h-1.5 rounded-full ${n <= i ? 'bg-white' : 'bg-white/30'}`} />
              <span className={`text-xs ${n === i ? 'font-bold' : 'opacity-85'}`}>{h}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!ultima && <button type="button" onClick={() => onHito(i + 2)} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-zinc-950 px-4 text-sm font-bold text-white">Pasar a {WEB_HITOS[i + 1]}<ArrowRight className="h-4 w-4" /></button>}
        <span className={`text-xs ${rondas > rondasIncluidas ? 'font-bold text-amber-200' : 'opacity-90'}`}>Rondas de cambios: {rondas} de {rondasIncluidas}{rondas > rondasIncluidas ? ' · fuera de lo acordado' : ''}</span>
      </div>
    </section>
  );
};
