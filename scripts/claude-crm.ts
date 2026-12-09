/**
 * PUENTE CLAUDE ↔ CRM (17/11/2026)
 * Deja que Claude lea y anote en el CRM desde C:\CERO_EMPRESA, con la llave de Firebase de Juan.
 *
 * Reglas:
 * - La llave vive SOLO en la compu de Juan (C:\CERO_EMPRESA\04_SISTEMAS\accesos_aplicaciones\firebase-crm-cero-clave.json
 *   o la variable CRM_CLAVE). Nunca va a GitHub ni a OneDrive.
 * - Toda escritura muestra antes qué va a cambiar y SOLO se guarda con --confirmar (Claude lo usa después del OK de Juan).
 * - Lecturas acotadas (un documento o una consulta filtrada) para cuidar el cupo gratis de Firestore.
 *
 * Uso (desde 04_SISTEMAS/crm-cero):
 *   node node_modules/tsx/dist/cli.mjs scripts/claude-crm.ts <comando> [...]
 *
 *   MANEJAR UN CLIENTE (06/12/2026). <ID> = PAF-013. Lo que escribe muestra antes qué cambia y guarda con --confirmar;
 *   al guardar anota en su historial y republica su portal.
 *   hoy                                         todos los clientes PAF activos: tablero de cada uno y qué sugiero
 *   cliente <ID>                                tablero: semana, paso, qué terminó, qué tiene, reunión, cuota, sugerido
 *   ficha <ID>                                  ficha larga: temas, entregas, Base
 *   tareas <ID> [--todas]                       tareas numeradas (#n)
 *   tarea <ID> nueva "Título" [--fecha] [--detalle] [--link] [--para-que] [--quien cm|cero] [--archivos] [--mandar]
 *   tarea <ID> <#n|título> mandar|aprobar [canal]|reabrir "motivo"|deshacer|sacar|fecha F|primero|titulo T|link URL|borrar
 *   camino <ID>  ·  paso <ID> siguiente  ·  paso <ID> <paso> hecho|ahora|despues|no
 *   pedidos <ID>  ·  pedido <ID> <pN> mandar|sacar          lo que le pedís en el paso de ahora (método + Biblioteca)
 *   biblioteca [texto]  ·  biblioteca nuevo "Título" URL [--etapa P] [--hito 2] [--descripcion] [--texto-portal] [--origen]
 *   recurso <ID> <recurso> ver|completar [--fecha] [--grupo]  darle un recurso (otra vez = sacárselo)
 *   aviso <ID> "texto" [--titulo] [--link] [--fijar]  ·  aviso <ID> sacar
 *   bloque <ID> nuevo "Título" [--link] [--texto] [--grupo]  ·  bloque <ID> sacar <título>
 *   accesos <ID>  ·  acceso <ID> nuevo "Nombre" --link URL [--primero]  ·  acceso <ID> sacar|primero <#n|nombre>
 *   reunion <ID> nueva F [--hora HH:MM] [--objetivo] [--preparar] [--cm] [--horas]
 *   acuerdos <ID> "lo acordado" [--sigue ".."] [--fecha F] [--privado]
 *   pausa <ID> [--hasta F]  ·  reanudar <ID>
 *   arranque <ID> F [--correr-cuotas]  ·  cuota <ID> F [--sola]
 *   reporte <ID> --hicimos ".." [--aprobaste ..] [--falta ..] [--viene ..] [--numeros ..] [--desde F] [--hasta F]
 *   whatsapp <ID>                               mensaje para recordarle lo pendiente (lo manda Juan)
 *   nota <ID> "texto"                           una línea en su historial
 *
 *   OTROS
 *   entregar <PAF-ID> <tema> [--link URL] [--version v2] [--confirmar]
 *                                               marca la entrega del tema como Entregado (hoy) y actualiza el portal
 *   embudo [YYYY-MM]                            los números del mes en Web y PAF
 *   prospecto <texto>                           busca por estudio o nombre (empieza con…)
 *   venta <prospectoId> [--interes web|paf] [--tildar id,id] [--carpeta URL] [--confirmar]
 *                                               Web/PAF, checklist del paso a paso y carpeta de una oportunidad
 *   semana ["texto | link | chat" ...] [--confirmar]
 *                                               sin textos: muestra "Esta semana"; con 1 a 3: las reemplaza (lo usa la revisión del viernes)
 */
