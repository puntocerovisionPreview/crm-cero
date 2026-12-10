import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, ClipboardCopy, MessageCircle, MoreHorizontal, Phone, Search, Undo2, Video, X } from 'lucide-react';
import { Prospect, ProspectingSettings } from '../types';
import { ProspectAction, normalizeInstagram } from '../prospecting/core';
import { BOARD_COLUMNS, BoardColumn, ClosedColumn, NextMove, columnOf, nextMove, turnTone } from '../prospecting/board';
import { findProspects } from '../prospecting/find';
import { formatWhatsAppUrl } from '../utils/contact';
import { updateProspect } from '../prospecting/store';
import { ReplyButton } from './ProspectConversation';
import { PersonalLineButton } from './ProspectingDayStart';
import { MasAdelanteButton } from './MasAdelante';
import { LABELS } from '../prospecting/labels';

/**
 * LA TARJETA DE UN PROSPECTO (igual en Hoy y en el tablero)
 * Abrir el chat no registra envíos. El operador confirma "Ya lo mandé" al volver (y al volver a la app se le pregunta).
 */

export type Send = (p: Prospect, action: ProspectAction, note?: string, label?: string) => unknown;

const TINT = '#34C759';
const TONE: Record<'mio' | 'suyo' | 'frio', { color: string; label: string }> = {
  mio: { color: TINT, label: 'Te toca' },
  suyo: { color: 'var(--text-tertiary)', label: 'Esperando' },
  frio: { color: '#FF9500', label: 'Sin respuesta' },
};

const btn = 'rounded-[12px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-40 cursor-pointer';
const ghostBase = `${btn} px-3 text-[13px] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]`;
const ghost = `${ghostBase} h-9`;
const chip = `${btn} h-9 px-3 text-[13px] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]`;

const SEND_LOG: Partial<Record<ProspectAction, string>> = {
  first_contact: 'primer mensaje enviado',
  follow_up: 'recordatorio enviado',
  conv_question_sent: 'pregunta enviada',
  conv_empathy_sent: 'empatía enviada',
  audit_sent: 'link de la auditoría enviado',
  video_sent: 'video enviado',
  i_replied: 'le contestaste',
};

export function sendLabel(action: ProspectAction): string {
  return SEND_LOG[action] || 'listo';
}

