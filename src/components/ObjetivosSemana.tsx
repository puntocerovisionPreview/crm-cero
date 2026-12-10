import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ExternalLink, MessageSquare, Plus, Sparkles } from 'lucide-react';
import type { MissionFrente, Project, WeeklyMission } from '../types';
import {
  OBJETIVOS_MAX, alternarObjetivo, crearObjetivo, objetivoHecho, objetivosDeLaSemana, propuestasSinSumar, propuestasVigentes,
} from '../utils/missions';
import { subscribeEscritorio } from '../biblioteca/store';
import type { EscritorioDoc, PropuestaSemana } from '../biblioteca/model';
import { safeHttpsUrl } from '../portal/model';
import { playTaskDone } from '../utils/sound';
import { fireGrandCelebration, fireTaskCelebration } from '../utils/confetti';
import { hapticFeedback } from '../utils/haptics';

const COLORES = ['#3DD68C', '#FF8A3D', '#8B7CF6'];
const FRENTES: MissionFrente[] = ['PAF', 'Webs', 'Contenido', 'Comercial', 'Otros'];
/** Metas viejas con número (ej. 3/10 llamadas): se sigue viendo el avance */
const medida = (m: WeeklyMission) =>
  m.targetType === 'numeric' || m.targetType === 'currency' ? `${(m.currentValue || 0).toLocaleString('es-AR')} de ${(m.targetValue || 0).toLocaleString('es-AR')}${m.unit ? ` ${m.unit}` : ''}`
    : m.targetType === 'tasks' && m.subtasks?.length ? `${m.subtasks.filter((x) => x.completed).length} de ${m.subtasks.length} pasos` : '';
const input = 'w-full rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--border-strong)]';

interface Props {
  weekStart: string;
  missions: WeeklyMission[];
  projects?: Project[];
  /** Guarda un objetivo nuevo o cambiado entero (Semana y Escritorio) */
  onSave?: (m: WeeklyMission) => void;
  /** Para Hoy: crea con solo el título (el handler de App arma el objetivo) */
  onCreateTitle?: (titulo: string) => void;
  /** Para Hoy: cambia campos sueltos de un objetivo */
  onUpdate?: (id: string, updates: Partial<WeeklyMission>) => void;
  /** Abre el detalle del objetivo (horas, pasos, frente…) */
  onOpen?: (id: string) => void;
  /** Doc del Escritorio si ya lo tenés; si no, se escucha acá (un solo documento) */
  escritorio?: EscritorioDoc | null;
  /** Cliente, frente y horas al crear (plegado en "Más opciones") */
  conOpciones?: boolean;
  /** Lista vertical (widget de Hoy) en vez de tres tarjetas */
  compacto?: boolean;
  /** "Ver en Semana →" */
  onVerSemana?: () => void;
  /** Título de la sección (por defecto, "Esta semana quiero lograr") */
  titulo?: string;
  className?: string;
}

/**
 * "Esta semana quiero lograr": la misma lista en Semana, Escritorio y Hoy.
 * Fuente única: las misiones de la semana (colección weeklyGoals), sin los cobros.
 * Las propuestas de la revisión del viernes aparecen abajo como sugerencia, a un toque.
 */