import { readFileSync, existsSync } from 'node:fs';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldPath, type Firestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import { BASE_DEL_TEMA, entregaHecha, portalFromProject, PORTAL_SEPARATE_FIELDS, PAF_PORTAL_COLLECTION, type PafDelivery } from '../src/portal/model';
import { conHistorial } from '../src/portal/historial';
import { temaPorId, type TemaId } from '../src/portal/presencia';
import { VENTA_ETAPAS, embudoDelMes, etapaDeProspecto, PASOS_EMBUDO } from '../src/utils/ventaEtapas';
import type { Project, Prospect, ProspectEvent } from '../src/types';
import { ESCRITORIO_DOC, limpiarSemana, lunesDe, BIBLIOTECA_COLLECTION, type EscritorioDoc, type Recurso } from '../src/biblioteca/model';
import * as A from '../src/claude/acciones';
import { resolveProjectAgreement } from '../src/utils/paymentPlans';
import { whatsappDigits } from '../src/portal/model';

const CLAVE_POR_DEFECTO = 'C:\\CERO_EMPRESA\\04_SISTEMAS\\accesos_aplicaciones\\firebase-crm-cero-clave.json';

function conectar(): Firestore {
  const ruta = process.env.CRM_CLAVE || CLAVE_POR_DEFECTO;
  let app;
  if (existsSync(ruta)) {
    const creds = JSON.parse(readFileSync(ruta, 'utf8'));
    app = initializeApp({ credential: cert(creds), projectId: creds.project_id });
  } else {
    // Sin llave (el proyecto de AI Studio no deja crearla): entra con la cuenta de Google de Juan,
    // que tiene "Usuario de Cloud Datastore". Se activa una vez con:
    //   gcloud auth application-default login
    // (C:\Users\.Cero\google-cloud-sdk\bin\gcloud.cmd)
    app = initializeApp({ credential: applicationDefault(), projectId: firebaseConfig.projectId });
  }
  const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}

// ---------- argumentos ----------
const [, , comando, ...resto] = process.argv;
const flags: Record<string, string | true> = {};
const pos: string[] = [];
for (let i = 0; i < resto.length; i++) {
  const a = resto[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    const v = resto[i + 1];
    if (v !== undefined && !v.startsWith('--')) { flags[k] = v; i++; } else flags[k] = true;
  } else pos.push(a);
}
const confirmar = flags.confirmar === true;
const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const ddmm = (d?: string) => (d ? d.split('-').reverse().slice(0, 2).join('/') : '—');

/** Quita undefined (Firestore no los acepta) */
const limpio = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

async function proyectoPorId(db: Firestore, clienteId: string): Promise<Project> {
  const snap = await db.collection('projects').where('pafClienteId', '==', clienteId.toUpperCase()).limit(1).get();
  if (snap.empty) { console.error(`No encontré ningún cliente con ID ${clienteId}.`); process.exit(3); }
  return { ...(snap.docs[0].data() as Project), id: snap.docs[0].id };
}

async function reunionesDe(db: Firestore, projectId: string) {
  const snap = await db.collection('meetings').where('projectId', '==', projectId).get();
  return snap.docs.map((d) => ({ ...(d.data() as any), id: d.id }));
}

// ---------- comandos ----------
async function cliente(db: Firestore) {
  const p = await proyectoPorId(db, pos[0] || '');
  console.log(`${p.pafClienteId} · ${p.clientName}${p.ownerName ? ` (${p.ownerName})` : ''}`);
  console.log(`Portal: ${p.pafPortal?.publishedAt ? `publicado el ${ddmm(p.pafPortal.publishedAt.slice(0, 10))}` : 'sin publicar'}`);
  if (p.pafDrive) console.log(`Drive: interna ${p.pafDrive.carpetaInterna || '—'} · resultados ${p.pafDrive.resultados || '—'}`);
  const temas = (p as any).pafTemas || {};
  console.log('\nTemas empezados:', Object.keys(temas).filter((k) => temas[k]?.empezado).join(', ') || 'ninguno');
  console.log('\nEntregas:');
  (p.pafEntregas || []).forEach((e) => console.log(`- [${e.tema || '—'}] ${e.titulo}${e.version ? ` ${e.version}` : ''}: ${e.estado || 'por preparar'}${e.fecha ? ` · ${ddmm(e.fecha)}` : ''}${e.publicada ? ' · la ve' : ''}`));
  console.log('\nBase estratégica:');
  (Object.keys(BASE_DEL_TEMA) as TemaId[]).forEach((t) => {
    const b = BASE_DEL_TEMA[t]!;
    const hecha = (p.pafEntregas || []).find((e) => e.tema === t && entregaHecha(e.estado));
    console.log(`- p. ${b.pagina} (${t}): ${hecha ? `cargada ${ddmm(hecha.fecha)}` : 'pendiente'}`);
  });
  const tareas = p.pafTareas || [];
  console.log(`\nTareas del estudio: ${tareas.filter((t) => t.estado === 'habilitada').length} habilitadas · ${tareas.filter((t) => t.estado === 'enviada').length} tocó "Terminé" · ${tareas.filter((t) => t.estado === 'aprobada').length} completas`);
}