export const ProspectCard: React.FC<{
  prospect: Prospect;
  settings: ProspectingSettings;
  today: string;
  onSend: Send;
  onMove: (p: Prospect, to: BoardColumn | ClosedColumn) => void;
  onCall: (p: Prospect) => void;
  onDetail: (p: Prospect) => void;
  big?: boolean;
  draggable?: boolean;
}> = ({ prospect: p, settings, today, onSend, onMove, onCall, onDetail, big, draggable }) => {
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const locked = useRef(false);
  const move: NextMove = nextMove(p, today, settings);
  const tone = TONE[turnTone(p, move, settings)];
  const [showMsg, setShowMsg] = useState(!!big);
  const [menu, setMenu] = useState(false);
  const [laterOpen, setLaterOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [video, setVideo] = useState(p.videoUrl || '');
  const name = p.studio || p.name;
  const ig = normalizeInstagram(p.instagram);
  // Abriste el chat: "Ya lo mandé" pasa a ser el botón principal y, al volver a la app, te pregunta.
  // No se registra nada solo: siempre confirmás vos.
  const [opened, setOpened] = useState(false);
  const [askBack, setAskBack] = useState(false);
  const left = useRef(false);
  const markOpened = () => {
    if (!move.send) return;
    setOpened(true);
    setAskBack(false);
    left.current = true; // se va al chat: al volver, pregunta
  };
  useEffect(() => {
    if (!opened) return;
    const onHide = () => {
      if (document.visibilityState === 'hidden') left.current = true;
    };
    const onBlur = () => {
      left.current = true;
    };
    const onBack = () => {
      if (document.visibilityState === 'visible' && left.current) {
        left.current = false;
        setAskBack(true);
      }
    };
    document.addEventListener('visibilitychange', onHide);
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onBack);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onBack);
    };
  }, [opened]);

  const pick = async (action: ProspectAction, note?: string) => {
    if (action === 'call') return onCall(p);
    if (locked.current) return;
    locked.current = true; setBusy(true); setSaveError(null);
    try { const saved = await onSend(p, action, note); if (saved === false) setSaveError('No se guardó. Volvé a intentar.'); }
    catch { setSaveError('No se guardó. Volvé a intentar.'); }
    finally { locked.current = false; setBusy(false); }
  };
  const copyMessage = () => {
    navigator.clipboard?.writeText(move.message).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    });
  };

  const primary = move.send ? (
    p.whatsapp ? (
      <a
        href={formatWhatsAppUrl(p.whatsapp, move.message || undefined)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={markOpened}
        className={opened ? `${ghostBase} ${big ? 'h-12' : 'h-9'}` : `${btn} ${big ? 'h-12 text-[15px] px-5 w-full sm:w-auto' : 'h-9 text-[13px] px-3'} text-white`}
        style={opened ? undefined : { backgroundColor: TINT }}
      >
        <MessageCircle className={big && !opened ? 'w-5 h-5' : 'w-4 h-4'} /> {opened ? 'Abrir de nuevo' : 'Abrir WhatsApp'}
      </a>
    ) : (
      <button
        type="button"
        onClick={() => {
          copyMessage();
          if (ig) window.open(`https://instagram.com/${ig}`, '_blank', 'noopener');
          if (ig) markOpened();
        }}
        className={opened ? `${ghostBase} ${big ? 'h-12' : 'h-9'}` : `${btn} ${big ? 'h-12 text-[15px] px-5' : 'h-9 text-[13px] px-3'} text-white`}
        style={opened ? undefined : { backgroundColor: TINT }}
      >
        <ClipboardCopy className="w-4 h-4" /> {ig ? 'Copiar y abrir Instagram' : 'Copiar mensaje'}
      </button>
    )
  ) : null;
  // Sin mensaje para mandar (está esperando): igual se puede abrir su chat para ver si contestó
  const chatUrl = p.whatsapp ? formatWhatsAppUrl(p.whatsapp) : ig ? `https://ig.me/m/${ig}` : '';
  const contact = [p.whatsapp, ig ? `@${ig}` : ''].filter(Boolean).join(' · ');

  return (
    <article
      className={`card-swiss ${big ? 'p-5 sm:p-6 space-y-4' : 'p-3 space-y-2.5'} relative`}
      style={big ? { borderColor: `${TINT}55` } : undefined}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/prospect', p.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      <header className="flex items-start gap-2">
        <span className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tone.color }} title={tone.label} />
        <button type="button" onClick={() => onDetail(p)} className="flex-1 min-w-0 text-left cursor-pointer">
          <span className={`block ${big ? 'text-[22px]' : 'text-[14px]'} font-bold tracking-tight text-[var(--text-primary)] truncate`}>{name}</span>
          <span className={`block ${big ? 'text-[14px]' : 'text-[12px]'} text-[var(--text-secondary)] ${big ? '' : 'line-clamp-2'}`}>{move.why}</span>
        </button>
        <span className="relative shrink-0">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="Más opciones" className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer">
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menu && (
            <>
              <span className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-9 z-40 w-56 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-float)] p-1 text-[13px]">
                <button type="button" className="w-full text-left px-3 py-2 rounded-[8px] hover:bg-[var(--bg-surface-muted)]" onClick={() => { setMenu(false); onDetail(p); }}>
                  Ver todo (historial, notas, auditoría)
                </button>
                <p className="px-3 pt-2 pb-1 text-[11px] text-[var(--text-tertiary)]">Mover a</p>
                {BOARD_COLUMNS.filter((c) => c.id !== columnOf(p)).map((c) => (
                  <button key={c.id} type="button" className="w-full text-left px-3 py-1.5 rounded-[8px] hover:bg-[var(--bg-surface-muted)]" onClick={() => { setMenu(false); onMove(p, c.id); }}>
                    {c.label}
                  </button>
                ))}
                <button type="button" className="w-full text-left px-3 py-1.5 rounded-[8px] hover:bg-[var(--bg-surface-muted)]" onClick={() => { setMenu(false); onMove(p, 'cliente'); }}>
                  {LABELS.cliente} (crea su ficha)
                </button>
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                {!['cliente', 'descartado'].includes(p.stage) && (
                  <button type="button" className="w-full text-left px-3 py-2 rounded-[8px] hover:bg-[var(--bg-surface-muted)]" onClick={() => { setMenu(false); setLaterOpen(true); }}>
                    Empieza más adelante…
                  </button>
                )}
                <button type="button" className="w-full text-left px-3 py-2 rounded-[8px] hover:bg-[var(--bg-surface-muted)]" onClick={() => { setMenu(false); pick('lost', 'No le interesa'); }}>
                  No le interesa
                </button>
                <button type="button" className="w-full text-left px-3 py-2 rounded-[8px] hover:bg-[var(--bg-surface-muted)] text-red-400" onClick={() => { setMenu(false); pick('do_not_contact'); }}>
                  No contactar nunca más
                </button>
              </div>
            </>
          )}
        </span>
      </header>

      {laterOpen && <MasAdelanteButton prospect={p} today={today} startOpen onCerrar={() => setLaterOpen(false)} onAct={(_p, a, n) => pick(a, n)} />}
      {contact && <p className={`${big ? 'text-[13px]' : 'text-[11px]'} text-[var(--text-tertiary)] truncate tabular-nums`} title="Así lo encontrás en WhatsApp o Instagram">{contact}</p>}

      <p className={`${big ? 'text-[17px]' : 'text-[13px]'} font-semibold text-[var(--text-primary)]`}>{move.title}</p>

      {move.message && (
        big || showMsg ? (
          <div className="space-y-2">
            <p className={`${big ? 'text-[15px] p-3.5' : 'text-[13px] p-2.5'} leading-relaxed whitespace-pre-wrap text-[var(--text-primary)] rounded-[12px] bg-[var(--bg-app)] border border-[var(--border-subtle)]`}>{move.message}</p>
            {move.send === 'first_contact' && !p.secondChance && <PersonalLineButton prospect={p} small />}
          </div>
        ) : null
      )}

      {move.need === 'video' && (
        <div className="flex gap-2">
          <input
            value={video}
            onChange={(e) => setVideo(e.target.value)}
            placeholder="Pegá el link del video (Loom, YouTube, Drive)"
            aria-label="Link del video"
            className="flex-1 min-w-0 h-9 px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[13px] text-[var(--text-primary)]"
          />
          <button type="button" disabled={!video.trim()} onClick={() => updateProspect(p.id, { videoUrl: video.trim() })} className={chip}>
            <Video className="w-4 h-4" /> Guardar
          </button>
        </div>
      )}

      {askBack && move.send && (
        <div role="status" className="rounded-[12px] p-3 space-y-2 border" style={{ borderColor: `${TINT}66`, backgroundColor: `${TINT}14` }}>
          <p className="text-[14px] font-semibold text-[var(--text-primary)]">¿Le mandaste el mensaje a {name}?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => { setAskBack(false); pick(move.send!); }} className={`${btn} h-10 px-4 text-[14px] text-white`} style={{ backgroundColor: TINT }}>
              <Check className="w-4 h-4" /> Sí
            </button>
            <button type="button" onClick={() => setAskBack(false)} className={`${ghostBase} h-10`}>
              Todavía no
            </button>
          </div>
        </div>
      )}

      <div className={`flex flex-wrap items-center gap-2 ${big ? 'pt-1' : ''}`}>
        {opened && move.send && (
          <button type="button" disabled={busy} onClick={() => pick(move.send!)} className={`${btn} ${big ? 'h-12 text-[15px] px-5 w-full sm:w-auto' : 'h-9 text-[13px] px-3'} text-white`} style={{ backgroundColor: TINT }}>
            <Check className="w-4 h-4" /> {busy ? 'Guardando…' : LABELS.enviado}
          </button>
        )}
        {primary}
        {!opened && move.send && <button type="button" disabled={busy} onClick={() => pick(move.send!)} className={`${ghostBase} ${big ? 'h-12' : 'h-9'}`} title="Abrir el chat no registra el envío: tocá acá cuando lo mandaste">
          <Check className="w-4 h-4" /> {busy ? 'Guardando…' : LABELS.enviado}
        </button>}
        {!primary && chatUrl && (
          <a href={chatUrl} target="_blank" rel="noopener noreferrer" className={ghost} title={`Abrir el chat con ${name} para ver si contestó`}>
            <MessageCircle className="w-4 h-4" style={{ color: TINT }} /> Abrir chat
          </a>
        )}
        {saveError && <p role="alert" className="text-xs text-red-400">{saveError}</p>}
        {move.need === 'call_time' && (
          <button type="button" onClick={() => onCall(p)} className={`${btn} ${big ? 'h-12 text-[15px] px-5' : 'h-9 text-[13px] px-3'} text-white`} style={{ backgroundColor: '#0A84FF' }}>
            <Phone className="w-4 h-4" /> {LABELS.llamada}
          </button>
        )}
        {move.choose?.map((c) => (
          <button key={c.label} type="button" onClick={() => pick(c.action, c.note)} className={chip}>
            {c.label}
          </button>
        ))}
        {move.canReply && <ReplyButton prospect={p} onAct={(pp, a, n) => onSend(pp, a, n)} label={LABELS.respondio} />}
        {!big && move.message && (
          <button type="button" onClick={() => setShowMsg((v) => !v)} className="text-[12px] text-[var(--text-tertiary)] hover:text-[var(--text-primary)] flex items-center gap-0.5 cursor-pointer">
            {showMsg ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />} {showMsg ? 'Ocultar' : 'Ver'} mensaje
          </button>
        )}
        {big && move.message && (
          <button type="button" onClick={copyMessage} className={ghost}>
            <ClipboardCopy className="w-4 h-4" /> {copied ? 'Copiado' : 'Copiar'}
          </button>
        )}
      </div>
    </article>
  );
};

