import { proximoVencimiento } from '../src/utils/fechas';
import type express from 'express';
import { timingSafeEqual } from 'crypto';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AutomationData,
  buildDailyBrief,
  buildReminderMessage,
  buildWeeklyPlan,
  buildProspectingClose,
  getDueReminders,
} from '../src/automation/messages';
import { mergeProspectingSettings } from '../src/prospecting/core';
import { addDays, todayLocal } from '../src/utils/dates';
import { runCalendarSync, isCalendarConfigured } from './calendarSync';
import { countPushDevices, htmlToPush, PushPayload, registerPushRoutes, sendPushToAll } from './push';
import { describeNewPayment, isMercadoPagoConfigured, registerMercadoPagoRoutes, syncRecentPayments } from './mercadopago';
import { registerDocumentRoutes } from './documents';
import { registerPanelRoutes } from './panels';
import { registerPafPortalRoutes } from './pafPortal';
import { registerPafAltaRoutes } from './pafAlta';
import { registerDocumensoRoutes } from './documenso';
import { recordError, recordJobRun, registerHealthRoutes, runBackupIfDue } from './health';
import { documentFollowups } from './contractsServer';
import { eveningCallsReminder } from './prospectReminders';
import { contentReminders } from './contentReminders';
import { buildClientesHoy, buildClientesSemana, meetingNudges, reportesQueFaltan } from '../src/automation/clientes';
import { contentMorningNotice } from '../src/content/reminders';
import { clientesSinEntrar } from '../src/portal/salud';
import { recordatorioCobros, recordatorioPagos, recordatorioTareas } from '../src/automation/recordatorios';
import { PeriodicData, buildDayCloseNudge, buildMonthClose, buildPafReport, buildProspectingWeek, buildTop3Section, buildWeeklyCollections } from '../src/automation/periodicMessages';
import { registerDriveOAuth, driveConfigured, integrationRef } from './driveOAuth';
import { registerWebAutomationRoutes } from './webAutomationRoutes';
import { registerBibliotecaUpload } from './bibliotecaUpload';
import { processWebQueue } from './webAutomation';

/**
 * MOTOR DE AUTOMATIZACIÓN
 *
 * Corre en el servidor aunque la app esté cerrada. Un reloj externo (cron-job.org o
 * Google Cloud Scheduler) llama a /api/cron/<tarea> con la clave CRON_SECRET.
 *
 * Variables de entorno (Secrets en AI Studio):
 * - FIREBASE_SERVICE_ACCOUNT (opcional en Cloud Run): JSON de una cuenta de servicio. Si no está
 *   y la app corre publicada en Cloud Run (mismo proyecto que Firestore), se usa la identidad
 *   propia del servidor: no hace falta generar ni pegar ninguna clave.
 * - TELEGRAM_BOT_TOKEN: token del bot creado con @BotFather
 * - CRON_SECRET: clave larga inventada por vos; el reloj la manda en cada llamada
 * - TELEGRAM_CHAT_ID (opcional): si no, se usa el chat conectado desde Ajustes
 * - GOOGLE_CALENDAR_ID (opcional): tu Gmail, para sincronizar el calendario
 */

let adminDb: Firestore | null = null;

// En Cloud Run existe K_SERVICE: el servidor tiene identidad de Google propia
export function isOnCloudRun(): boolean {
  return Boolean(process.env.K_SERVICE);
}

export function credentialMode(): 'clave' | 'cloud-run' | null {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) return 'clave';
  if (isOnCloudRun()) return 'cloud-run';
  return null;
}

// La librería de servidor rechaza campos vacíos (undefined) y tiraba error al guardar
// auditorías con respuestas opcionales sin completar. Así se omiten, como en la app.
function prepareDb(db: Firestore): Firestore {
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}

export function getAdminDb(): Firestore | null {
  if (adminDb) return adminDb;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  try {
    if (raw) {
      const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      const creds = JSON.parse(text);
      const app = getApps()[0] || initializeApp({ credential: cert(creds), projectId: creds.project_id });
      adminDb = prepareDb(getFirestore(app, firebaseConfig.firestoreDatabaseId));
      return adminDb;
    }
    if (isOnCloudRun()) {
      // Sin clave: credenciales automáticas del servicio de Cloud Run
      const app = getApps()[0] || initializeApp({ projectId: firebaseConfig.projectId });
      adminDb = prepareDb(getFirestore(app, firebaseConfig.firestoreDatabaseId));
      return adminDb;
    }
    return null;
  } catch (err) {
    console.error('[automation] No se pudo conectar a Firestore como administrador:', (err as Error).message);
    return null;
  }
}

let cachedEmail: string | null | undefined;

