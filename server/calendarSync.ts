import { GoogleAuth, JWT } from 'google-auth-library';
import type { Firestore } from 'firebase-admin/firestore';
import type { OAuth2Client } from 'google-auth-library';
import { addDays, formatLocalISO, todayLocal } from '../src/utils/dates';
import { calendarUserClient } from './driveOAuth';
import { inviteKey, meetingHash } from '../src/utils/calendarKeys';

export { inviteKey, meetingHash };

/**
 * SINCRONIZACIÓN CON GOOGLE CALENDAR (en los dos sentidos)
 *
 * Usa la misma cuenta de servicio que el motor. Requisito: compartir tu calendario
 * (GOOGLE_CALENDAR_ID = tu Gmail) con el correo de la cuenta de servicio, con permiso
 * "Hacer cambios en los eventos".
 *
 * - CRM → Google: cada reunión crea o actualiza su evento (queda marcado con ceroMeetingId).
 *   Si borrás la reunión en el CRM, se borra su evento.
 * - Google → CRM: eventos con hora creados en Google (incluidas reservas de turnos) entran
 *   como reuniones; si movés en Google una reunión del CRM, se actualiza en el CRM.
 *   Nunca se borran reuniones del CRM desde Google (más seguro).
 * - Ventana: desde ayer hasta 60 días adelante. Los eventos de día completo se ignoran.
 * - Invitados: una cuenta de servicio no puede invitar a nadie desde un Gmail. Si la reunión tiene
 *   `invitados`, el evento se escribe con TU cuenta (la conexión de Google de Ajustes, con permiso
 *   de Calendar) y Google les manda la invitación, los cambios y la cancelación desde tu Gmail.
 */

const TZ = 'America/Argentina/Cordoba';
const API = 'https://www.googleapis.com/calendar/v3';

export function isCalendarConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CALENDAR_ID && (process.env.FIREBASE_SERVICE_ACCOUNT || process.env.K_SERVICE));
}

function getCredentials(): { client_email: string; private_key: string } {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT || '';
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  return JSON.parse(text);
}

const SCOPES = ['https://www.googleapis.com/auth/calendar.events'];
let jwt: JWT | null = null;
let adc: GoogleAuth | null = null;
async function authHeaders(): Promise<Record<string, string>> {
  let token: string | null | undefined;
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    if (!jwt) {
      const c = getCredentials();
      jwt = new JWT({ email: c.client_email, key: c.private_key, scopes: SCOPES });
    }
    token = (await jwt.getAccessToken()).token;
  } else {
    // En Cloud Run: identidad propia del servidor
    if (!adc) adc = new GoogleAuth({ scopes: SCOPES });
    token = await adc.getAccessToken();
  }
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

async function gcal(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(`${API}${path}`, { ...init, headers: { ...(await authHeaders()), ...(init.headers || {}) } });
  if (r.status === 204) return null;
  const body = await r.text();
  if (!r.ok) throw new Error(`Google Calendar ${r.status}: ${body.slice(0, 300)}`);
  return body ? JSON.parse(body) : null;
}

interface MeetingDoc {
  proposed?: boolean;
  id: string;
  title: string;
  date: string;
  time?: string;
  durationHours?: number;
  notes?: string;
  projectName?: string;
  completed?: boolean;
  googleEventId?: string;
  googleSyncHash?: string;
  invitados?: string[];
  googleInviteHash?: string;
  googleInviteError?: string | null;
  sinCalendar?: boolean;
}

/** Pedido a Calendar como vos (para invitar): Google avisa a los invitados */
async function gcalAsUser(client: OAuth2Client, path: string, method: 'POST' | 'PATCH' | 'DELETE', data?: unknown): Promise<any> {
  const sep = path.includes('?') ? '&' : '?';
  const r = await client.request({ url: `${API}${path}${sep}sendUpdates=all`, method, data, timeout: 20000 });
  return r.data || null;
}