export const ObjetivosSemana: React.FC<Props> = ({
  weekStart, missions, projects = [], onSave, onCreateTitle, onUpdate, onOpen, escritorio, conOpciones = false, compacto = false, onVerSemana, titulo = 'Esta semana quiero lograr', className = '',
}) => {
  const [docPropio, setDocPropio] = useState<EscritorioDoc | null>(null);
  useEffect(() => {
    if (escritorio !== undefined) return;
    try { return subscribeEscritorio(setDocPropio, () => undefined); } catch { return undefined; }
  }, [escritorio]);
  const doc = escritorio !== undefined ? escritorio : docPropio;

  const objetivos = useMemo(() => objetivosDeLaSemana(missions, weekStart), [missions, weekStart]);
  const sugeridas = useMemo(() => propuestasSinSumar(propuestasVigentes<PropuestaSemana>(doc, weekStart), objetivos), [doc, weekStart, objetivos]);
  const hechos = objetivos.filter(objetivoHecho).length;
  const lleno = objetivos.length >= OBJETIVOS_MAX;

  const [texto, setTexto] = useState('');
  const [opciones, setOpciones] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [frente, setFrente] = useState<MissionFrente | ''>('');
  const [horas, setHoras] = useState('');

  const crear = (t: string, extra: { propuestaId?: string; link?: string; chat?: string } = {}) => {
    const limpio = t.trim();
    if (!limpio || lleno) return;
    hapticFeedback.light();
    if (onSave) {
      const p = projects.find((x) => x.id === projectId);
      const frenteFinal = frente || (p ? (p.serviceType === 'paf' || p.projectType?.startsWith('paf') ? 'PAF' : 'Webs') : undefined);
      onSave(crearObjetivo(limpio, weekStart, {
        projectId: projectId || undefined,
        frente: frenteFinal || undefined,
        presupuestoHoras: Number(horas) || undefined,
        propuestaId: extra.propuestaId,
        link: extra.link ? safeHttpsUrl(extra.link) || undefined : undefined,
        chat: extra.chat,
      }, objetivos.length));
    } else {
      onCreateTitle?.(limpio);
    }
  };

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    crear(texto);
    setTexto(''); setProjectId(''); setFrente(''); setHoras(''); setOpciones(false);
  };

  const alternar = (m: WeeklyMission) => {
    const cambio = alternarObjetivo(m);
    if (cambio.completed) {
      playTaskDone();
      if (hechos + 1 >= objetivos.length) fireGrandCelebration(); else fireTaskCelebration(0.5, 0.4);
    } else hapticFeedback.selection();
    if (onSave) onSave({ ...m, ...cambio });
    else onUpdate?.(m.id, cambio);
  };

  return (
    <section aria-label={titulo} className={`space-y-3 ${className}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className={`font-display font-semibold text-[var(--text-primary)] ${compacto ? 'text-base' : 'text-[22px]'}`}>{titulo}</h2>
        <span className="order-last basis-full text-[13px] text-[var(--text-secondary)] sm:order-none sm:basis-auto sm:flex-1">
          {objetivos.length === 0 ? `hasta ${OBJETIVOS_MAX} cosas que muevan la empresa` : `${hechos} de ${objetivos.length} ${objetivos.length === 1 ? 'hecho' : 'hechos'}`}
        </span>
        {onVerSemana && <button type="button" onClick={onVerSemana} className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Ver en Semana →</button>}
      </div>

      {objetivos.length > 0 && (
        <ol className={compacto ? 'space-y-2' : 'grid gap-3 md:grid-cols-3'}>
          {objetivos.map((m, i) => {
            const hecho = objetivoHecho(m);
            const color = COLORES[i % COLORES.length];
            const cliente = projects.find((p) => p.id === m.projectId)?.clientName;
            const link = m.link ? safeHttpsUrl(m.link) : null;
            return (
              <li key={m.id} className={`cd-card flex gap-3 ${compacto ? 'items-center p-3' : 'min-h-[132px] flex-col p-4 sm:p-5'}`} style={compacto ? undefined : { borderRadius: 22 }}>
                <div className="flex items-start gap-3">
                  <button type="button" onClick={() => alternar(m)} aria-label={hecho ? `Marcar "${m.title}" como pendiente` : `Marcar "${m.title}" como hecho`}
                    className={`flex shrink-0 items-center justify-center rounded-full border-2 font-display font-semibold ${compacto ? 'h-9 w-9 text-base' : 'h-11 w-11 text-lg'}`}
                    style={hecho ? { borderColor: '#3DD68C', background: '#3DD68C', color: '#0B0C0F' } : { borderColor: color, color }}>
                    {hecho ? <Check className="h-5 w-5" strokeWidth={3} /> : i + 1}
                  </button>
                  {compacto && (
                    <span className="min-w-0 flex-1">
                      <span className={`block break-words text-sm font-medium leading-snug ${hecho ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-primary)]'}`}>{m.title}</span>
                      {(cliente || medida(m)) && <span className="block text-xs text-[var(--text-tertiary)]">{[cliente, medida(m)].filter(Boolean).join(' · ')}</span>}
                    </span>
                  )}
                </div>
                {!compacto && (
                  <div className="min-w-0 flex-1">
                    <p className={`break-words text-[17px] font-medium leading-snug ${hecho ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-primary)]'}`}>{m.title}</p>
                    {(cliente || medida(m)) && <p className="mt-1 text-xs text-[var(--text-tertiary)]">{[cliente, medida(m)].filter(Boolean).join(' · ')}</p>}
                  </div>
                )}
                {(link || m.chat || onOpen) && (
                  <div className={`flex flex-wrap items-center gap-2 ${compacto ? 'shrink-0' : ''}`}>
                    {link && <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1 rounded-xl px-3 text-xs font-semibold" style={{ background: color, color: '#0B0C0F' }}>Abrir <ExternalLink className="h-3 w-3" /></a>}
                    {m.chat && !compacto && <span className="inline-flex h-9 max-w-full items-center gap-1 rounded-xl bg-[var(--bg-surface-muted)] px-2.5 text-xs text-[var(--text-secondary)]"><MessageSquare className="h-3 w-3 shrink-0" /><span className="truncate">{m.chat}</span></span>}
                    {onOpen && <button type="button" onClick={() => onOpen(m.id)} className="inline-flex h-9 items-center rounded-xl px-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]">{compacto ? 'Detalle' : 'Más detalle'}</button>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {lleno ? (
        <p className="text-xs text-[var(--text-tertiary)]">Ya tenés {OBJETIVOS_MAX}. Para sumar otro, terminá o pasá uno a la semana que viene.</p>
      ) : (onSave || onCreateTitle) && (
        <form onSubmit={enviar} className="space-y-2">
          <div className="flex items-center gap-2">
            <input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="¿Qué querés lograr?" placeholder="¿Qué querés lograr?" className={input} maxLength={300} />
            <button type="submit" disabled={!texto.trim()} aria-label="Sumar objetivo" className="btn-solid-primary flex h-10 shrink-0 items-center gap-1 px-3 text-sm disabled:opacity-40"><Plus className="h-4 w-4" /><span className="hidden sm:inline">Sumar</span></button>
          </div>
          {conOpciones && onSave && (
            <>
              <button type="button" onClick={() => setOpciones((v) => !v)} aria-expanded={opciones} className="inline-flex items-center gap-1 text-xs text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">
                Más opciones <ChevronDown className={`h-3 w-3 transition-transform ${opciones ? 'rotate-180' : ''}`} />
              </button>
              {opciones && (
                <div className="grid gap-2 sm:grid-cols-3">
                  <select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Cliente" className={input}>
                    <option value="">Sin cliente</option>
                    {projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.clientName}</option>)}
                  </select>
                  <select value={frente} onChange={(e) => setFrente(e.target.value as MissionFrente | '')} aria-label="Área" className={input}>
                    <option value="">Área (opcional)</option>
                    {FRENTES.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                  <input type="number" min="0" step="0.5" value={horas} onChange={(e) => setHoras(e.target.value)} aria-label="Horas estimadas" placeholder="Horas (opcional)" className={input} />
                </div>
              )}
            </>
          )}
        </form>
      )}

      {sugeridas.length > 0 && (
        <div className="space-y-1.5 rounded-2xl border border-dashed border-[var(--border-strong)] p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
            <Sparkles className="h-3 w-3" />Propuestas {doc?.semanaDe ? `de la ${doc.semanaDe.toLowerCase().startsWith('revisión') ? doc.semanaDe.toLowerCase() : doc.semanaDe}` : 'de la revisión del viernes'}
          </p>
          {sugeridas.map((p) => (
            <div key={p.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 break-words text-sm text-[var(--text-primary)]">{p.texto}</span>
              <button type="button" disabled={lleno} onClick={() => crear(p.texto, { propuestaId: p.id, link: p.link, chat: p.chat })}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[var(--bg-surface-muted)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:ring-1 hover:ring-[var(--border-strong)] disabled:opacity-40"
                title={lleno ? `Ya tenés ${OBJETIVOS_MAX}` : 'Sumarla a esta semana'}>
                <Plus className="h-3 w-3" />Sumar
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
