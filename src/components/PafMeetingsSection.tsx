import React, { useEffect, useState } from 'react';
import { CalendarCheck, CalendarX, Check, ExternalLink, Loader2, Pencil, RefreshCw, Trash2, UserPlus, Video } from 'lucide-react';
import { AgendaMeeting, Project } from '../types';
import { getTodayString } from '../utils/storage';
import { getCalendarStatus, syncCalendarNow, type CalendarStatus } from '../utils/calendarSyncClient';
import { connectGoogleCalendar, useGoogleCalendarBrowser } from '../utils/googleCalendarBrowser';
import { PafReunionCard, clientInviteEmails, googleCalendarLink } from './PafReunionCard';
import { PafMeetingSummaries } from './PafMeetingSummaries';

const field = 'rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]';

/**
 * REUNIONES del cliente, todo junto: estado de Google Calendar, próximas (mover, marcar hecha,
 * borrar), agendar una nueva, link fijo de la sala y lo que acordamos.
 */
export const PafMeetingsSection: React.FC<{
  project: Project;
  meetings: AgendaMeeting[];
  onAddMeeting: (meeting: Omit<AgendaMeeting, 'id' | 'createdAt'>) => void;
  onUpdateMeeting?: (id: string, updates: Partial<AgendaMeeting>) => void;
  onToggleMeeting?: (id: string) => void;
  onDeleteMeeting?: (id: string) => void;
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  linkReunion: string;
  onLinkReunion: (v: string) => void;
  /** Reuniones que incluye el acuerdo (si lo define) */
  reunionesAcordadas?: number;
  onReunionesAcordadas: (n: number | undefined) => void;
  /** Abre el formulario (desde las acciones rápidas) */
  scheduling: boolean;
  onScheduling: (open: boolean) => void;
  writingSummary: boolean;
  onWritingSummary: (open: boolean) => void;
  /** Reunión que propone un tema del plan */
  sugerida?: import('../portal/presencia').TemaPlantilla | null;
}> = (props) => {
  const { project, meetings } = props;
  const today = getTodayString();
  const mine = meetings.filter((m) => m.projectId === project.id);
  const upcoming = mine.filter((m) => !m.completed && m.date >= today).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const past = mine.filter((m) => m.completed || m.date < today).sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).slice(0, 5);
  const [status, setStatus] = useState<CalendarStatus | null>(null);
  const browserCal = useGoogleCalendarBrowser();
  useEffect(() => { getCalendarStatus().then(setStatus); }, []);
  const isCalendarConnected = Boolean(status?.connected || browserCal.connected);

  return (
    <div className="space-y-5">
      <CalendarStatusLine status={status} />

      <section className="space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="flex-1 text-xs font-bold text-[var(--text-primary)]">Próximas</h3>
          {!props.scheduling && <button type="button" onClick={() => props.onScheduling(true)} className="btn-solid-primary px-3 py-1.5 text-xs">+ Agendar reunión</button>}
        </div>
        {props.scheduling && (
          <div className="rounded-xl border border-[var(--border-strong)] p-3">
            <PafReunionCard key={props.sugerida?.id || 'libre'} project={project} meetings={meetings} hideUpcoming calendarConnected={isCalendarConnected} tema={props.sugerida || undefined}
              onAddMeeting={(m) => { props.onAddMeeting(m); props.onScheduling(false); }} onCancel={() => props.onScheduling(false)} />
          </div>
        )}
        {upcoming.length ? (
          <ul className="space-y-2">{upcoming.map((m, i) => <MeetingRow key={m.id} m={m} first={i === 0} connected={isCalendarConnected} clientEmails={clientInviteEmails(project)} {...props} />)}</ul>
        ) : !props.scheduling && <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-3 text-center text-xs text-[var(--text-tertiary)]">Sin reuniones agendadas. El cliente ve “La vas a ver acá cuando la coordinemos”.</p>}
        {upcoming.length > 0 && <p className="text-[11px] text-[var(--text-tertiary)]">El cliente ve la primera, con botones para unirse, agregarla a su calendario y pedirte reprogramar.</p>}
      </section>

      <section className="space-y-1.5">
        <h3 className="text-xs font-bold text-[var(--text-primary)]">Reuniones del acuerdo</h3>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
          <span>El acuerdo incluye</span>
          <input type="number" min={0} className={`${field} w-16`} value={props.reunionesAcordadas || ''} placeholder="—" aria-label="Reuniones acordadas" onChange={(e) => props.onReunionesAcordadas(e.target.value ? Math.max(0, Number(e.target.value)) : undefined)} />
          <span>reuniones</span>
          {!!props.reunionesAcordadas && <span className="text-[var(--text-primary)]">· van {mine.filter((m) => m.completed && !m.proposed).length}, quedan {Math.max(0, props.reunionesAcordadas - mine.filter((m) => m.completed && !m.proposed).length)}</span>}
        </div>
        <p className="text-[11px] text-[var(--text-tertiary)]">Solo si el acuerdo lo define. El cliente lo ve si prendés “Reuniones del acuerdo” en Ajustes.</p>
      </section>

      <section className="space-y-1.5">
        <h3 className="text-xs font-bold text-[var(--text-primary)]">Sala de reunión</h3>
        <div className="flex items-center gap-2">
          <Video className="w-4 h-4 shrink-0 text-[var(--text-tertiary)]" />
          <input className={`${field} flex-1`} value={props.linkReunion} placeholder="Link fijo de Meet o Zoom (https://meet.google.com/…)" onChange={(e) => props.onLinkReunion(e.target.value)} />
        </div>
        <p className="text-[11px] text-[var(--text-tertiary)]">Si lo cargás, el cliente tiene un botón “Unirme”.</p>
      </section>

      <section className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="flex-1"><h3 className="text-xs font-bold text-[var(--text-primary)]">Lo que acordamos</h3><p className="text-[11px] text-[var(--text-tertiary)]">Acuerdos y próximos pasos que ve el cliente. Tus notas privadas no se publican.</p></div>
          {!props.writingSummary && <button type="button" onClick={() => props.onWritingSummary(true)} className="rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)]">+ Anotar acuerdos</button>}
        </div>
        <PafMeetingSummaries project={project} meetings={meetings} onUpdateProject={props.onUpdateProject} showForm={props.writingSummary} onDone={() => props.onWritingSummary(false)} bare />
      </section>

      {past.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer list-none text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Anteriores ({past.length})</summary>
          <ul className="mt-2 space-y-1">
            {past.map((m) => (
              <li key={m.id} className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                <Check className={`w-3 h-3 ${m.completed ? 'text-[var(--semantic-green)]' : 'text-[var(--text-tertiary)]'}`} />
                <span className="flex-1 min-w-0 truncate">{fmtDate(m.date)}{m.time ? ` · ${m.time}` : ''} · {m.title}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};

function fmtDate(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
}

function CalendarStatusLine({ status }: { status: CalendarStatus | null }) {
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState('');
  const browserCal = useGoogleCalendarBrowser();

  if (browserCal.connected) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-2">
        <CalendarCheck className="w-4 h-4 text-[var(--semantic-green)]" />
        <span className="flex-1 min-w-0 text-[11px] text-[var(--text-secondary)]">
          Google Calendar conectado en este navegador. Lo que agendás, editás o borrás acá impacta directo en tu calendario.
        </span>
      </div>
    );
  }

  if (browserCal.tokenExpired) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-3 py-2">
        <span className="flex-1 min-w-0 text-[11px] text-[var(--semantic-amber)]">
          Tu sesión de Google Calendar venció (~1 hora). Reconectá sin perder lo cargado.
        </span>
        <button
          type="button"
          onClick={() => connectGoogleCalendar()}
          disabled={browserCal.connecting}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-zinc-900 hover:bg-amber-300 disabled:opacity-50"
        >
          {browserCal.connecting ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
          Reconectar Google Calendar
        </button>
      </div>
    );
  }

  if (!status) return <p className="text-[11px] text-[var(--text-tertiary)]">Revisando Google Calendar…</p>;
  if (!status.connected) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] p-3">
        <CalendarX className="mt-0.5 w-4 h-4 shrink-0 text-[var(--text-tertiary)]" />
        <div className="text-[11px] text-[var(--text-secondary)] space-y-2 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--text-primary)]">Google Calendar no está conectado</p>
            <button
              type="button"
              onClick={() => connectGoogleCalendar()}
              disabled={browserCal.connecting}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--solid-contrast-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--solid-contrast-text)] hover:bg-white disabled:opacity-50"
            >
              {browserCal.connecting ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
              Conectar Google Calendar
            </button>
          </div>
          {browserCal.error && (
            <p className="text-[var(--semantic-amber)]">{browserCal.error.message}</p>
          )}
          <p>También podés conectarlo desde Ajustes → Conectar Google Calendar.</p>
        </div>
      </div>
    );
  }
  const sync = async () => {
    setSyncing(true); setMsg('');
    const err = await syncCalendarNow();
    setSyncing(false);
    setMsg(err || 'Listo: tu Calendar y el CRM están al día.');
  };
  return (
    <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-2">
      <CalendarCheck className="w-4 h-4 text-[var(--semantic-green)]" />
      <span className="flex-1 min-w-0 text-[11px] text-[var(--text-secondary)]">Google Calendar conectado{status.calendarId ? ` · ${status.calendarId}` : ''}. Lo que agendás acá aparece ahí en segundos.</span>
      <button type="button" onClick={sync} disabled={syncing} className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        {syncing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}Sincronizar ahora
      </button>
      {msg && <p role="status" className="w-full text-[11px] text-[var(--text-secondary)]">{msg}</p>}
    </div>
    {!status.invites && (
      <p className="rounded-xl border border-amber-400/30 bg-amber-400/[0.04] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
        Para que al cliente le llegue la invitación: andá a Ajustes → Conectar Google Calendar o Automatizaciones → Google Drive.
      </p>
    )}
    </div>
  );
}

