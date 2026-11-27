import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarCheck, Check, Grid3x3, LayoutGrid, Sun, Target } from 'lucide-react';
import { Anillo, Mandala, MandalaPilar } from '../mandala/types';
import {
  LIMITE_ANILLO,
  POSICIONES,
  avanceCasilla,
  avancePilar,
  casillasHechas,
  cerrarMes,
  cloneSeed,
  mesSiguiente,
  nombreMes,
  diana,
  excesoAnillo,
  pilarDeHoyId,
  setObjetivo,
  setPilarDeHoy,
  toggleTarea,
} from '../mandala/core';
import { saveMandala, saveMandalaHistorial, subscribeMandala } from '../mandala/store';
import { QueHagoAhora } from '../components/mandala/QueHagoAhora';
import { PilarModal } from '../components/mandala/PilarModal';
import { todayLocal } from '../utils/dates';

interface Props {
  showToast?: (msg: string) => void;
}

const SAVE_DELAY = 800;
const REINTENTOS = [2000, 5000, 10000];

export const MandalaView: React.FC<Props> = ({ showToast }) => {
  const [mandala, setMandala] = useState<Mandala>(() => cloneSeed());
  const [cargado, setCargado] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const listo = useRef(false); // hasta leer Firestore no se edita: así nunca se pisa lo guardado con el Mandala inicial
  const [modal, setModal] = useState<{ pilarId: string; casillaId?: string | null } | null>(null);
  const [vista, setVista] = useState<'grilla' | 'pilares'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'pilares' : 'grilla'
  );
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(mandala);
  const hoy = todayLocal();

  useEffect(() => {
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribeMandala(
      (m) => {
        listo.current = true;
        setCargado(true);
        setErrorCarga(null);
        if (!dirty.current) {
          latest.current = m;
          setMandala(m);
        }
      },
      (err) => {
        const code = (err as { code?: string }).code || err.message || 'desconocido';
        setErrorCarga(code);
        // Reintenta solo 3 veces (2, 5 y 10 segundos); después queda el botón "Reintentar"
        if (intento < REINTENTOS.length) {
          retryTimer = setTimeout(() => setIntento((n) => n + 1), REINTENTOS[intento]);
        } else {
          showToast?.(`No se pudo leer el Mandala (${code})`);
        }
      }
    );
    return () => {
      unsub();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [intento]); // eslint-disable-line react-hooks/exhaustive-deps

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!dirty.current) return;
    try {
      await saveMandala(latest.current);
      dirty.current = false;
    } catch (err) {
      console.warn('saveMandala error:', err);
      showToast?.('No se pudo guardar el Mandala');
    }
  }, [showToast]);

  // Guarda lo pendiente al salir de la pantalla
  useEffect(() => () => { void flush(); }, [flush]);

  const apply = useCallback(
    (fn: (m: Mandala) => Mandala) => {
      if (!listo.current) return;
      const next = fn(latest.current);
      latest.current = next;
      dirty.current = true;
      setMandala(next);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY);
    },
    [flush]
  );

  const hoyId = pilarDeHoyId(mandala, hoy);
  const pilarHoy = mandala.pilares.find((p) => p.id === hoyId) || null;
  const anillos = useMemo(() => diana(mandala), [mandala]);
  const pilarModal = modal ? mandala.pilares.find((p) => p.id === modal.pilarId) : null;

  return (
    <div className={`max-w-6xl mx-auto px-4 py-4 sm:py-6 space-y-6 ${cargado ? '' : 'pointer-events-none opacity-60'}`} aria-busy={!cargado}>
      {!cargado && errorCarga && (
        <div className="pointer-events-auto rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2" role="alert">
          <p className="text-sm text-rose-200">
            No se pudo leer el Mandala, así que no se puede editar todavía.{' '}
            <span className="text-rose-300/80 text-xs">Código: {errorCarga}{intento < REINTENTOS.length ? ' · reintentando…' : ''}</span>
          </p>
          <button type="button" onClick={() => setIntento((n) => Math.max(n + 1, REINTENTOS.length))} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500 text-white">
            Reintentar
          </button>
        </div>
      )}

      {/* Objetivo y pilar de hoy */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide font-bold text-zinc-500">
          <Target className="w-3.5 h-3.5" /> Objetivo · {nombreMes(mandala.mes)}
          {!cargado && !errorCarga && <span className="normal-case font-normal text-zinc-600">· cargando…</span>}
        </div>
        <input
          value={mandala.objetivo}
          onChange={(e) => apply((m) => setObjetivo(m, e.target.value))}
          className="mt-1 w-full bg-transparent text-xl sm:text-2xl font-extrabold text-zinc-100 outline-none focus:bg-zinc-950 rounded-lg px-1 -mx-1"
          aria-label="Objetivo del mes"
        />
        <div className="mt-4 flex items-center gap-2 text-sm text-zinc-300">
          <Sun className="w-4 h-4 text-orange-400" />
          <span className="font-semibold">Hoy trabajo en:</span>
          {pilarHoy ? (
            <button onClick={() => setModal({ pilarId: pilarHoy.id })} className="font-bold underline decoration-2 underline-offset-4" style={{ textDecorationColor: pilarHoy.color }}>
              {pilarHoy.nombre}
            </button>
          ) : (
            <span className="text-zinc-500">elegí un pilar</span>
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {mandala.pilares.map((p) => {
            const activo = p.id === hoyId;
            return (
              <button
                key={p.id}
                onClick={() => {
                  apply((m) => setPilarDeHoy(m, p.id, hoy));
                  setModal({ pilarId: p.id });
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                  activo ? 'text-zinc-950 border-transparent' : 'border-zinc-700 text-zinc-300 hover:border-zinc-500'
                }`}
                style={activo ? { background: p.color } : undefined}
              >
                {!activo && <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />}
                {p.nombre}
              </button>
            );
          })}
        </div>
        <div className="mt-4">
          <QueHagoAhora mandala={mandala} hoy={hoy} onApply={apply} onOpen={(pilarId, casillaId) => setModal({ pilarId, casillaId })} />
        </div>
      </section>

      {/* Mandala */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-extrabold text-zinc-100">Mandala</h2>
          <div className="flex rounded-xl border border-zinc-800 p-0.5 text-xs">
            <button onClick={() => setVista('grilla')} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${vista === 'grilla' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500'}`}>
              <Grid3x3 className="w-3.5 h-3.5" /> Grilla 9x9
            </button>
            <button onClick={() => setVista('pilares')} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${vista === 'pilares' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500'}`}>
              <LayoutGrid className="w-3.5 h-3.5" /> Pilares
            </button>
          </div>
        </div>
        {vista === 'grilla' ? (
          <Grilla mandala={mandala} hoyId={hoyId} onOpen={(pilarId, casillaId) => setModal({ pilarId, casillaId })} />
        ) : (
          <Pilares mandala={mandala} hoyId={hoyId} onOpen={(pilarId) => setModal({ pilarId })} />
        )}
        <p className="mt-2 text-xs text-zinc-500">Tocá un pilar o una casilla para ver y tildar sus tareas.</p>
      </section>

      {/* Diana */}
      <section>
        <h2 className="text-base font-extrabold text-zinc-100 mb-2">Diana de prioridad</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {(['hoy', 'semana', 'mes'] as Anillo[]).map((a) => (
            <AnilloCard key={a} anillo={a} items={anillos[a]} exceso={excesoAnillo(mandala, a)} onToggle={(p, c, t) => apply((m) => toggleTarea(m, p, c, t))} onOpen={(p, c) => setModal({ pilarId: p, casillaId: c })} />
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-500">Se arma sola: en cada tarea del pop-up elegís Hoy, Semana o Mes.</p>
      </section>

      {/* Cierre de mes */}
      <section className="rounded-2xl border border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold text-zinc-100">Cerrar {nombreMes(mandala.mes)}</h2>
          <p className="text-xs text-zinc-500">Guarda este mes como historial y arma {nombreMes(mesSiguiente(mandala.mes))} con lo pendiente.</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            const sig = nombreMes(mesSiguiente(latest.current.mes));
            if (!window.confirm(`¿Cerrar ${nombreMes(latest.current.mes)}? Se guarda como historial y pasás a ${sig} con las tareas pendientes (sin Hoy/Semana/Mes).`)) return;
            try {
              await saveMandalaHistorial(latest.current);
              apply((m) => cerrarMes(m));
              showToast?.(`Listo: arrancó ${sig}`);
            } catch (err) {
              console.warn('cerrar mes error:', err);
              showToast?.('No se pudo cerrar el mes');
            }
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-zinc-700 text-zinc-200 hover:border-zinc-500"
        >
          <CalendarCheck className="w-4 h-4" /> Cerrar el mes
        </button>
      </section>

      {pilarModal && (
        <PilarModal
          key={pilarModal.id}
          pilar={pilarModal}
          focusCasillaId={modal?.casillaId}
          esPilarDeHoy={pilarModal.id === hoyId}
          onApply={apply}
          onTrabajarHoy={(on) => apply((m) => setPilarDeHoy(m, on ? pilarModal.id : null, hoy))}
          onClose={() => {
            setModal(null);
            void flush();
          }}
        />
      )}
    </div>
  );
};

const Grilla: React.FC<{ mandala: Mandala; hoyId: string | null; onOpen: (pilarId: string, casillaId?: string | null) => void }> = ({ mandala, hoyId, onOpen }) => {
  const celdas: React.ReactNode[] = [];
  for (let r = 0; r < 9; r++) {
    for (let col = 0; col < 9; col++) {
      const br = Math.floor(r / 3), bc = Math.floor(col / 3), i = r % 3, j = col % 3;
      const borde = `${col % 3 === 0 && col ? 'border-l-2 border-l-zinc-500 ' : ''}${r % 3 === 0 && r ? 'border-t-2 border-t-zinc-500 ' : ''}`;
      const base = `aspect-square border-r border-b border-zinc-800 flex flex-col items-center justify-center text-center p-1 leading-tight text-[clamp(7px,1.05vw,12px)] ${borde}`;
      const key = `${r}-${col}`;
      if (br === 1 && bc === 1) {
        if (i === 1 && j === 1) {
          celdas.push(
            <div key={key} className={`${base} bg-amber-400 text-zinc-950 font-extrabold`}>{mandala.objetivo}</div>
          );
          continue;
        }
        const idx = POSICIONES.findIndex(([pr, pc]) => pr === i && pc === j);
        const p = mandala.pilares[idx];
        celdas.push(
          <button key={key} onClick={() => onOpen(p.id)} className={`${base} font-bold text-zinc-950 hover:brightness-110`} style={{ background: p.color }}>
            {p.nombre}
          </button>
        );
        continue;
      }
      const pIdx = POSICIONES.findIndex(([pr, pc]) => pr === br && pc === bc);
      const p = mandala.pilares[pIdx];
      if (i === 1 && j === 1) {
        const av = avancePilar(p);
        celdas.push(
          <button key={key} onClick={() => onOpen(p.id)} className={`${base} font-bold text-zinc-950 hover:brightness-110 relative`} style={{ background: p.color, outline: p.id === hoyId ? '3px solid #fb923c' : undefined, outlineOffset: -3 }}>
            {p.nombre}
            {av.total > 0 && <span className="mt-0.5 font-semibold opacity-70">{av.pct}%</span>}
          </button>
        );
        continue;
      }
      const cIdx = POSICIONES.findIndex(([pr, pc]) => pr === i && pc === j);
      const c = p.casillas[cIdx];
      const av = avanceCasilla(c);
      const hecha = c.estado === 'hecha';
      celdas.push(
        <button
          key={key}
          onClick={() => onOpen(p.id, c.id)}
          className={`${base} relative text-zinc-200 hover:bg-zinc-800/80 transition`}
          style={{ background: hecha ? `${p.color}55` : `${p.color}14` }}
          title={c.listoCuando ? `Listo cuando: ${c.listoCuando}` : c.texto}
        >
          <span className={hecha ? 'line-through opacity-70' : ''}>{c.texto}</span>
          {av.total > 0 && <span className="mt-0.5 text-[0.85em] text-zinc-400 tabular-nums">{av.hechas}/{av.total}</span>}
          {c.estado === 'a_definir' && <span className="absolute top-0.5 right-1 font-bold text-violet-300">?</span>}
          {hecha && <Check className="absolute top-0.5 right-0.5 w-3 h-3 text-emerald-300" />}
        </button>
      );
    }
  }
  return <div className="grid grid-cols-9 border-2 border-zinc-500 rounded-xl overflow-hidden bg-zinc-950 max-w-[880px]">{celdas}</div>;
};

const Pilares: React.FC<{ mandala: Mandala; hoyId: string | null; onOpen: (pilarId: string) => void }> = ({ mandala, hoyId, onOpen }) => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
    {mandala.pilares.map((p: MandalaPilar) => {
      const av = avancePilar(p);
      return (
        <button
          key={p.id}
          onClick={() => onOpen(p.id)}
          className={`text-left rounded-2xl border bg-zinc-900/60 p-3 hover:border-zinc-500 transition ${p.id === hoyId ? 'border-orange-400' : 'border-zinc-800'}`}
        >
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: p.color }} />
            <span className="text-sm font-bold text-zinc-100 truncate">{p.nombre}</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
            <div className="h-full" style={{ width: `${av.pct}%`, background: p.color }} />
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-400">{casillasHechas(p)}/8 casillas · {av.hechas}/{av.total} tareas</p>
        </button>
      );
    })}
  </div>
);

const ANILLO_UI: Record<Anillo, { titulo: string; cls: string }> = {
  hoy: { titulo: 'Hoy', cls: 'border-rose-500/50 bg-rose-500/10' },
  semana: { titulo: 'Esta semana', cls: 'border-amber-500/40 bg-amber-500/5' },
  mes: { titulo: 'Este mes', cls: 'border-zinc-700 bg-zinc-900/60' },
};

const AnilloCard: React.FC<{
  anillo: Anillo;
  items: ReturnType<typeof diana>[Anillo];
  exceso: number;
  onToggle: (pilarId: string, casillaId: string, tareaId: string) => void;
  onOpen: (pilarId: string, casillaId: string) => void;
}> = ({ anillo, items, exceso, onToggle, onOpen }) => {
  const ui = ANILLO_UI[anillo];
  const limite = LIMITE_ANILLO[anillo];
  const pendientes = items.filter((x) => !x.tarea.hecha).length;
  return (
    <div className={`rounded-2xl border p-3 ${ui.cls}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-zinc-100">{ui.titulo}</h3>
        <span className={`text-[11px] tabular-nums ${exceso ? 'text-rose-300 font-bold' : 'text-zinc-400'}`}>
          {pendientes}{limite ? `/${limite}` : ''} pendientes
        </span>
      </div>
      {exceso > 0 && <p className="mt-1 text-[11px] text-rose-300">Te pasaste por {exceso}: pasá alguna a otro anillo.</p>}
      <ul className="mt-2 space-y-1">
        {items.length === 0 && <li className="text-xs text-zinc-500">Nada todavía.</li>}
        {items.map(({ pilar, casilla, tarea }) => (
          <li key={tarea.id} className="flex items-start gap-2">
            <button
              onClick={() => onToggle(pilar.id, casilla.id, tarea.id)}
              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${tarea.hecha ? 'bg-emerald-500 border-emerald-500' : 'border-zinc-500'}`}
              aria-label={tarea.hecha ? 'Destildar' : 'Tildar'}
            >
              {tarea.hecha && <Check className="w-3 h-3 text-zinc-950" />}
            </button>
            <button onClick={() => onOpen(pilar.id, casilla.id)} className="text-left min-w-0">
              <span className={`block text-sm ${tarea.hecha ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}>{tarea.texto}</span>
              <span className="block text-[10px] text-zinc-500">
                <span className="inline-block w-1.5 h-1.5 rounded-full mr-1 align-middle" style={{ background: pilar.color }} />
                {pilar.nombre}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