async function entregar(db: Firestore) {
  const [id, tema] = pos;
  if (!id || !tema) { console.error('Uso: entregar <PAF-ID> <tema> [--link URL] [--version v2] [--confirmar]'); process.exit(1); }
  const p = await proyectoPorId(db, id);
  const t = temaPorId(tema as TemaId);
  const lista = p.pafEntregas || [];
  let e: PafDelivery | undefined = lista.find((x) => x.tema === tema && !entregaHecha(x.estado));
  const link = typeof flags.link === 'string' ? flags.link : undefined;
  const version = typeof flags.version === 'string' ? flags.version : undefined;
  if (link && !/^https:\/\//.test(link)) { console.error('El link tiene que empezar con https://'); process.exit(1); }
  const nueva = !e;
  if (!e) {
    const titulo = t?.entregas[0]?.titulo;
    if (!titulo) { console.error(`El tema "${tema}" no tiene entrega en la plantilla y no hay una cargada.`); process.exit(1); }
    e = { id: `e_${Date.now().toString(36)}`, tema: tema as TemaId, titulo, publicada: false, decision: t?.entregas[0]?.decision, canal: 'WhatsApp' };
  }
  const actualizada: PafDelivery = { ...e, estado: 'entregada', fecha: hoy, publicada: true, ...(link ? { enlace: link } : {}), ...(version ? { version } : {}) };
  const entregas = nueva ? [...lista, actualizada] : lista.map((x) => (x.id === e!.id ? actualizada : x));
  const updates = { pafEntregas: entregas, ...conHistorial(p, `Entregado: ${actualizada.titulo}${actualizada.version ? ` ${actualizada.version}` : ''} (subido a Resultados)`), updatedAt: new Date().toISOString() };

  console.log(`${p.pafClienteId} · ${p.clientName}`);
  console.log(`${nueva ? 'Nueva entrega' : 'Entrega'}: ${actualizada.titulo}${actualizada.version ? ` ${actualizada.version}` : ''} → Entregado ${ddmm(hoy)}, visible en el portal${link ? `, link ${link}` : ''}`);
  const base = BASE_DEL_TEMA[tema as TemaId];
  if (base) console.log(`Base: la página ${base.pagina} queda como cargada.`);
  if (!confirmar) { console.log('\n(Vista previa: no se guardó nada. Para guardar, agregá --confirmar.)'); return; }

  await db.collection('projects').doc(p.id).set(limpio(updates), { merge: true });
  console.log('✓ Guardado en la ficha.');
  if (p.pafClienteId && p.pafPortal?.publishedAt) {
    const r = portalFromProject({ ...p, ...updates } as any, await reunionesDe(db, p.id));
    if ('errors' in r) { console.log(`⚠ La ficha se guardó, pero el portal no se actualizó: ${r.errors.join(' ')}`); return; }
    const own = Object.fromEntries(Object.entries(r.doc).filter(([k]) => !(PORTAL_SEPARATE_FIELDS as readonly string[]).includes(k)));
    await db.collection(PAF_PORTAL_COLLECTION).doc(r.doc.clienteId).set(limpio(own), { mergeFields: Object.keys(own) });
    console.log('✓ Portal actualizado.');
  } else console.log('(El portal no está publicado: no se tocó.)');
}

async function embudo(db: Firestore) {
  const month = pos[0] || hoy.slice(0, 7);
  const evSnap = await db.collection('prospect_events').where('date', '>=', `${month}-01`).where('date', '<=', `${month}-31`).get();
  const events = evSnap.docs.map((d) => ({ ...(d.data() as ProspectEvent), id: d.id }));
  // Solo los prospectos de esos eventos (para saber si son Web o PAF)
  const ids = [...new Set(events.map((e) => e.prospectId))];
  const prospects: Prospect[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const refs = ids.slice(i, i + 100).map((x) => db.collection('prospects').doc(x));
    if (refs.length) (await db.getAll(...refs)).forEach((d) => d.exists && prospects.push({ ...(d.data() as Prospect), id: d.id }));
  }
  const projSnap = await db.collection('projects').get();
  const projects = projSnap.docs.map((d) => ({ ...(d.data() as Project), id: d.id }));
  const e = embudoDelMes(events, prospects, projects, month);
  console.log(`Embudo de ${month}`);
  console.log(['', ...PASOS_EMBUDO.map((p) => p.label)].join('\t'));
  (['web', 'paf', 'sin'] as const).forEach((f) => console.log([f === 'sin' ? 'Sin definir' : f.toUpperCase(), ...PASOS_EMBUDO.map((p) => e[f][p.key])].join('\t')));
  console.log(['Total', ...PASOS_EMBUDO.map((p) => e.web[p.key] + e.paf[p.key] + e.sin[p.key])].join('\t'));
}

async function prospecto(db: Firestore) {
  const q = pos.join(' ').trim();
  if (!q) { console.error('Uso: prospecto <texto>'); process.exit(1); }
  const variantes = [...new Set([q, q[0].toUpperCase() + q.slice(1), q.toLowerCase()])];
  const vistos = new Map<string, Prospect>();
  for (const campo of ['studio', 'name']) {
    for (const v of variantes) {
      const s = await db.collection('prospects').where(campo, '>=', v).where(campo, '<=', `${v}\uf8ff`).limit(10).get();
      s.docs.forEach((d) => vistos.set(d.id, { ...(d.data() as Prospect), id: d.id }));
    }
  }
  if (!vistos.size) { console.log('No encontré prospectos que empiecen así.'); return; }
  vistos.forEach((p) => {
    const et = etapaDeProspecto(p);
    console.log(`${p.id} · ${p.studio || p.name}${p.studio ? ` (${p.name})` : ''} · ${p.stage}${p.interes ? ` · ${p.interes.toUpperCase()}` : ''} · ${et.etapa ? `etapa ${et.n} de 9 (${et.hechos}/${et.total})` : et.n === 0 ? 'esperando auditoría' : 'etapas listas'}`);
  });
}

async function venta(db: Firestore) {
  const id = pos[0];
  if (!id) { console.error('Uso: venta <prospectoId> [--interes web|paf] [--tildar id,id] [--carpeta URL] [--confirmar]'); process.exit(1); }
  const ref = db.collection('prospects').doc(id);
  const snap = await ref.get();
  if (!snap.exists) { console.error(`No existe el prospecto ${id}.`); process.exit(3); }
  const p = { ...(snap.data() as Prospect), id };
  const updates: Partial<Prospect> = {};
  if (flags.interes === 'web' || flags.interes === 'paf') updates.interes = flags.interes;
  if (typeof flags.carpeta === 'string') {
    if (!/^https:\/\//.test(flags.carpeta)) { console.error('La carpeta tiene que ser un link https://'); process.exit(1); }
    updates.carpetaUrl = flags.carpeta;
  }
  if (typeof flags.tildar === 'string') {
    const validos = new Set(VENTA_ETAPAS.flatMap((e) => e.checks.map((c) => c.id)));
    const pedidos = flags.tildar.split(',').map((s) => s.trim()).filter(Boolean);
    const malos = pedidos.filter((x) => !validos.has(x));
    if (malos.length) { console.error(`No existen: ${malos.join(', ')}`); process.exit(1); }
    updates.ventaChecks = { ...(p.ventaChecks || {}), ...Object.fromEntries(pedidos.map((x) => [x, true])) };
  }
  const antes = etapaDeProspecto(p);
  const despues = etapaDeProspecto({ ...p, ...updates });
  console.log(`${p.studio || p.name} · ${p.stage}`);
  console.log(`Etapa: ${antes.n} → ${despues.n}${despues.etapa ? ` (${despues.etapa.titulo}: ${despues.hechos}/${despues.total})` : ''}`);
  if (despues.etapa) despues.etapa.checks.forEach((c) => console.log(`  [${({ ...(p.ventaChecks || {}), ...(updates.ventaChecks || {}) } as Record<string, boolean>)[c.id] ? 'x' : ' '}] ${c.id} · ${c.text}`));
  if (!Object.keys(updates).length) return;
  console.log('Cambios:', JSON.stringify(updates));
  if (!confirmar) { console.log('\n(Vista previa: no se guardó nada. Para guardar, agregá --confirmar.)'); return; }
  await ref.set(limpio({ ...updates, updatedAt: new Date().toISOString() }), { merge: true });
  console.log('✓ Guardado.');
}

/** "Esta semana" de Mi escritorio: 3 propuestas, cada una "texto | link | chat" (link y chat opcionales) */
async function semana(db: Firestore) {
  const ref = db.doc(ESCRITORIO_DOC.join('/'));
  const actual = ((await ref.get()).data() || {}) as Partial<EscritorioDoc>;
  if (!pos.length) {
    console.log(`Esta semana${actual.semanaDel ? ` (del ${ddmm(actual.semanaDel)}, la escribió ${actual.semanaDe || '—'})` : ''}:`);
    (actual.semana || []).forEach((p, i) => console.log(`${i + 1}. [${p.hecho ? 'x' : ' '}] ${p.texto}${p.link ? ` · ${p.link}` : ''}${p.chat ? ` · chat ${p.chat}` : ''}`));
    if (!actual.semana?.length) console.log('(vacía)');
    return;
  }
  if (pos.length > 3) { console.error('Máximo 3 propuestas.'); process.exit(1); }
  const nuevas = limpiarSemana(pos.map((raw, i) => {
    const [texto, link, chat] = raw.split('|').map((x) => x.trim());
    return { id: `s${Date.now().toString(36)}${i}`, texto: texto || '', ...(link ? { link } : {}), ...(chat ? { chat } : {}) };
  }));
  const lunes = lunesDe(new Date(`${hoy}T12:00:00`));
  console.log(`Nueva semana del ${ddmm(lunes)}:`);
  nuevas.forEach((p, i) => console.log(`${i + 1}. ${p.texto}${p.link ? ` · ${p.link}` : ' (sin link o link no https)'}${p.chat ? ` · chat ${p.chat}` : ''}`));
  if (!confirmar) { console.log('\n(Vista previa: no se guardó nada. Para guardar, agregá --confirmar.)'); return; }
  await ref.set(limpio({ semana: nuevas, semanaDel: lunes, semanaDe: 'Revisión del viernes', actualizado: new Date().toISOString() }), { merge: true });
  console.log('✓ Guardado en Mi escritorio.');
}

// ---------- manejar un cliente desde su chat (06/12/2026) ----------
const CRM_URL_ARCHIVO = 'C:\\CERO_EMPRESA\\04_SISTEMAS\\accesos_aplicaciones\\crm-url.txt';
const portalUrl = () => {
  const base = (process.env.CRM_URL || (existsSync(CRM_URL_ARCHIVO) ? readFileSync(CRM_URL_ARCHIVO, 'utf8') : '')).trim().replace(/\/+$/, '');
  return base ? `${base}/portal` : 'tu portal (el link de siempre)';
};
const nuevoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const ctxBase = (extra: Partial<A.Ctx> = {}): A.Ctx => ({ hoy, ahora: new Date().toISOString(), newId: nuevoId, ...extra });
const txt = (k: string) => (typeof flags[k] === 'string' ? (flags[k] as string) : undefined);
const vistaPrevia = () => console.log('\n(Vista previa: no se guardó nada. Para guardar, agregá --confirmar.)');

async function biblioteca_(db: Firestore): Promise<Recurso[]> {
  const snap = await db.collection(BIBLIOTECA_COLLECTION).get();
  return snap.docs.map((d) => ({ ...(d.data() as Recurso), id: d.id }));
}

async function acuerdoDe(db: Firestore, p: Project) {
  const snap = await db.collection('incomes').where('projectId', '==', p.id).get();
  return resolveProjectAgreement(p, snap.docs.map((d) => ({ ...(d.data() as any), id: d.id })));
}

/** Guarda en la ficha (con historial) y, si el portal está publicado, lo republica */
async function guardar(db: Firestore, p: Project, r: A.Resultado, meetings?: any[]) {
  console.log(`${p.pafClienteId} · ${p.clientName}`);
  r.lineas.forEach((l) => console.log(`- ${l}`));
  if (r.whatsapp) console.log(`\nMensaje para WhatsApp (lo manda Juan):\n${r.whatsapp}${p.clientPhone ? `\nAbrir: https://wa.me/${whatsappDigits(p.clientPhone)}?text=${encodeURIComponent(r.whatsapp)}` : ''}\n`);
  if (!confirmar) return vistaPrevia();
  const tieneCambios = Object.keys(r.updates).length > 0;
  const updates = tieneCambios ? { ...r.updates, ...(r.nota ? conHistorial(p, r.nota) : {}), updatedAt: new Date().toISOString() } : null;
  if (updates) await db.collection('projects').doc(p.id).set(limpio(updates), { merge: true });
  if (r.reunion) await db.collection('meetings').doc(r.reunion.id).set(limpio(r.reunion.cambios), { merge: true });
  console.log('✓ Guardado.');
  if (updates && p.pafClienteId && p.pafPortal?.publishedAt) {
    const res = portalFromProject({ ...p, ...updates } as any, meetings || await reunionesDe(db, p.id));
    if ('errors' in res) { console.log(`⚠ El portal no se actualizó: ${res.errors.join(' ')}`); return; }
    const own = Object.fromEntries(Object.entries(res.doc).filter(([k]) => !(PORTAL_SEPARATE_FIELDS as readonly string[]).includes(k)));
    await db.collection(PAF_PORTAL_COLLECTION).doc(res.doc.clienteId).set(limpio(own), { mergeFields: Object.keys(own) });
    console.log('✓ Su portal ya lo muestra.');
  }
}

const usar = (u: string): never => { console.error(`Uso: ${u}`); process.exit(1); };

async function hoyCmd(db: Firestore) {
  const snap = await db.collection('projects').where('pafClienteId', '>=', 'PAF-').where('pafClienteId', '<=', 'PAF-\uf8ff').get();
  const ps = snap.docs.map((d) => ({ ...(d.data() as Project), id: d.id })).filter((p) => !p.archived && !p.ejemplo && !/PRUEBA|EJEMPLO/.test(p.pafClienteId || ''));
  const desde = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
  const ms = (await db.collection('meetings').where('date', '>=', desde).get()).docs.map((d) => ({ ...(d.data() as any), id: d.id }));
  if (!ps.length) return console.log('No hay clientes PAF activos.');
  ps.forEach((p) => { console.log(''); A.tablero(p, ctxBase({ meetings: ms })).forEach((l) => console.log(l)); });
}

async function clienteCmd(db: Firestore) {
  const p = await proyectoPorId(db, pos[0] || usar('cliente <ID>'));
  const [meetings, agreement] = await Promise.all([reunionesDe(db, p.id), acuerdoDe(db, p)]);
  A.tablero(p, ctxBase({ meetings, agreement })).forEach((l) => console.log(l));
}

async function tareasCmd(db: Firestore) {
  const p = await proyectoPorId(db, pos[0] || usar('tareas <ID> [--todas]'));
  console.log(`${p.pafClienteId} · ${p.clientName}`);
  A.listarTareas(p, hoy, flags.todas === true).forEach((l) => console.log(l));
}

async function tareaCmd(db: Firestore) {
  const [id, ref, accion, arg] = pos;
  if (!id || !ref) usar('tarea <ID> nueva "Título" [--fecha AAAA-MM-DD] [--detalle ..] [--link ..] [--para-que ..] [--quien cm|cero] [--archivos] [--mandar]  |  tarea <ID> <#n|título> mandar|aprobar [canal]|reabrir "motivo"|deshacer|sacar|fecha AAAA-MM-DD|primero|titulo "..."|link URL|borrar');
  const p = await proyectoPorId(db, id);
  const r = ref === 'nueva'
    ? A.tareaNueva(p, { titulo: accion || '', detalle: txt('detalle'), fecha: txt('fecha'), link: txt('link'), tema: txt('tema'), paraQue: txt('para-que'), responsable: txt('quien'), mandar: flags.mandar === true, archivos: flags.archivos === true }, ctxBase())
    : A.tareaAccion(p, ref, (accion || usar('tarea <ID> <#n> <acción>')) as A.AccionTarea, arg, ctxBase());
  await guardar(db, p, r);
}

async function caminoCmd(db: Firestore) {
  const p = await proyectoPorId(db, pos[0] || usar('camino <ID>'));
  A.verCamino(p).forEach((l) => console.log(l));
}

async function pasoCmd(db: Firestore) {
  const [id, paso, estado] = pos;
  if (!id || !paso) usar('paso <ID> siguiente  |  paso <ID> <paso> hecho|ahora|despues|no');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, A.pasoCambio(p, paso, estado || ''));
}

async function pedidosCmd(db: Firestore) {
  const p = await proyectoPorId(db, pos[0] || usar('pedidos <ID>'));
  A.listarPedidos(p, ctxBase({ biblio: await biblioteca_(db) })).forEach((l) => console.log(l));
}

async function pedidoCmd(db: Firestore) {
  const [id, ref, accion] = pos;
  if (!id || !ref || !['mandar', 'sacar'].includes(accion || '')) usar('pedido <ID> <pN|título> mandar|sacar');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, A.pedidoAccion(p, ref, accion as 'mandar' | 'sacar', ctxBase({ biblio: await biblioteca_(db) })));
}

async function bibliotecaCmd(db: Firestore) {
  if (pos[0] === 'nuevo') {
    const [, titulo, url] = pos;
    if (!titulo || !url) usar('biblioteca nuevo "Título" https://… [--etapa P|A|F|General] [--hito 1-5] [--descripcion ..] [--texto-portal ..] [--origen Cliente]');
    const r = A.recursoNuevo({ titulo, url, etapa: txt('etapa'), hito: Number(txt('hito')) || undefined, descripcion: txt('descripcion'), textoPortal: txt('texto-portal'), origen: txt('origen'), area: txt('area') }, ctxBase());
    r.lineas.forEach((l) => console.log(`- ${l}`));
    if (!confirmar) return vistaPrevia();
    const { id, ...data } = r.recurso!;
    await db.collection(BIBLIOTECA_COLLECTION).doc(id).set(limpio(data), { merge: true });
    return console.log(`✓ Cargado (${id}). Para dárselo a un cliente: recurso <ID> ${id} ver|completar`);
  }
  const q = pos.join(' ').toLowerCase();
  const items = (await biblioteca_(db)).filter((r) => r.estado !== 'archivado' && (!q || `${r.titulo} ${r.descripcion || ''}`.toLowerCase().includes(q)));
  items.sort((a, b) => a.etapa.localeCompare(b.etapa) || (a.hito || 9) - (b.hito || 9)).forEach((r) => console.log(`${r.id} · ${r.titulo} · ${r.etapa}${r.hito ? `${r.hito}` : ''} · ${r.estado}`));
  if (!items.length) console.log('Nada en la Biblioteca con eso.');
}

async function recursoCmd(db: Firestore) {
  const [id, ref, modo] = pos;
  if (!id || !ref || !['ver', 'completar'].includes(modo || '')) usar('recurso <ID> <recursoId|título> ver|completar [--fecha AAAA-MM-DD] [--grupo "Título"]  (si ya lo tenía así, se lo saca)');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, A.darRecurso(p, ref, modo as 'ver' | 'completar', ctxBase({ biblio: await biblioteca_(db) }), { fecha: txt('fecha'), grupo: txt('grupo') }));
}