function MeetingRow({ m, first, connected, clientEmails, onUpdateMeeting, onToggleMeeting, onDeleteMeeting, onWritingSummary }: {
  m: AgendaMeeting; first: boolean; connected: boolean; clientEmails: string[];
  onUpdateMeeting?: (id: string, updates: Partial<AgendaMeeting>) => void;
  onToggleMeeting?: (id: string) => void;
  onDeleteMeeting?: (id: string) => void;
  onWritingSummary: (open: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ date: m.date, time: m.time || '', durationHours: m.durationHours || 1, objetivo: m.objetivo || '', preparar: m.preparar || '', conCM: !!m.conCM });
  const [prepOpen, setPrepOpen] = useState(false);
  const [prep, setPrep] = useState(m.prep || {});
  const d = new Date(`${m.date}T12:00:00`);
  const PREP: { k: keyof NonNullable<AgendaMeeting['prep']>; label: string }[] = [
    { k: 'saleCon', label: 'Quiero que salga con' },
    { k: 'decide', label: 'Necesito que decida o confirme' },
    { k: 'mostrar', label: 'Voy a mostrar' },
    { k: 'pedir', label: 'Le voy a pedir' },
    { k: 'ojo', label: 'Ojo con' },
  ];
  const prepListo = PREP.filter((p) => m.prep?.[p.k]?.trim()).length;
  return (
    <li className={`rounded-xl border p-3 ${first ? 'border-[var(--border-strong)] bg-white/[0.03]' : 'border-[var(--border-subtle)]'}`}>
      <div className="flex items-start gap-3">
        <div className="w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--border-strong)] text-center">
          <p className="bg-[var(--bg-surface-muted)] py-0.5 text-[9px] font-bold uppercase text-[var(--text-secondary)]">{d.toLocaleDateString('es-AR', { month: 'short' }).replace('.', '')}</p>
          <p className="py-0.5 text-base font-semibold text-[var(--text-primary)]">{d.getDate()}</p>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{m.title}</p>
          <p className="text-[11px] text-[var(--text-secondary)] capitalize">{d.toLocaleDateString('es-AR', { weekday: 'long' })}{m.time ? ` · ${m.time} hs` : ' · sin hora'}{m.durationHours ? ` · ${m.durationHours === 0.5 ? '30 min' : `${m.durationHours} h`}` : ''}</p>
          {(m.objetivo || m.preparar || m.conCM) && (
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{m.objetivo && <><span className="text-[var(--text-tertiary)]">Objetivo: </span>{m.objetivo}</>}{m.preparar && <span className="block"><span className="text-[var(--text-tertiary)]">Que traiga: </span>{m.preparar}</span>}{m.conCM && <span className="block text-[var(--text-tertiary)]">Se suma la CM</span>}</p>
          )}
          <InviteLine m={m} clientEmails={clientEmails} onInvite={onUpdateMeeting ? () => onUpdateMeeting(m.id, { invitados: clientEmails }) : undefined} />
          <p className="mt-0.5 text-[10px]">
            {m.proposed && <span className="mr-2 text-[var(--semantic-amber)]">Propuesta: tocá Editar o mover y poné día y hora para confirmarla</span>}
            {first && !m.proposed && <span className="mr-2 text-[var(--semantic-indigo)]">La ve el cliente</span>}
            {m.googleEventId ? <span className="text-[var(--semantic-green)]">En tu Google Calendar</span>
              : connected ? <span className="text-[var(--text-tertiary)]">Pasando a Calendar…</span>
              : <a href={googleCalendarLink(m)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-[var(--semantic-indigo)]">Guardar en Calendar <ExternalLink className="w-3 h-3" /></a>}
          </p>
        </div>
      </div>
      {prepOpen && (
        <div className="mt-2.5 space-y-1.5 rounded-lg border border-[var(--border-strong)] p-2.5">
          <p className="text-[11px] font-semibold text-[var(--text-primary)]">Tu preparación <span className="font-normal text-[var(--text-tertiary)]">· solo para vos</span></p>
          {PREP.map((p) => (
            <label key={p.k} className="block text-[11px] text-[var(--text-secondary)]">{p.label}
              <input className={`${field} w-full`} value={prep[p.k] || ''} onChange={(e) => setPrep({ ...prep, [p.k]: e.target.value })} />
            </label>
          ))}
          <div className="flex gap-2">
            <button type="button" onClick={() => { onUpdateMeeting?.(m.id, { prep }); setPrepOpen(false); }} className="btn-solid-primary px-3 py-1 text-[11px]">Guardar</button>
            <button type="button" onClick={() => setPrepOpen(false)} className="text-[11px] text-[var(--text-secondary)]">Cancelar</button>
          </div>
        </div>
      )}
      {editing ? (
        <div className="mt-2.5 space-y-1.5">
        <input className={`${field} w-full`} value={f.objetivo} placeholder="Objetivo (lo ve el cliente)" onChange={(e) => setF({ ...f, objetivo: e.target.value })} />
        <input className={`${field} w-full`} value={f.preparar} placeholder="Qué traer o pensar (lo ve el cliente)" onChange={(e) => setF({ ...f, preparar: e.target.value })} />
        <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]"><input type="checkbox" checked={f.conCM} onChange={(e) => setF({ ...f, conCM: e.target.checked })} />Se suma la community manager</label>
        <div className="flex flex-wrap items-center gap-1.5">
          <input className={`${field} flex-1 min-w-[9rem]`} type="date" aria-label="Fecha" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          <input className={`${field} w-24`} type="time" aria-label="Hora" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
          <select className={`${field} w-24`} aria-label="Duración" value={f.durationHours} onChange={(e) => setF({ ...f, durationHours: Number(e.target.value) })}>
            <option value={0.5}>30 min</option><option value={1}>1 h</option><option value={1.5}>1 h 30</option><option value={2}>2 h</option>
          </select>
          <button type="button" onClick={() => { onUpdateMeeting?.(m.id, { date: f.date, ...(f.time ? { time: f.time, proposed: false } : {}), durationHours: f.durationHours, objetivo: f.objetivo.trim(), preparar: f.preparar.trim(), conCM: f.conCM }); setEditing(false); }} className="btn-solid-primary px-3 py-1.5 text-xs">Guardar</button>
          <button type="button" onClick={() => setEditing(false)} className="text-[11px] text-[var(--text-secondary)]">Cancelar</button>
        </div>
        </div>
      ) : (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          {onUpdateMeeting && <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface-muted)] px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)]"><Pencil className="w-3 h-3" />Editar o mover</button>}
          {onUpdateMeeting && <button type="button" onClick={() => setPrepOpen((v) => !v)} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 ${prepListo ? 'bg-sky-500/15 text-[var(--semantic-indigo)]' : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)]'}`}>Preparar{prepListo ? ` (${prepListo}/5)` : ''}</button>}
          {onToggleMeeting && <button type="button" onClick={() => { onToggleMeeting(m.id); onWritingSummary(true); }} className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[var(--semantic-green)]"><Check className="w-3 h-3" />Ya la hicimos</button>}
          {onDeleteMeeting && <button type="button" aria-label={`Borrar ${m.title}`} onClick={() => window.confirm(`¿Borrar la reunión "${m.title}"? También se borra de tu Google Calendar.`) && onDeleteMeeting(m.id)} className="ml-auto text-[var(--text-tertiary)] hover:text-[var(--semantic-red)]"><Trash2 className="w-3.5 h-3.5" /></button>}
        </div>
      )}
    </li>
  );
}

/** Si el cliente está invitado en Google Calendar, si falló, o el botón para invitarlo */
function InviteLine({ m, clientEmails, onInvite }: { m: AgendaMeeting; clientEmails: string[]; onInvite?: () => void }) {
  const invitados = m.invitados || [];
  const key = [...invitados].map((e) => e.toLowerCase()).sort().join(',');
  if (!invitados.length) {
    if (!clientEmails.length || !onInvite) return null;
    return (
      <button type="button" onClick={onInvite} className="mt-1 inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-[var(--semantic-indigo)]">
        <UserPlus className="w-3 h-3" />Invitar al cliente
      </button>
    );
  }
  if (m.googleInviteError) return <p className="mt-0.5 text-[10px] text-[var(--semantic-amber)]">{m.googleInviteError}</p>;
  const sent = m.googleInviteHash === key;
  return <p className={`mt-0.5 text-[10px] ${sent ? 'text-[var(--semantic-green)]' : 'text-[var(--text-tertiary)]'}`}>{sent ? `Invitación enviada a ${invitados.join(', ')}` : `Invitando a ${invitados.join(', ')}…`}</p>;
}