/** Tablero: 5 columnas en la compu (arrastrás para mover), una por vez en el celular. */
export const ProspectBoard: React.FC<{
  prospects: Prospect[];
  settings: ProspectingSettings;
  today: string;
  onSend: Send;
  onMove: (p: Prospect, to: BoardColumn | ClosedColumn) => void;
  onCall: (p: Prospect) => void;
  onDetail: (p: Prospect) => void;
  initialColumn?: BoardColumn | null;
}> = ({ prospects, settings, today, onSend, onMove, onCall, onDetail, initialColumn }) => {
  const [mobileCol, setMobileCol] = useState<BoardColumn>(initialColumn || 'conversando');
  const [over, setOver] = useState<BoardColumn | null>(null);
  useEffect(() => {
    if (initialColumn) setMobileCol(initialColumn);
  }, [initialColumn]);

  const [q, setQ] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  // Lo próximo de cada uno se calcula una sola vez (antes se recalculaba en cada orden y en cada contador)
  const info = useMemo(() => {
    const m = new Map<string, { mine: boolean; rank: number }>();
    prospects.forEach((p) => {
      const mv = nextMove(p, today, settings);
      m.set(p.id, { mine: turnTone(p, mv, settings) === 'mio', rank: mv.waiting ? 2 : mv.send === 'follow_up' ? 1 : 0 });
    });
    return m;
  }, [prospects, today, settings]);

  const { byCol, mine } = useMemo(() => {
    let shown = prospects;
    if (q.trim()) {
      const ids = new Set(findProspects(prospects, q, prospects.length).map((p) => p.id));
      shown = shown.filter((p) => ids.has(p.id));
    }
    // Solo los chats ya empezados donde el próximo paso es tuyo (los que nunca escribiste no cuentan)
    if (onlyMine) shown = shown.filter((p) => info.get(p.id)?.mine && columnOf(p) !== 'por_escribir');
    const m: Record<string, Prospect[]> = {};
    shown.forEach((p) => {
      const c = columnOf(p);
      (m[c] = m[c] || []).push(p);
    });
    // Dentro de cada columna: primero a quien le toca, después los que esperan hace más
    const rank = (p: Prospect) => info.get(p.id)?.rank ?? 0;
    Object.values(m).forEach((list) => list.sort((a, b) => rank(a) - rank(b) || (a.lastContactAt || '').localeCompare(b.lastContactAt || '')));
    // "Te toca" de cada columna (en Por escribir, solo los de hoy)
    const mine: Record<string, number> = {};
    BOARD_COLUMNS.forEach(({ id }) => {
      mine[id] = (m[id] || []).filter((p) => (id !== 'por_escribir' || (p.plannedFirstContact || p.createdAt) <= today) && info.get(p.id)?.mine).length;
    });
    return { byCol: m, mine };
  }, [prospects, info, q, onlyMine, today]);
  const mineIn = (c: BoardColumn) => mine[c] || 0;
  const totalMine = BOARD_COLUMNS.reduce((n, c) => n + (c.id === 'por_escribir' ? 0 : mineIn(c.id)), 0);
  const filtering = !!q.trim() || onlyMine;

  const renderColumn = (id: BoardColumn) => {
    const all = byCol[id] || [];
    // "Por escribir": solo los de hoy; los agendados para otros días quedan como número
    const later = id === 'por_escribir' ? all.filter((p) => (p.plannedFirstContact || p.createdAt) > today) : [];
    const items = id === 'por_escribir' ? all.filter((p) => (p.plannedFirstContact || p.createdAt) <= today).slice(0, 12) : all;
    const col = BOARD_COLUMNS.find((c) => c.id === id)!;
    return (
      <section
        key={id}
        className={`rounded-[16px] p-2 space-y-2 transition-colors ${over === id ? 'bg-[var(--bg-surface-muted)]' : 'bg-[var(--bg-surface)]/40'}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(id);
        }}
        onDragLeave={() => setOver((o) => (o === id ? null : o))}
        onDrop={(e) => {
          e.preventDefault();
          setOver(null);
          const pid = e.dataTransfer.getData('text/prospect');
          const p = prospects.find((x) => x.id === pid);
          if (p && columnOf(p) !== id) onMove(p, id);
        }}
        aria-label={col.label}
      >
        <header className="px-1.5 pt-1">
          <p className="text-[14px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            {col.label}
            <span className="text-[12px] tabular-nums text-[var(--text-tertiary)]">{id === 'por_escribir' ? all.length - later.length : items.length}</span>
            {mineIn(id) > 0 && (
              <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold text-white flex items-center justify-center" style={{ backgroundColor: TINT }} title="Te toca">
                {mineIn(id)}
              </span>
            )}
          </p>
          <p className="text-[11px] text-[var(--text-tertiary)]">{col.hint}</p>
        </header>
        {items.length === 0 ? (
          <p className="text-[12px] text-[var(--text-tertiary)] px-1.5 py-4 text-center">{filtering ? 'Nadie con ese filtro.' : 'Nadie acá.'}</p>
        ) : (
          items.slice(0, 60).map((p) => (
            <ProspectCard key={p.id} prospect={p} settings={settings} today={today} onSend={onSend} onMove={onMove} onCall={onCall} onDetail={onDetail} draggable />
          ))
        )}
        {items.length > 60 && <p className="text-[11px] text-[var(--text-tertiary)] px-1.5">y {items.length - 60} más (buscalos en Prospectos)</p>}
        {id === 'por_escribir' && all.length - later.length > items.length && (
          <p className="text-[11px] text-[var(--text-tertiary)] px-1.5">y {all.length - later.length - items.length} más para hoy</p>
        )}
        {later.length > 0 && <p className="text-[11px] text-[var(--text-tertiary)] px-1.5">{later.length} agendados para los próximos días</p>}
      </section>
    );
  };

  const closed = { cliente: (byCol.cliente || []).length, perdido: (byCol.perdido || []).length };

  return (
    <div className="space-y-3">
      {/* Filtrar el tablero: por nombre/teléfono/@ o solo lo que te toca */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-1 min-w-[200px] max-w-md items-center gap-2 h-9 px-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] focus-within:border-[var(--border-strong)]">
          <Search className="w-4 h-4 shrink-0 text-[var(--text-tertiary)]" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar el tablero" aria-label="Filtrar el tablero por nombre, estudio, teléfono o Instagram"
            className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Quitar el filtro" className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"><X className="w-4 h-4" /></button>}
        </label>
        <button type="button" onClick={() => setOnlyMine((v) => !v)} aria-pressed={onlyMine}
          className={`h-9 px-3.5 rounded-full text-[13px] font-medium flex items-center gap-2 border cursor-pointer transition-colors ${onlyMine ? 'bg-[var(--text-primary)] text-[var(--bg-app)] border-transparent' : 'border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'}`}>
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: TINT }} aria-hidden />
          Chats que me tocan{totalMine > 0 && <span className="tabular-nums opacity-70">{totalMine}</span>}
        </button>
      </div>

      {/* Celular: elegís la columna */}
      <div className="md:hidden flex gap-1.5 overflow-x-auto no-scrollbar">
        {BOARD_COLUMNS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setMobileCol(c.id)}
            aria-pressed={mobileCol === c.id}
            className={`h-9 px-3 rounded-full text-[13px] font-medium flex items-center gap-1.5 border ${
              mobileCol === c.id ? 'bg-[var(--text-primary)] text-[var(--bg-app)] border-transparent' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {c.label}
            <span className="tabular-nums opacity-70">{(byCol[c.id] || []).length}</span>
            {mineIn(c.id) > 0 && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: TINT }} />}
          </button>
        ))}
      </div>
      <div className="md:hidden">
        {renderColumn(mobileCol)}
      </div>

      {/* Compu: las 5 columnas, arrastrás para mover */}
      <div className="hidden md:block overflow-x-auto pb-2 -mx-1 px-1">
        <div className="grid gap-2 items-start" style={{ gridTemplateColumns: 'repeat(5, minmax(250px, 1fr))' }}>
        {BOARD_COLUMNS.map((c) => renderColumn(c.id))}
        </div>
      </div>

      <p className="text-[12px] text-[var(--text-tertiary)] px-1">
        {closed.cliente} {closed.cliente === 1 ? 'cliente' : 'clientes'} · {closed.perdido} {closed.perdido === 1 ? 'perdido' : 'perdidos'} (están en Prospectos).
        <span className="hidden md:inline"> Arrastrá una tarjeta a otra columna para corregir dónde está.</span>
      </p>
    </div>
  );
};

/** "Marcado: …  Deshacer" durante unos segundos. */
export const UndoToast: React.FC<{ text: string; onUndo?: () => void; onDone: () => void; actionLabel?: string }> = ({ text, onUndo, onDone, actionLabel }) => {
  // El contador no se reinicia con cada actualización de la pantalla: depende solo del texto
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => doneRef.current(), 6000);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-6 z-[60] flex items-center gap-3 pl-4 pr-2 py-2 rounded-full bg-[var(--text-primary)] text-[var(--bg-app)] shadow-[var(--shadow-float)] max-w-[92vw]">
      <Check className="w-4 h-4 shrink-0" />
      <span className={`text-[13px] truncate ${onUndo ? '' : 'pr-2'}`}>{text}</span>
      {onUndo && (
        <button type="button" onClick={onUndo} className="h-8 px-3 rounded-full text-[13px] font-semibold flex items-center gap-1 cursor-pointer shrink-0" style={{ backgroundColor: 'rgba(127,127,127,.25)' }}>
          {actionLabel ? actionLabel : <><Undo2 className="w-3.5 h-3.5" /> Deshacer</>}
        </button>
      )}
    </div>
  );
};
