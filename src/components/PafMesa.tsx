import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Loader2, MessageCircle, Package, Pin, Send, ListChecks, Megaphone } from 'lucide-react';
import type { AgendaMeeting, Project } from '../types';
import { newItemId } from '../panels/model';
import { republishIfPublished } from '../portal/store';
import { aplicarMesa, nombreContacto, whatsappMesa, type ModoMesa } from '../portal/mesa';
import { sumarDias, PLAZO_TAREA } from '../portal/fechas';
import { leerNovedad } from '../portal/novedad';
import { formatWhatsAppUrl } from '../utils/contact';
import { hapticFeedback } from '../utils/haptics';

export type MasAccion = { id: string; label: string; icon: React.ElementType; onClick: () => void; on?: boolean };
/** Lo que llega desde el tablero: "Entregar" una tarjeta de "Nos toca" */
export type PresetMesa = { modo: ModoMesa; titulo?: string; entregaId?: string; n: number };

const MODOS: { id: ModoMesa; label: string; icon: React.ElementType; color: string; boton: string; placeholder: string }[] = [
  { id: 'entregar', label: 'Entregarle', icon: Package, color: '#3DD68C', boton: 'Entregar', placeholder: 'Qué le entregás y el link. Ej: Kit de cliente ideal https://drive.google.com/…' },
  { id: 'pedir', label: 'Pedirle algo', icon: ListChecks, color: '#5AA9FF', boton: 'Pedírselo', placeholder: 'Qué necesitás. Ej: 3 fotos de la obra Belgrano' },
  { id: 'contar', label: 'Contarle', icon: Megaphone, color: '#F2D48A', boton: 'Publicar', placeholder: 'Escribilo como se lo dirías: “Esta semana miramos a tus competidores”.' },
];

/**
 * La mesa de trabajo (dic 2026): entregarle, pedirle o contarle algo en un gesto,
 * con el WhatsApp listo al lado. Lo demás (reunión, Biblioteca, avisos…) queda en "Más".
 */