function addMinutesToTime(date: string, time: string, minutes: number): { date: string; time: string } {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(`${date}T00:00:00`);
  d.setMinutes(h * 60 + m + minutes);
  return { date: formatLocalISO(d), time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
}

export function meetingToEvent(m: MeetingDoc): any {
  const description = [m.projectName ? `Cliente: ${m.projectName}` : '', m.notes || '', 'Creado desde .CERO CRM']
    .filter(Boolean)
    .join('\n\n');
  const base = {
    summary: m.title,
    description,
    extendedProperties: { private: { ceroMeetingId: m.id } },
  };
  if (!m.time) {
    return { ...base, start: { date: m.date }, end: { date: addDays(m.date, 1) } };
  }
  const end = addMinutesToTime(m.date, m.time, Math.round((m.durationHours || 1) * 60));
  return {
    ...base,
    start: { dateTime: `${m.date}T${m.time}:00`, timeZone: TZ },
    end: { dateTime: `${end.date}T${end.time}:00`, timeZone: TZ },
  };
}

// Evento de Google → fecha/hora local (el servidor corre con zona horaria de Argentina)
export function eventToLocal(ev: any): { date: string; time: string; durationHours: number } | null {
  if (!ev?.start?.dateTime) return null; // día completo: se ignora
  const start = new Date(ev.start.dateTime);
  const end = ev.end?.dateTime ? new Date(ev.end.dateTime) : new Date(start.getTime() + 3600000);
  return {
    date: formatLocalISO(start),
    time: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
    durationHours: Math.max(0.25, Math.round(((end.getTime() - start.getTime()) / 3600000) * 4) / 4),
  };
}

/** Eventos de Google que borraste en el CRM: no se vuelven a traer (Juan, 09/12/2026) */
export const IGNORADOS_DOC = 'calendar_ignorados';

/**
 * Un evento de Google sin reunión del CRM, ¿se trae como reunión nueva?
 * No: los que se repiten (rutinas tuyas: traían una "Reunión" por día a las 8:30),
 * ni los que ya borraste en el CRM, ni los cancelados o de día completo.
 */
export function seTrae(ev: any, ignorados: Set<string>): boolean {
  if (!ev || ev.status === 'cancelled') return false;
  if (ev.extendedProperties?.private?.ceroMeetingId) return false;
  if (ev.recurringEventId || ev.recurrence) return false;
  if (ignorados.has(ev.id)) return false;
  // Sin título = evento privado o personal tuyo: Google no nos muestra el nombre y aparecía como "Reunión"
  if (!String(ev.summary || '').trim()) return false;
  return !!ev.start?.dateTime;
}

/**
 * Reunión traída de Google cuyo evento ya no está (lo borraste, lo moviste o cambiaste los días de la serie):
 * queda huérfana y se saca del CRM. Solo las que están bien adentro de la ventana que se leyó de Google,
 * sin cliente, sin terminar y que no creó el CRM. En tu Calendar no se toca nada.
 */
export function esTraidaHuerfana(m: MeetingDoc & { projectId?: string }, ev: any, desde: string, hasta: string): boolean {
  if (!m.id.startsWith('gcal_') || m.completed || m.projectId || !m.date) return false;
  if (!(m.date > desde && m.date < hasta)) return false;
  return !ev || ev.status === 'cancelled';
}

/** Reunión traída de una repetición de Google, sin tocar: se saca del CRM (en tu Calendar queda igual) */
export function esRepeticionTraida(m: MeetingDoc & { projectId?: string }, ev: any): boolean {
  return m.id.startsWith('gcal_') && !m.completed && !m.projectId && !!ev?.recurringEventId && !ev.extendedProperties?.private?.ceroMeetingId;
}

export async function runCalendarSync(db: Firestore, opts: { dryRun?: boolean } = {}) {
  const calendarId = encodeURIComponent(process.env.GOOGLE_CALENDAR_ID || '');
  const today = todayLocal();
  const from = addDays(today, -1);
  const to = addDays(today, 60);
  const stats = { createdInGoogle: 0, updatedInGoogle: 0, deletedInGoogle: 0, createdInCrm: 0, updatedInCrm: 0, removedInCrm: 0 };
  const ignorados = new Set<string>((((await db.collection('settings').doc(IGNORADOS_DOC).get()).data() as any)?.ids) || []);

  const meetingsSnap = await db.collection('meetings').get();
  const meetings = new Map<string, MeetingDoc>();
  meetingsSnap.forEach((d) => meetings.set(d.id, { ...(d.data() as any), id: d.id }));
  const byEventId = new Map<string, MeetingDoc>();
  meetings.forEach((m) => m.googleEventId && byEventId.set(m.googleEventId, m));

  // 1) Google → CRM
  const events: any[] = [];
  let pageToken: string | undefined;
  do {
    const q = new URLSearchParams({
      timeMin: new Date(`${from}T00:00:00`).toISOString(),
      timeMax: new Date(`${to}T23:59:59`).toISOString(),
      singleEvents: 'true',
      showDeleted: 'true',
      maxResults: '250',
      ...(pageToken ? { pageToken } : {}),
    });
    const page = await gcal(`/calendars/${calendarId}/events?${q}`);
    events.push(...(page?.items || []));
    pageToken = page?.nextPageToken;
  } while (pageToken);

  // Tu cuenta, solo si hace falta invitar a alguien
  let userClient: OAuth2Client | null | undefined;
  const asUser = async () => {
    if (userClient === undefined) userClient = await calendarUserClient(db).catch(() => null);
    return userClient;
  };

  const seenCeroIds = new Set<string>();
  for (const ev of events) {
    const ceroId = ev.extendedProperties?.private?.ceroMeetingId;
    if (ceroId) seenCeroIds.add(ceroId);
    if (ev.status === 'cancelled') continue;
    const local = eventToLocal(ev);
    if (!local) continue;
    const linked = (ceroId && meetings.get(ceroId)) || byEventId.get(ev.id);

    if (linked) {
      const remote = { title: ev.summary || linked.title, ...local };
      const remoteHash = meetingHash(remote);
      // Cambió en Google y no es el reflejo de nuestro propio último envío
      if (remoteHash !== linked.googleSyncHash && meetingHash(linked) === linked.googleSyncHash) {
        stats.updatedInCrm++;
        if (!opts.dryRun) {
          // update (no set): si la borraste recién, no se revive
          await db.collection('meetings').doc(linked.id).update(
            { title: remote.title, date: remote.date, time: remote.time, durationHours: remote.durationHours, googleSyncHash: remoteHash, reminderNotified: false, telegramReminded: false }
          ).catch(() => undefined);
        }
        linked.title = remote.title;
        linked.date = remote.date;
        linked.time = remote.time;
        linked.durationHours = remote.durationHours;
        linked.googleSyncHash = remoteHash;
      }
    } else if (seTrae(ev, ignorados) && ![...meetings.values()].some((m) => m.date === local.date && m.time === local.time && !m.completed)) {
      // (si ya hay una reunión a esa misma hora — por ejemplo, la que creó Calendly — no se duplica)
      // Evento nuevo creado en Google (por ejemplo, un turno reservado)
      const id = `gcal_${ev.id}`.slice(0, 120);
      const meeting = {
        id,
        title: ev.summary || 'Reunión',
        date: local.date,
        time: local.time,
        durationHours: local.durationHours,
        notes: ev.description || '',
        completed: false,
        createdAt: today,
        googleEventId: ev.id,
        googleSyncHash: meetingHash({ title: ev.summary || 'Reunión', ...local }),
        reminderMinutesBefore: 15,
      };
      stats.createdInCrm++;
      if (!opts.dryRun) await db.collection('meetings').doc(id).set(meeting, { merge: true });
      meetings.set(id, meeting);
      byEventId.set(ev.id, meeting);
    }
  }

  // 1a) Las repeticiones de Google que se trajeron antes (las "Reunión" de las 8:30) y las huérfanas se sacan del CRM
  const eventoPorId = new Map(events.map((ev) => [ev.id, ev]));
  for (const m of [...meetings.values()]) {
    if (!m.googleEventId) continue;
    const ev = eventoPorId.get(m.googleEventId);
    if (!esRepeticionTraida(m as any, ev) && !esTraidaHuerfana(m as any, ev, from, to)) continue;
    stats.removedInCrm++;
    meetings.delete(m.id);
    if (!opts.dryRun) await db.collection('meetings').doc(m.id).delete();
  }

  // 1b) Un mismo encuentro con más de un evento (lo crearon el navegador y el servidor a la vez):
  // la reunión se queda con uno y los demás se borran. Si todavía no tenía evento, toma el que ya existe.
  const byCero = new Map<string, any[]>();
  for (const ev of events) {
    const ceroId = ev.extendedProperties?.private?.ceroMeetingId;
    if (ceroId && ev.status !== 'cancelled') byCero.set(ceroId, [...(byCero.get(ceroId) || []), ev]);
  }
  for (const [ceroId, list] of byCero) {
    const m = meetings.get(ceroId);
    if (!m) continue;
    const keep = list.find((ev) => ev.id === m.googleEventId) || list[0];
    if (m.googleEventId !== keep.id) {
      m.googleEventId = keep.id;
      if (!opts.dryRun) await db.collection('meetings').doc(m.id).update({ googleEventId: keep.id }).catch(() => undefined);
    }
    for (const dup of list.filter((ev) => ev.id !== keep.id)) {
      stats.deletedInGoogle++;
      dup.status = 'cancelled';
      if (!opts.dryRun) await gcal(`/calendars/${calendarId}/events/${encodeURIComponent(dup.id)}`, { method: 'DELETE' }).catch(() => undefined);
    }
  }

  // 2) CRM → Google
  for (const m of meetings.values()) {
    if (m.proposed && !m.time) continue;
    if (m.sinCalendar) continue; // cliente de ejemplo: nunca va a tu Calendar
    if (!m.date || m.date < from || m.date > to) continue;
    const hash = meetingHash(m);
    const invite = inviteKey(m);
    const inviteChanged = invite !== (m.googleInviteHash || '');
    if (m.googleEventId && hash === m.googleSyncHash && !inviteChanged) continue;
    if (!m.googleEventId && m.completed) continue;
    if (m.googleEventId) stats.updatedInGoogle++; else stats.createdInGoogle++;
    if (opts.dryRun) continue;

    // Con invitados (o si se sacaron) va con tu cuenta; si no está conectada, se agenda igual sin invitarlos
    const user = invite || m.googleInviteHash ? await asUser() : null;
    const event = { ...meetingToEvent(m), ...(user ? { attendees: invite ? invite.split(',').map((email) => ({ email })) : [] } : {}) };
    const path = `/calendars/${calendarId}/events${m.googleEventId ? `/${encodeURIComponent(m.googleEventId)}` : ''}`;
    const method = m.googleEventId ? 'PATCH' : 'POST';
    let saved: any;
    let inviteError: string | null = null;
    if (user) {
      try {
        saved = await gcalAsUser(user, path, method, event);
      } catch (e: any) {
        inviteError = `Google no dejó invitar (${e?.response?.status || 'error'}). Revisá el permiso de Calendar en Ajustes.`;
      }
    } else if (invite) {
      inviteError = 'Para invitar al cliente, conectá tu cuenta de Google con permiso de Calendar (Ajustes → Automatizaciones).';
    }
    if (!saved) saved = await gcal(path, { method, body: JSON.stringify(meetingToEvent(m)) });
    await db.collection('meetings').doc(m.id).update({
      ...(m.googleEventId ? {} : { googleEventId: saved.id }),
      googleSyncHash: hash,
      googleInviteHash: inviteError ? m.googleInviteHash || '' : invite,
      googleInviteError: inviteError,
    }).catch(() => undefined); // si la borraste mientras tanto, no se revive (el paso 3 borra el evento en la próxima vuelta)
  }

  // 3) Reuniones borradas en el CRM → borrar su evento (solo eventos creados por el CRM)
  for (const ev of events) {
    const ceroId = ev.extendedProperties?.private?.ceroMeetingId;
    if (!ceroId || ev.status === 'cancelled' || meetings.has(ceroId)) continue;
    stats.deletedInGoogle++;
    if (opts.dryRun) continue;
    // Si tenía invitados, se borra con tu cuenta para que Google les avise que se canceló
    const user = ev.attendees?.length ? await asUser() : null;
    const path = `/calendars/${calendarId}/events/${encodeURIComponent(ev.id)}`;
    if (user) await gcalAsUser(user, path, 'DELETE').catch(() => gcal(path, { method: 'DELETE' }));
    else await gcal(path, { method: 'DELETE' });
  }

  return stats;
}