async function avisoCmd(db: Firestore) {
  const [id, texto, ref] = pos;
  if (!id || !texto) usar('aviso <ID> "texto" [--titulo ..] [--link ..] [--fijar]  |  aviso <ID> sacar [avisoId]');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, texto === 'sacar' ? A.avisoSacar(p, ref || '') : A.avisoNuevo(p, texto, { titulo: txt('titulo'), link: txt('link'), fijar: flags.fijar === true }, ctxBase()));
}

async function bloqueCmd(db: Firestore) {
  const [id, accion, titulo] = pos;
  if (!id || !['nuevo', 'sacar'].includes(accion || '') || !titulo) usar('bloque <ID> nuevo "Título" [--link ..] [--texto ..] [--grupo ..]  |  bloque <ID> sacar <título>');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, accion === 'nuevo' ? A.bloqueNuevo(p, { titulo, url: txt('link'), texto: txt('texto'), grupo: txt('grupo') }, ctxBase()) : A.bloqueSacar(p, titulo));
}

async function accesosCmd(db: Firestore) {
  const [id] = pos;
  if (!id) usar('accesos <ID>');
  const p = await proyectoPorId(db, id);
  console.log(`${p.pafClienteId} · ${p.clientName} · accesos (los ${A.ACCESOS_ARRIBA} primeros van en "A un toque")`);
  A.listarAccesos(p).forEach((l) => console.log(l));
}