/** Correo de la identidad del servidor (para compartir el Google Calendar con ella). */
export async function getServiceAccountEmail(): Promise<string | null> {
  if (cachedEmail !== undefined) return cachedEmail;
  try {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (raw) {
      const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      cachedEmail = JSON.parse(text).client_email || null;
    } else if (isOnCloudRun()) {
      const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/email', {
        headers: { 'Metadata-Flavor': 'Google' },
      });
      cachedEmail = r.ok ? (await r.text()).trim() : null;
    } else cachedEmail = null;
  } catch {
    cachedEmail = null;
  }
  return cachedEmail ?? null;
}

/** Prueba real de lectura: confirma que el servidor tiene permiso sobre la base. */
export async function checkDbAccess(): Promise<string> {
  const db = getAdminDb();
  if (!db) return 'sin credenciales';
  try {
    await db.collection('settings').doc('automation').get();
    return 'ok';
  } catch (err) {
    return (err as Error).message.slice(0, 200);
  }
}

async function readCollection<T>(db: Firestore, name: string): Promise<T[]> {
  const snap = await db.collection(name).get();
  return snap.docs.map((d) => ({ ...(d.data() as any), id: d.id }) as T);
}

// Los Timestamps de Firestore se pasan a texto, como en la app
function plainDates<T extends Record<string, any>>(items: T[]): T[] {
  return items.map((it) => {
    const out: Record<string, any> = { ...it };
    for (const [k, v] of Object.entries(out)) {
      if (v && typeof v === 'object' && typeof (v as any).toDate === 'function') out[k] = (v as any).toDate().toISOString();
    }
    return out as T;
  });
}

/**
 * MEMORIA CORTA DEL SERVIDOR
 * La base gratis tiene 50.000 lecturas por día. El reloj corre cada 10 minutos (144 veces) y antes
 * leía 11 colecciones enteras dos veces por vuelta: se pasaba del cupo y, desde ahí, la base
 * rechazaba todo (también el alta y el link de Tally). Ahora cada vuelta lee solo lo que usa.
 */
const memoria = new Map<string, { at: number; docs: any[] }>();
async function leerConMemoria(key: string, ttlMs: number, leer: () => Promise<any[]>): Promise<any[]> {
  const m = memoria.get(key);
  if (m && Date.now() - m.at < ttlMs) return m.docs;
  const docs = await leer();
  memoria.set(key, { at: Date.now(), docs });
  return docs;
}
const docsDe = (snap: FirebaseFirestore.QuerySnapshot) => snap.docs.map((d) => ({ ...(d.data() as any), id: d.id }));
const MIN = 60 * 1000;

/** Lo que usan los avisos de cada 10 minutos: tareas sin terminar, reuniones de hoy y mañana, y el resto con memoria */
async function loadFrequentData(db: Firestore, today: string): Promise<PeriodicData> {
  const manana = addDays(today, 1);
  const [pendientes, deHoy, meetings, projects, incomes, fixedExpenses, personalRecurrings, visitas] = await Promise.all([
    // Las pendientes cambian poco: cada 30 minutos (antes se releían en cada vuelta). Las de hoy, abajo, siguen frescas
    leerConMemoria('tasks:pendientes', 30 * MIN, async () => docsDe(await db.collection('tasks').where('completed', '==', false).get())),
    // Por si alguna tarea de hoy quedó sin el campo "completed"
    leerConMemoria(`tasks:${today}`, 2 * MIN, async () => docsDe(await db.collection('tasks').where('date', '==', today).get())),
    leerConMemoria(`meetings:${today}`, 2 * MIN, async () => docsDe(await db.collection('meetings').where('date', '>=', today).where('date', '<=', manana).get())),
    // Clientes y cobros cambian poco: con releerlos cada 6 horas alcanza para los avisos
    leerConMemoria('projects', 6 * 60 * MIN, () => readCollection<any>(db, 'projects')),
    leerConMemoria('incomes', 6 * 60 * MIN, () => readCollection<any>(db, 'incomes')),
    leerConMemoria('studioFixedExpenses', 6 * 60 * MIN, () => readCollection<any>(db, 'studioFixedExpenses')),
    leerConMemoria('personal_recurrings', 6 * 60 * MIN, () => readCollection<any>(db, 'personal_recurrings')),
    leerConMemoria('paf_visitas', 6 * 60 * MIN, () => readCollection<any>(db, 'paf_visitas')),
  ]);
  const tasks = [...new Map([...pendientes, ...deHoy].map((t) => [t.id, t])).values()];
  return {
    tasks: plainDates(tasks),
    meetings: plainDates(meetings),
    projects: plainDates(projects),
    incomes: plainDates(incomes),
    fixedExpenses: plainDates(fixedExpenses).map((f: any) => ({ ...f, nextDueDate: proximoVencimiento(String(f.nextDueDate || '').slice(0, 10), f.lastPaidDate ? String(f.lastPaidDate).slice(0, 10) : undefined, f.billingCycle) })),
    routine: [],
    prospects: [],
    prospectingSettings: mergeProspectingSettings({}),
    expenses: [],
    prospectEvents: [],
    personalRecurrings: plainDates(personalRecurrings),
    visitas: plainDates(visitas),
  } as PeriodicData;
}