export const PafMesa: React.FC<{
  project: Project;
  meetings: AgendaMeeting[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  mas: MasAccion[];
  /** Atajos que van primero, al lado de los tres modos (ej. "Pegar charla") */
  extras?: MasAccion[];
  preset?: PresetMesa | null;
}> = ({ project, meetings, onUpdateProject, mas, extras = [], preset }) => {
  const hoy = new Date().toLocaleDateString('en-CA');
  const [modo, setModo] = useState<ModoMesa>('entregar');
  const [raw, setRaw] = useState('');
  const [aprobar, setAprobar] = useState(true);
  const [fecha, setFecha] = useState(sumarDias(hoy, PLAZO_TAREA));
  const [fijar, setFijar] = useState(false);
  const [entregaId, setEntregaId] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviado, setEnviado] = useState<string>('');
  const [verMas, setVerMas] = useState(false);
  const caja = useRef<HTMLTextAreaElement>(null);

  // Desde el tablero: "Entregar" una tarjeta de "Nos toca"
  useEffect(() => {
    if (!preset) return;
    setModo(preset.modo); setEntregaId(preset.entregaId); setRaw(preset.titulo ? `${preset.titulo} ` : ''); setMsg(null); setEnviado('');
    setTimeout(() => { caja.current?.focus(); caja.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 40);
  }, [preset]);

  const publicado = !!(project.pafClienteId && project.pafPortal?.publishedAt);
  const portal = `${window.location.origin}/portal`;
  const nombre = nombreContacto(project);
  const actual = MODOS.find((m) => m.id === modo)!;
  const tituloPreparada = entregaId ? (project.pafEntregas || []).find((d) => d.id === entregaId)?.titulo : undefined;
  const borrador = useMemo(() => {
    const texto = tituloPreparada && !leerNovedad(raw).texto ? `${tituloPreparada} ${raw}` : raw;
    return whatsappMesa(modo, texto, { nombre, portal, aprobar, fecha, hoy });
  }, [modo, raw, nombre, portal, aprobar, fecha, hoy, tituloPreparada]);
  const whatsapp = enviado || borrador;
  const waUrl = project.clientPhone && whatsapp ? formatWhatsAppUrl(project.clientPhone, whatsapp) : '';

  const elegir = (m: ModoMesa) => { hapticFeedback.light(); setModo(m); setMsg(null); setEnviado(''); if (m !== 'entregar') setEntregaId(undefined); };

  const hacer = async () => {
    if (busy) return;
    const r = aplicarMesa(project, modo, raw, { aprobar, fecha, fijar, entregaId, hoy, newId: newItemId, portal });
    if ('error' in r) { setMsg({ ok: false, texto: r.error }); return; }
    setBusy(true);
    onUpdateProject(project.id, r.updates);
    try {
      await republishIfPublished({ ...project, ...r.updates }, meetings);
      hapticFeedback.success();
      setMsg({ ok: true, texto: publicado ? `Listo: ${project.clientName} ya lo ve en su portal. Mandale el WhatsApp.` : 'Guardado. Lo va a ver cuando publiques el portal.' });
    } catch (e) {
      setMsg({ ok: false, texto: (e as Error).message });
    } finally {
      setEnviado(r.whatsapp); setRaw(''); setEntregaId(undefined); setFijar(false); setBusy(false);
    }
  };

  const copiar = () => { navigator.clipboard?.writeText(whatsapp).catch(() => undefined); hapticFeedback.light(); };
  const entregaPreparada = entregaId ? (project.pafEntregas || []).find((d) => d.id === entregaId) : undefined;

  return (
    <section aria-label="Mesa de trabajo" className="cd-card space-y-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="tablist" aria-label="Qué querés hacer" className="flex flex-wrap gap-1 rounded-2xl bg-[var(--bg-app)] p-1">
          {MODOS.map((m) => {
            const on = modo === m.id;
            const I = m.icon;
            return (
              <button key={m.id} type="button" role="tab" aria-selected={on} onClick={() => elegir(m.id)}
                className={`inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition ${on ? 'text-zinc-900' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                style={on ? { background: m.color } : undefined}>
                <I className="h-4 w-4" style={on ? undefined : { color: m.color }} aria-hidden />{m.label}
              </button>
            );
          })}
        </div>
        {extras.map((x) => {
          const I = x.icon;
          return (
            <button key={x.id} type="button" onClick={x.onClick} aria-pressed={!!x.on}
              className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition ${x.on ? 'border-transparent bg-[var(--text-primary)] text-[var(--bg-app)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
              <I className="h-4 w-4" aria-hidden />{x.label}
            </button>
          );
        })}
        <div className="relative">
          <button type="button" onClick={() => setVerMas((v) => !v)} aria-expanded={verMas} className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-sm text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">
            Más<ChevronDown className={`h-4 w-4 transition-transform ${verMas ? 'rotate-180' : ''}`} />
          </button>
          {verMas && (
            <>
              <span className="fixed inset-0 z-30" onClick={() => setVerMas(false)} aria-hidden />
              <div className="absolute left-0 top-full z-40 mt-1 w-56 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-2xl">
                {mas.map((x) => {
                  const I = x.icon;
                  return (
                    <button key={x.id} type="button" onClick={() => { setVerMas(false); x.onClick(); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]">
                      <I className="h-4 w-4 text-[var(--text-tertiary)]" />{x.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-2.5">
          {entregaPreparada && <p className="text-xs text-[var(--text-secondary)]">Entregás <span className="font-semibold text-[var(--text-primary)]">{entregaPreparada.titulo}</span>: pegá el link y queda en su portal.</p>}
          <textarea ref={caja} value={raw} rows={3} maxLength={1200}
            onChange={(e) => { setRaw(e.target.value); setMsg(null); setEnviado(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); hacer(); } }}
            placeholder={actual.placeholder} aria-label={actual.label}
            className={`w-full resize-y rounded-xl border bg-[var(--bg-surface-muted)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none ${modo === 'entregar' ? 'border-dashed border-emerald-500/50 focus:border-emerald-400' : 'border-[var(--border-subtle)] focus:border-[var(--border-strong)]'}`} />
          <div className="flex flex-wrap items-center gap-2">
            {modo === 'entregar' && (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input type="checkbox" checked={aprobar} onChange={(e) => setAprobar(e.target.checked)} className="h-4 w-4 accent-emerald-500" />
                Que lo apruebe hasta el
              </label>
            )}
            {(modo === 'pedir' || (modo === 'entregar' && aprobar)) && (
              <input type="date" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value || sumarDias(hoy, PLAZO_TAREA))} aria-label="Hasta cuándo"
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs text-[var(--text-primary)]" />
            )}
            {modo === 'contar' && (
              <button type="button" aria-pressed={fijar} onClick={() => setFijar((v) => !v)}
                className={`inline-flex h-9 items-center gap-1 rounded-full border px-3 text-xs font-semibold ${fijar ? 'border-amber-400/60 text-amber-500' : 'border-[var(--border-subtle)] text-[var(--text-tertiary)]'}`}>
                <Pin className="h-3.5 w-3.5" />Fijar arriba
              </button>
            )}
            <span className="flex-1" />
            <button type="button" onClick={hacer} disabled={busy || (!raw.trim() && !entregaPreparada)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--text-primary)] px-4 text-sm font-bold text-[var(--bg-surface)] disabled:opacity-40">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{actual.boton}
            </button>
          </div>
          {msg && <p role="status" className={`flex items-center gap-1.5 text-xs ${msg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>{msg.ok && <Check className="h-3.5 w-3.5" />}{msg.texto}</p>}
        </div>

        <aside aria-label="WhatsApp listo para mandar" className="flex flex-col gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-emerald-500"><MessageCircle className="h-3.5 w-3.5" />WhatsApp listo para mandar</p>
          {whatsapp
            ? <p className="whitespace-pre-line text-[13px] leading-relaxed text-[var(--text-primary)]">{whatsapp}</p>
            : <p className="text-xs text-[var(--text-tertiary)]">Escribí a la izquierda y acá aparece el mensaje para {nombre || 'el estudio'}.</p>}
          {whatsapp && (
            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              {waUrl
                ? <a href={waUrl} target="_blank" rel="noreferrer" onClick={copiar} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 text-sm font-bold text-[#052E16]"><MessageCircle className="h-4 w-4" />Abrir WhatsApp</a>
                : <span className="text-[11px] text-[var(--text-tertiary)]">Sin teléfono cargado.</span>}
              <button type="button" onClick={copiar} aria-label="Copiar el mensaje" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 text-emerald-500"><Copy className="h-4 w-4" /></button>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
};