async function accesoCmd(db: Firestore) {
  const [id, accion, ref] = pos;
  if (!id || !['nuevo', 'sacar', 'primero'].includes(accion || '') || !ref) usar('acceso <ID> nuevo "Nombre" --link URL [--primero]  |  acceso <ID> sacar|primero <#n|nombre>');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, accion === 'nuevo' ? A.accesoNuevo(p, ref, txt('link') || '', { primero: flags.primero === true }, ctxBase()) : accion === 'sacar' ? A.accesoSacar(p, ref) : A.accesoPrimero(p, ref));
}

async function reporteCmd(db: Firestore) {
  const [id] = pos;
  if (!id) usar('reporte <ID> --hicimos ".." [--aprobaste ..] [--falta ..] [--viene ..] [--numeros ..] [--desde AAAA-MM-DD] [--hasta AAAA-MM-DD]');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, A.reporteNuevo(p, { hicimos: txt('hicimos') || '', aprobaste: txt('aprobaste'), falta: txt('falta'), viene: txt('viene'), numeros: txt('numeros'), desde: txt('desde'), hasta: txt('hasta') }, ctxBase(), portalUrl()));
}

async function reunionCmd(db: Firestore) {
  const [id, accion, fecha] = pos;
  if (!id || accion !== 'nueva' || !fecha) usar('reunion <ID> nueva AAAA-MM-DD [--hora HH:MM] [--objetivo ..] [--preparar ..] [--cm] [--horas 1.5]');
  const p = await proyectoPorId(db, id);
  const { meeting, lineas } = A.reunionNueva(p, { fecha, hora: txt('hora'), objetivo: txt('objetivo'), preparar: txt('preparar'), conCM: flags.cm === true, duracion: Number(txt('horas')) || undefined }, ctxBase());
  console.log(`${p.pafClienteId} · ${p.clientName}`);
  lineas.forEach((l) => console.log(`- ${l}`));
  if (!confirmar) return vistaPrevia();
  const { id: mid, ...data } = meeting;
  await db.collection('meetings').doc(mid).set(limpio(data));
  console.log(`✓ Reunión cargada (${mid}).`);
  if (p.pafPortal?.publishedAt) await guardar(db, p, { updates: { updatedAt: new Date().toISOString() } as any, lineas: ['Actualizo su portal con la reunión.'], nota: `Reunión agendada: ${ddmm(fecha)}` });
}