export async function loadAutomationData(db: Firestore): Promise<PeriodicData> {
  const [tasks, meetings, projects, incomes, fixedExpenses, routine, prospects, prospectingDoc, expenses, prospectEvents, personalRecurrings, visitas] = await Promise.all([
    readCollection<any>(db, 'tasks'),
    readCollection<any>(db, 'meetings'),
    readCollection<any>(db, 'projects'),
    readCollection<any>(db, 'incomes'),
    readCollection<any>(db, 'studioFixedExpenses'),
    readCollection<any>(db, 'daily_routine'),
    readCollection<any>(db, 'prospects'),
    db.collection('settings').doc('prospecting').get(),
    readCollection<any>(db, 'expenses'),
    readCollection<any>(db, 'prospect_events'),
    readCollection<any>(db, 'personal_recurrings'),
    readCollection<any>(db, 'paf_visitas'),
  ]);
  const savedSettings = (prospectingDoc.exists ? prospectingDoc.data() : {}) as any;
  return {
    tasks: plainDates(tasks),
    meetings: plainDates(meetings),
    projects: plainDates(projects),
    incomes: plainDates(incomes),
    // Mismo criterio que la app: lo que ya se pagó este ciclo no se avisa como vencido
    fixedExpenses: plainDates(fixedExpenses).map((f: any) => ({ ...f, nextDueDate: proximoVencimiento(String(f.nextDueDate || '').slice(0, 10), f.lastPaidDate ? String(f.lastPaidDate).slice(0, 10) : undefined, f.billingCycle) })),
    routine: plainDates(routine).sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0)),
    prospects: plainDates(prospects).map((p: any) => ({ followUps: 0, ...p })),
    prospectingSettings: mergeProspectingSettings(savedSettings),
    expenses: plainDates(expenses),
    prospectEvents: plainDates(prospectEvents),
    personalRecurrings: plainDates(personalRecurrings),
    visitas: plainDates(visitas),
  };
}

// ---------------- TELEGRAM ----------------

async function getTelegramChatId(db: Firestore | null): Promise<string | null> {
  if (process.env.TELEGRAM_CHAT_ID) return process.env.TELEGRAM_CHAT_ID;
  if (!db) return null;
  const snap = await db.collection('settings').doc('automation').get();
  return (snap.exists && (snap.data() as any)?.telegramChatId) || null;
}

export async function sendTelegram(text: string, chatId: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('Falta TELEGRAM_BOT_TOKEN');
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
  });
  if (!r.ok) throw new Error(`Telegram respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

// ---------------- TAREAS PROGRAMADAS ----------------

function nowMinutesLocal(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function nextMonday(today: string): string {
  const day = new Date(`${today}T12:00:00`).getDay();
  const add = day === 1 ? 0 : (8 - day) % 7 || 7;
  return addDays(today, add);
}

type JobResult = { job: string; sent?: number; detail?: any; skipped?: string };

async function runJob(job: string, options: { dryRun?: boolean } = {}): Promise<JobResult> {
  const db = getAdminDb();
  if (!db) return { job, skipped: 'El servidor no tiene acceso a la base de datos' };
  const today = todayLocal();

  if (job === 'mercadopago') {
    if (!isMercadoPagoConfigured()) return { job, skipped: 'Falta MP_ACCESS_TOKEN' };
    const created = await syncRecentPayments(db);
    if (options.dryRun) return { job, detail: created.map(describeNewPayment) };
    // Solo se avisa lo que te pagaron; lo que pagaste vos queda en la bandeja sin aviso
    const received = created.filter((p) => p.direction === 'recibido');
    for (const p of received) {
      const n = describeNewPayment(p);
      await notifyAll(db, n.title, n.body, '/dinero', `mp-${p.id}`);
    }
    return { job, sent: received.length };
  }

  if (job === 'calendar-sync') {
    if (!isCalendarConfigured()) return { job, skipped: 'Falta GOOGLE_CALENDAR_ID' };
    return { job, detail: await runCalendarSync(db, { dryRun: options.dryRun }) };
  }

  // Canales: notificación push en tus dispositivos y/o Telegram (lo que esté activado)
  const chatId = await getTelegramChatId(db);
  const pushDevices = await countPushDevices(db);
  if (!options.dryRun && !chatId && pushDevices === 0) {
    return { job, skipped: 'No hay dónde avisarte: activá las notificaciones en un dispositivo o conectá Telegram' };
  }
  const deliver = async (html: string, push: PushPayload) => {
    let sent = 0;
    if (chatId) {
      await sendTelegram(html, chatId);
      sent++;
    }
    if (pushDevices > 0) sent += await sendPushToAll(db, push);
    return sent;
  };
  // Los avisos de cada 10 minutos leen poco; los resúmenes del día y la semana, todo
  const data = job === 'reminders' || job === 'clientes' ? await loadFrequentData(db, today) : await loadAutomationData(db);

  if (job === 'daily-brief') {
    const top3 = buildTop3Section(data, today);
    const brief = buildDailyBrief(data, today);
    // "Tus 3 de hoy" va arriba de todo, después del saludo
    let text = top3 ? brief.replace(/^(.*\n)/, `$1\n${top3}\n`) : brief;
    // Tus clientes de hoy y lo que se publica, sumados al resumen
    const clientes = buildClientesHoy(data.projects, data.meetings, today);
    const piezas = await db.collection('content_pieces').where('date', '>=', addDays(today, -7)).where('date', '<=', today).get()
      .then((snap) => snap.docs.map((x) => ({ slides: [], resources: [], ...(x.data() as any), id: x.id }))).catch(() => []);
    const contenido = contentMorningNotice(piezas as any, today);
    const extra = [contenido ? `<b>Contenido</b>\n${escapeTelegram(contenido.title)}\n${escapeTelegram(contenido.body)}` : '', clientes].filter(Boolean).join('\n\n');
    if (extra) text = text.replace(/\n\nNo hay nada agendado\. Buen día para avanzar en lo importante\.$/, '') + `\n\n${extra}`;
    if (options.dryRun) return { job, detail: text };
    return { job, sent: await deliver(text, htmlToPush(text, 'Tu día', '/agenda', 'resumen-diario')) };
  }

  if (job === 'weekly') {
    const prospectingWeekText = buildProspectingWeek(data, today);
    const text = [buildWeeklyPlan(data, nextMonday(today), today), buildClientesSemana(data.projects, data.meetings, nextMonday(today)), prospectingWeekText].filter(Boolean).join('\n\n');
    if (options.dryRun) return { job, detail: text };
    return { job, sent: await deliver(text, htmlToPush(text, 'Tu semana', '/semana', 'plan-semanal')) };
  }

  if (job === 'weekly-collections') {
    const text = buildWeeklyCollections(data, today);
    if (options.dryRun) return { job, detail: text || 'No vence nada esta semana.' };
    if (!text) return { job, sent: 0 };
    return { job, sent: await deliver(text, htmlToPush(text, 'Cobranza de la semana', '/inicio', 'cobranza-semana')) };
  }

  if (job === 'paf-report') {
    const text = buildPafReport(data, today);
    if (options.dryRun) return { job, detail: text || 'No hay alumnos PAF activos.' };
    if (!text) return { job, sent: 0 };
    return { job, sent: await deliver(text, htmlToPush(text, 'Alumnos PAF', '/reportes?tab=paf', 'reporte-paf')) };
  }

  if (job === 'month-close') {
    const text = buildMonthClose(data, today);
    if (options.dryRun) return { job, detail: text };
    return { job, sent: await deliver(text, htmlToPush(text, 'Cierre de mes', '/reportes?tab=mes', 'cierre-mes')) };
  }

  if (job === 'day-close') {
    const text = buildDayCloseNudge(data, today);
    if (options.dryRun) return { job, detail: text };
    return { job, sent: await deliver(text, htmlToPush(text, 'Cerrá el día', '/inicio', 'cierre-dia')) };
  }

  if (job === 'prospecting-close') {
    const text = buildProspectingClose(data, today);
    if (options.dryRun) return { job, detail: text || 'Hoy no hay nadie para cerrar.' };
    if (!text) return { job, sent: 0 };
    return { job, sent: await deliver(text, htmlToPush(text, 'Cierre de prospección', '/prospeccion', 'cierre-prospeccion')) };
  }

  if (job === 'clientes') {
    const now = nowMinutesLocal();
    const nudges = meetingNudges(data.projects, data.meetings, today, now);
    const d = new Date(`${today}T12:00:00`);
    if (d.getDay() === 5 && now >= 16 * 60) {
      const faltan = reportesQueFaltan(data.projects, today);
      if (faltan.length) nudges.push({ key: `reportes_${today}`, title: `Te ${faltan.length === 1 ? 'falta 1 reporte' : `faltan ${faltan.length} reportes`} del viernes`, body: faltan.map((p) => p.clientName).join(', ') + '. Se arman solos con la semana: Inicio → Reporte del viernes.', url: '/clientes' });
    }
    // Lunes 10 hs: estudios que no entran a su portal y tienen tareas pendientes
    if (d.getDay() === 1 && now >= 10 * 60 && now < 14 * 60) {
      const sin = clientesSinEntrar(data.projects, data.visitas, today);
      if (sin.length) nudges.push({ key: `sin_entrar_${today}`, title: sin.length === 1 ? `${sin[0].project.clientName} no está entrando a su portal` : `${sin.length} clientes no están entrando a su portal`, body: `${sin.map((x) => `• ${x.texto}`).join('\n')}\n\nEscribiles: desde su ficha, Avisarle → Recordarle lo pendiente.`, url: sin.length === 1 ? `/clientes/${sin[0].project.id}` : '/clientes' });
    }
    // Durante el día: tareas que quedan, pagos que vencen y cobros
    for (const r of [recordatorioTareas(data.tasks, today, now), recordatorioPagos(data.fixedExpenses, today, now, data.personalRecurrings), recordatorioCobros(data, today, now)]) {
      if (r) nudges.push(r);
    }
    if (options.dryRun) return { job, detail: nudges };
    const ya = ((((await healthDoc(db).get()).data() as any)?.avisos) || {}) as Record<string, string>;
    let sent = 0;
    for (const n of nudges.filter((x) => !ya[x.key])) {
      await notifyAll(db, n.title, n.body, n.url, n.key);
      await healthDoc(db).set({ avisos: { [n.key]: today } }, { merge: true });
      sent++;
    }
    return { job, sent };
  }

  if (job === 'reminders') {
    const due = getDueReminders(data, today, nowMinutesLocal());
    if (options.dryRun) return { job, detail: due };
    let sent = 0;
    for (const r of due) {
      const html = buildReminderMessage(r);
      sent += await deliver(html, htmlToPush(html, 'Recordatorio', '/agenda', `aviso-${r.id}`));
      // Marca para no repetir; se limpia sola si se reprograma (ver firestoreService)
      // update (no set): si la borraste en los últimos minutos, no se revive vacía
      await db.collection(r.kind === 'reunion' ? 'meetings' : 'tasks').doc(r.id).update({ telegramReminded: true }).catch(() => undefined);
    }
    // Que la próxima vuelta lea la marca y no repita el aviso
    if (sent) for (const k of [...memoria.keys()]) if (k.startsWith('tasks:') || k.startsWith('meetings:')) memoria.delete(k);
    return { job, sent };
  }

  return { job, skipped: 'Tarea desconocida' };
}

/** Aviso corto por push y/o Telegram (lo que esté activado) */
async function notifyAll(db: Firestore, title: string, body: string, url: string, tag: string) {
  const chatId = await getTelegramChatId(db).catch(() => null);
  if (chatId) await sendTelegram(`<b>${title.replace(/</g, '&lt;')}</b>\n${body.replace(/</g, '&lt;')}`, chatId).catch(() => {});
  if ((await countPushDevices(db).catch(() => 0)) > 0) await sendPushToAll(db, { title, body, url, tag }).catch(() => 0);
}

// ---------------- RUTAS ----------------

function cronSecretOk(req: express.Request): boolean {
  const expected = process.env.CRON_SECRET || '';
  const given = String(req.headers['x-cron-secret'] || req.query.key || '');
  if (expected.length < 16 || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

const CRON_JOBS = ['daily-brief', 'reminders', 'weekly', 'calendar-sync', 'prospecting-close', 'mercadopago', 'weekly-collections', 'paf-report', 'month-close', 'day-close', 'clientes'];

/**
 * UN SOLO RELOJ: con la tarea "frecuente" cada 10 minutos alcanza. Las tareas de cada día y
 * de cada semana salen solas a su hora (una vez por día). Si además tenés cargada la tarea
 * propia en cron-job.org, no se repite: la que corre primero la marca como hecha.
 */
const PROGRAMADAS: { job: string; dias?: number[]; diaDelMes?: number; desde: number; hasta: number }[] = [
  { job: 'daily-brief', desde: 8 * 60, hasta: 13 * 60 },
  // Pagos de Mercado Pago: una vez por día (el webhook igual avisa al instante los que entran)
  { job: 'mercadopago', desde: 9 * 60, hasta: 14 * 60 },
  { job: 'weekly-collections', dias: [1], desde: 9 * 60, hasta: 14 * 60 },
  { job: 'paf-report', dias: [5], desde: 17 * 60, hasta: 22 * 60 },
  { job: 'prospecting-close', dias: [1, 2, 3, 4, 5], desde: 19 * 60, hasta: 23 * 60 },
  { job: 'day-close', dias: [1, 2, 3, 4, 5], desde: 19 * 60 + 30, hasta: 23 * 60 + 30 },
  { job: 'weekly', dias: [0], desde: 19 * 60, hasta: 23 * 60 + 30 },
  { job: 'month-close', diaDelMes: 1, desde: 9 * 60, hasta: 14 * 60 },
];
const healthDoc = (db: Firestore) => db.collection('settings').doc('system_health');
async function marcarProgramada(db: Firestore, job: string) {
  await healthDoc(db).set({ programado: { [job]: todayLocal() } }, { merge: true }).catch(() => undefined);
}
async function programadasPendientes(db: Firestore): Promise<string[]> {
  const today = todayLocal();
  const now = nowMinutesLocal();
  const d = new Date(`${today}T12:00:00`);
  const hechas = (((await healthDoc(db).get()).data() as any)?.programado || {}) as Record<string, string>;
  return PROGRAMADAS.filter((x) => (!x.dias || x.dias.includes(d.getDay())) && (!x.diaDelMes || d.getDate() === x.diaDelMes) && now >= x.desde && now <= x.hasta && hechas[x.job] !== today).map((x) => x.job);
}

export function registerAutomationRoutes(app: express.Express, requireOwner: express.RequestHandler) {
  const automationNotice = async (title: string, body: string) => {
    const db = getAdminDb();
    if (db) await notifyAll(db, title, body, '/ajustes/estado', 'receta-web');
  };
  registerDriveOAuth(app, requireOwner, getAdminDb);
  // Biblioteca: subir un archivo a la carpeta de Drive que crea el CRM
  registerBibliotecaUpload(app, requireOwner, getAdminDb);
  registerWebAutomationRoutes(app, requireOwner, getAdminDb, automationNotice);
  // Notificaciones push nativas (activar en cada dispositivo, prueba)
  registerPushRoutes(app, requireOwner, getAdminDb);
  // Mercado Pago: webhook, "Buscar pagos" y estado
  registerMercadoPagoRoutes(app, requireOwner, getAdminDb, async (title, body) => {
    const db = getAdminDb();
    if (db) await notifyAll(db, title, body, '/dinero', 'mp');
  });
  // Presupuestos: el cliente acepta desde el link
  registerDocumentRoutes(app, getAdminDb, async (title, body) => {
    const db = getAdminDb();
    if (db) await notifyAll(db, title, body, '/documentos', 'doc');
  });
  // Paneles de clientes: lo que marca o aprueba el cliente desde su link
  registerPanelRoutes(app, getAdminDb, async (title, body) => {
    const db = getAdminDb();
    if (db) await notifyAll(db, title, body, '/clientes', 'panel');
  });
  // Portal PAF: el estudio avisa "Terminé" en una tarea
  registerPafPortalRoutes(app, getAdminDb, async (title, body, url) => {
    const db = getAdminDb();
    if (db) await notifyAll(db, title, body, url, 'paf-terminado');
  });
  // Alta sin Tally: el estudio completa sus datos en el portal y se crean sus carpetas
  registerPafAltaRoutes(app, requireOwner, getAdminDb, async (title, body, url) => {
    const db = getAdminDb();
    if (db) await notifyAll(db, title, body, url, 'paf-alta');
  });
  // Presupuestos: firma digital con Documenso
  registerDocumensoRoutes(app, requireOwner, getAdminDb, async (title, body) => {
    const db = getAdminDb();
    if (db) await notifyAll(db, title, body, '/documentos', 'doc');
  });

  // Reloj externo: GET o POST /api/cron/<tarea>?key=CRON_SECRET
  // "frequent" junta lo que conviene correr cada 10-15 min (avisos + calendario)
  // Una vuelta "frecuente" a la vez. Si una tarda (respaldo, calendario), la siguiente no se encima.
  let vueltaEnCurso = 0;
  // El Calendar no hace falta mirarlo cada 10 minutos: el navegador ya manda los cambios al
  // momento. Una vez por hora alcanza para traer lo que se agenda desde Google o Calendly.
  const ultimaVez = new Map<string, number>();
  const CADA_HORA = new Set(['calendar-sync']);
  app.all('/api/cron/:job', async (req, res) => {
    if (!cronSecretOk(req)) return res.status(401).json({ error: 'Clave de cron inválida o no configurada' });
    const job = req.params.job;
    const jobs = job === 'frequent'
      ? ['reminders', 'calendar-sync', 'clientes'].filter((j) => !CADA_HORA.has(j) || Date.now() - (ultimaVez.get(j) || 0) >= 58 * 60 * 1000)
      : CRON_JOBS.includes(job) ? [job] : [];
    if (jobs.length === 0) return res.status(404).json({ error: 'Tarea desconocida' });
    if (job === 'frequent') {
      if (vueltaEnCurso && Date.now() - vueltaEnCurso < 5 * 60 * 1000) return res.json({ ok: true, enCurso: true });
      vueltaEnCurso = Date.now();
    }
    // El reloj externo corta a los 30 segundos y, si le pasa seguido, se desactiva solo y te quedás
    // sin avisos. Por eso se le contesta a los 20 segundos como mucho; la vuelta termina igual.
    const corte = setTimeout(() => { if (!res.headersSent) res.json({ ok: true, sigueCorriendo: true }); }, 20000);
    const terminar = (body: unknown) => {
      clearTimeout(corte);
      if (job === 'frequent') vueltaEnCurso = 0;
      if (!res.headersSent) res.json(body);
    };
    try {
    const results: JobResult[] = [];
    const db = getAdminDb();
    const notify = async (title: string, body: string) => {
      if (db) await notifyAll(db, title, body, '/ajustes/estado', 'salud');
    };
    for (const j of jobs) {
      try {
        const r = await runJob(j);
        results.push(r);
        if (CADA_HORA.has(j)) ultimaVez.set(j, Date.now());
        if (db && PROGRAMADAS.some((x) => x.job === j)) await marcarProgramada(db, j);
        if (db) await recordJobRun(db, j, true, r.skipped || (typeof r.detail === 'string' ? r.detail : r.sent !== undefined ? `${r.sent} enviados` : ''));
      } catch (err) {
        console.error(`[automation] ${j} falló:`, err);
        results.push({ job: j, skipped: `Error: ${(err as Error).message}` });
        if (db) {
          await recordJobRun(db, j, false, (err as Error).message);
          await recordError(db, { source: j, message: (err as Error).message, stack: (err as Error).stack }, notify);
        }
      }
    }
    // Las tareas de cada día y de cada semana, a su hora (un solo reloj alcanza)
    if (job === 'frequent' && db) {
      for (const j of await programadasPendientes(db).catch(() => [] as string[])) {
        await marcarProgramada(db, j);
        try {
          const r = await runJob(j);
          results.push(r);
          await recordJobRun(db, j, true, r.skipped || (r.sent !== undefined ? `${r.sent} enviados` : ''));
        } catch (err) {
          await recordJobRun(db, j, false, (err as Error).message);
        }
      }
    }
    // Respaldo semanal: va solo con la tarea frecuente, cuando pasaron 7 días
    if (job === 'frequent' && db) {
      try { await processWebQueue(db, automationNotice); }
      catch (e: any) { await recordError(db, { source: 'automatizacion-web', message: e.message }, automationNotice); }
      const detail = await runBackupIfDue(db, notify);
      results.push({ job: 'backup', detail });
      await recordJobRun(db, 'backup', !detail.startsWith('falló'), detail);
      // Presupuestos sin abrir, sin respuesta o por vencer (una vez por día)
      try {
        const docs = await documentFollowups(db, async (title, body) => {
          await notifyAll(db, title, body, '/documentos', 'doc');
        });
        results.push({ job: 'presupuestos', detail: docs });
        await recordJobRun(db, 'presupuestos', true, docs);
      } catch (err) {
        await recordJobRun(db, 'presupuestos', false, (err as Error).message);
      }
      // Desde las 20 hs: las reuniones y llamadas de mañana
      try {
        const eve = await eveningCallsReminder(db, async (title, body) => {
          await notifyAll(db, title, body, '/hoy', 'llamadas');
        });
        results.push({ job: 'llamadas-manana', detail: eve });
        if (!eve.startsWith('todavía')) await recordJobRun(db, 'llamadas-manana', true, eve);
      } catch (err) {
        await recordJobRun(db, 'llamadas-manana', false, (err as Error).message);
      }
      // Contenido: desde las 8 "hoy se publica", desde las 18 "mañana toca"
      try {
        const c = await contentReminders(db, async (title, body) => {
          await notifyAll(db, title, body, '/contenido', 'contenido');
        });
        results.push({ job: 'contenido', detail: c });
        if (!c.startsWith('todavía') && c !== 'ya avisado') await recordJobRun(db, 'contenido', true, c);
      } catch (err) {
        await recordJobRun(db, 'contenido', false, (err as Error).message);
      }
    }
    terminar({ ok: true, results });
    } catch (err) {
      console.error('[automation] La vuelta del reloj falló:', err);
      terminar({ ok: false, error: (err as Error).message });
    }
  });

  // Estado de la app: integraciones, tareas, respaldo y errores (pantalla Ajustes → Estado)
  registerHealthRoutes(
    app,
    requireOwner,
    getAdminDb,
    async () => {
      const db = getAdminDb();
      const push = await countPushDevices(db).catch(() => 0);
      const drive = db ? (await integrationRef(db).get()).data()?.drive : null;
      return {
        base: { configured: !!db && (await checkDbAccess()) === 'ok', label: 'Base de datos del servidor', hint: 'Sin esto no corren las automatizaciones.' },
        reloj: { configured: (process.env.CRON_SECRET || '').length >= 16, label: 'Reloj de automatizaciones (cron)', hint: 'CRON_SECRET + cron-job.org (ver guía).' },
        ia: { configured: !!process.env.GEMINI_API_KEY, label: 'Inteligencia artificial (Gemini)', hint: 'GEMINI_API_KEY en Secrets.' },
        push: { configured: push > 0, label: `Notificaciones en el celular${push ? ` (${push})` : ''}`, hint: 'Activá las notificaciones desde Ajustes en tu celular.' },
        mercadoPago: { configured: isMercadoPagoConfigured(), label: 'Mercado Pago', hint: 'MP_ACCESS_TOKEN en Secrets.' },
        documenso: { configured: !!process.env.DOCUMENSO_API_KEY, label: 'Firma digital (Documenso)', hint: 'DOCUMENSO_API_KEY en Secrets.' },
        calendly: { configured: !!process.env.CALENDLY_TOKEN, label: 'Calendly', hint: 'CALENDLY_TOKEN en Secrets.' },
        calendar: { configured: isCalendarConfigured(), label: 'Google Calendar', hint: 'GOOGLE_CALENDAR_ID en Secrets.' },
        drive: { configured: driveConfigured() && !!drive?.refresh && !drive?.error, label: 'Google Drive', hint: drive?.error || 'Conectá tu cuenta desde Automatizaciones.' },
      };
    },
    async (title, body) => {
      const db = getAdminDb();
      if (db) await notifyAll(db, title, body, '/ajustes/estado', 'salud');
    }
  );

  // Estado de la configuración (solo vos)
  app.get('/api/automation/status', requireOwner, async (req, res) => {
    const db = getAdminDb();
    let telegramChat: string | null = null;
    let telegramChatName: string | null = null;
    try {
      telegramChat = await getTelegramChatId(db);
      if (db) {
        const s = await db.collection('settings').doc('automation').get();
        telegramChatName = (s.exists && (s.data() as any)?.telegramChatName) || null;
      }
    } catch {}
    const dbAccess = await checkDbAccess();
    res.json({
      serviceAccount: dbAccess === 'ok',
      credentialMode: credentialMode(),
      dbAccessError: dbAccess === 'ok' ? null : dbAccess,
      serviceAccountEmail: await getServiceAccountEmail(),
      telegramToken: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      telegramChat: Boolean(telegramChat),
      telegramChatName,
      cronSecret: (process.env.CRON_SECRET || '').length >= 16,
      cronSecretValue: process.env.CRON_SECRET || null,
      mercadoPago: isMercadoPagoConfigured(),
      pushDevices: await countPushDevices(db).catch(() => 0),
      calendar: isCalendarConfigured(),
      calendarId: process.env.GOOGLE_CALENDAR_ID || null,
    });
  });

  // Conectar Telegram: después de mandarle /start al bot, toma ese chat
  app.post('/api/automation/telegram/link', requireOwner, async (req, res) => {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const db = getAdminDb();
    if (!token) return res.status(400).json({ error: 'Falta TELEGRAM_BOT_TOKEN en los Secrets' });
    if (!db) return res.status(400).json({ error: 'El servidor no tiene acceso a la base de datos' });
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=50`);
      const data: any = await r.json();
      const msgs = (data.result || [])
        .map((u: any) => u.message)
        .filter((m: any) => m && m.chat?.type === 'private');
      const last = msgs[msgs.length - 1];
      if (!last) return res.status(404).json({ error: 'No encontré mensajes. Abrí tu bot en Telegram, mandale /start y probá de nuevo.' });
      const chatName = [last.chat.first_name, last.chat.last_name].filter(Boolean).join(' ') || last.chat.username || 'Telegram';
      await db.collection('settings').doc('automation').set(
        { telegramChatId: String(last.chat.id), telegramChatName: chatName, linkedAt: new Date().toISOString() },
        { merge: true }
      );
      await sendTelegram('<b>Listo.</b> Desde ahora tu CRM .CERO te escribe por acá.', String(last.chat.id));
      res.json({ ok: true, chatName });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Vista previa (no manda nada) o envío de prueba
  app.post('/api/automation/run', requireOwner, async (req, res) => {
    const job = String(req.body?.job || '');
    if (!CRON_JOBS.includes(job)) return res.status(400).json({ error: 'Tarea desconocida' });
    try {
      res.json(await runJob(job, { dryRun: Boolean(req.body?.dryRun) }));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });
}

function escapeTelegram(t: string): string {
  return String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