async function acuerdosCmd(db: Firestore) {
  const [id, texto] = pos;
  if (!id || !texto) usar('acuerdos <ID> "lo que acordamos" [--sigue "próximos pasos"] [--fecha AAAA-MM-DD] [--privado]');
  const p = await proyectoPorId(db, id);
  const meetings = await reunionesDe(db, p.id);
  const dia = txt('fecha') || hoy;
  const reunion = meetings.find((m: any) => m.date === dia);
  await guardar(db, p, A.acuerdo(p, { fecha: dia, acuerdos: texto, proximos: txt('sigue'), publicar: flags.privado !== true, reunionId: reunion?.id }, ctxBase()), meetings);
}

async function pausaCmd(db: Firestore) {
  const p = await proyectoPorId(db, pos[0] || usar('pausa <ID> [--hasta AAAA-MM-DD]'));
  await guardar(db, p, A.pausar(p, txt('hasta'), ctxBase()));
}

async function reanudarCmd(db: Firestore) {
  const p = await proyectoPorId(db, pos[0] || usar('reanudar <ID>'));
  await guardar(db, p, A.reanudar(p));
}

async function arranqueCmd(db: Firestore) {
  const [id, fecha] = pos;
  if (!id || !fecha) usar('arranque <ID> AAAA-MM-DD [--correr-cuotas]');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, A.arranque(p, fecha, flags['correr-cuotas'] === true, ctxBase({ agreement: await acuerdoDe(db, p) })));
}

async function cuotaCmd(db: Firestore) {
  const [id, fecha] = pos;
  if (!id || !fecha) usar('cuota <ID> AAAA-MM-DD [--sola]   (mueve la próxima cuota sin cobrar; sin --sola corre también las siguientes)');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, A.moverCuota(fecha, flags.sola === true, ctxBase({ agreement: await acuerdoDe(db, p) })));
}

async function whatsappCmd(db: Firestore) {
  const p = await proyectoPorId(db, pos[0] || usar('whatsapp <ID>'));
  const texto = A.recordatorio(p, portalUrl());
  if (!texto) return console.log('No tiene nada pendiente para recordarle.');
  console.log(texto);
  if (p.clientPhone) console.log(`\nAbrir en WhatsApp: https://wa.me/${whatsappDigits(p.clientPhone)}?text=${encodeURIComponent(texto)}`);
}

async function notaCmd(db: Firestore) {
  const [id, texto] = pos;
  if (!id || !texto) usar('nota <ID> "texto"');
  const p = await proyectoPorId(db, id);
  await guardar(db, p, { updates: conHistorial(p, texto), lineas: [`Nota en su historial: ${texto}`], nota: '' });
}

const COMANDOS: Record<string, (db: Firestore) => Promise<void>> = {
  hoy: hoyCmd, cliente: clienteCmd, ficha: cliente, tareas: tareasCmd, tarea: tareaCmd, camino: caminoCmd, paso: pasoCmd,
  pedidos: pedidosCmd, pedido: pedidoCmd, biblioteca: bibliotecaCmd, recurso: recursoCmd, aviso: avisoCmd, bloque: bloqueCmd, accesos: accesosCmd, acceso: accesoCmd, reporte: reporteCmd,
  reunion: reunionCmd, acuerdos: acuerdosCmd, pausa: pausaCmd, reanudar: reanudarCmd, arranque: arranqueCmd, cuota: cuotaCmd,
  whatsapp: whatsappCmd, nota: notaCmd, entregar, embudo, prospecto, venta, semana,
};
const fn = COMANDOS[comando || ''];
if (!fn) {
  console.log(`Comandos: ${Object.keys(COMANDOS).join(', ')} (detalle en el encabezado de scripts/claude-crm.ts)`);
  process.exit(comando ? 1 : 0);
}
fn(conectar()).then(() => process.exit(0)).catch((err) => {
  const msg = String(err?.message || err);
  if (err instanceof A.ErrorPuente) { console.error(msg); process.exit(2); }
  console.error(
    /RESOURCE_EXHAUSTED|Quota/i.test(msg) ? 'Se terminó el cupo diario gratis de Firestore. Vuelve a las ~5 de la mañana.'
      : /default credentials|invalid_grant|reauth/i.test(msg) ? 'No hay sesión de Google para el puente. Juan tiene que correr una vez: gcloud auth application-default login'
        : `Error: ${msg}`
  );
  process.exit(1);
});
