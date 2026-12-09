/**
 * Lo que Claude puede hacer con un cliente desde el chat (puente scripts/claude-crm.ts).
 * Funciones puras: reciben el proyecto y devuelven qué cambia y cómo contarlo en pocas líneas.
 * Usan las mismas piezas que el panel, así el resultado es igual a tocar los botones.
 */
import type { AgendaMeeting, BillingAgreement, Project } from '../types';
import {
  approveTask, deshacerAprobacion, reopenTask, safeHttpsUrl, draftAccesos, normalizeLinkInput, defaultAccessName, ACCESOS_ARRIBA, esDrive,
  type PafAccess, type PafAnnouncement, type PafMeetingSummary, type PafTask,
} from '../portal/model';
import { PASOS_CAMINO, avanzarCamino, estadosDelCamino, habilitarRecurso, pasoAhora, pasoPorId, ponerEstado, ESTADO_PASO_LABEL, type EstadoPaso, type ModoHabilitar } from '../portal/camino';
import { pedidosDelPaso, mandarPedido, sacarPedido, avisoPedido, ESTADO_PEDIDO_LABEL, estadoDeTarea, type Pedido } from '../portal/pedidos';
import { tipoDeLink, type PafBloque } from '../portal/bloques';
import { inicioPrograma, semanaDelPrograma } from '../portal/presenciaAuto';
import { saludCliente } from '../portal/salud';
import { cambiarArranque, conPlazo, correrCuotas, cuotasSinCobrar, diasEntre, sumarDias } from '../portal/fechas';
import type { Recurso } from '../biblioteca/model';

export interface Ctx {
  hoy: string; // YYYY-MM-DD
  ahora: string; // ISO
  newId: () => string;
  biblio?: Recurso[];
  meetings?: AgendaMeeting[];
  agreement?: BillingAgreement | null;
}

export interface Resultado {
  updates: Partial<Project>;
  /** Qué va a cambiar, en palabras */
  lineas: string[];
  /** Línea para el historial del cliente */
  nota: string;
  /** Mensaje de WhatsApp sugerido (lo manda Juan) */
  whatsapp?: string;
  /** Escrituras fuera del proyecto */
  reunion?: { id: string; cambios: Record<string, unknown> };
  recurso?: Recurso;
}

export class ErrorPuente extends Error {}
const falla = (msg: string): never => { throw new ErrorPuente(msg); };
const ddmm = (d?: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '—');
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fecha = (s?: string) => (s && RE_FECHA.test(s) ? s : s ? falla(`"${s}" no es una fecha (usá AAAA-MM-DD).`) : undefined);
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// ---------- tareas ----------

/** "#3", "3", el id o parte del título */
export function buscarTarea(p: Pick<Project, 'pafTareas'>, ref: string): PafTask {
  const tareas = p.pafTareas || [];
  const n = Number(ref.replace(/^#/, ''));
  if (Number.isInteger(n) && n >= 1 && n <= tareas.length) return tareas[n - 1];
  const porId = tareas.find((t) => t.id === ref);
  if (porId) return porId;
  const coinciden = tareas.filter((t) => norm(t.titulo).includes(norm(ref)));
  if (coinciden.length === 1) return coinciden[0];
  return falla(coinciden.length ? `"${ref}" coincide con ${coinciden.length} tareas: usá el número.` : `No encontré la tarea "${ref}".`);
}

const ESTADO_CORTO: Record<PafTask['estado'], string> = { borrador: 'sin mandar', habilitada: 'la tiene', enviada: 'DICE QUE TERMINÓ', aprobada: 'lista' };

export function listarTareas(p: Pick<Project, 'pafTareas'>, hoy: string, todas = false): string[] {
  const tareas = p.pafTareas || [];
  const lineas = tareas
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => todas || t.estado !== 'aprobada')
    .map(({ t, i }) => {
      const quien = t.responsable && t.responsable !== 'estudio' ? ` [${t.responsable === 'cm' ? 'CM' : 'nuestra'}]` : '';
      const atrasada = t.estado === 'habilitada' && t.fecha && t.fecha < hoy ? ' ATRASADA' : '';
      return `#${i + 1} ${t.titulo}${quien} · ${ESTADO_CORTO[t.estado]}${t.fecha ? ` · ${ddmm(t.fecha)}` : ''}${atrasada}${t.prioritaria ? ' · ★' : ''}`;
    });
  const listas = tareas.filter((t) => t.estado === 'aprobada').length;
  if (!todas && listas) lineas.push(`(+${listas} listas; "tareas --todas" para verlas)`);
  return lineas.length ? lineas : ['Sin tareas.'];
}

export function tareaNueva(
  p: Pick<Project, 'pafTareas'>,
  d: { titulo: string; detalle?: string; fecha?: string; link?: string; tema?: string; paraQue?: string; responsable?: string; mandar?: boolean; archivos?: boolean },
  ctx: Ctx,
): Resultado {
  const titulo = d.titulo.trim();
  if (!titulo) falla('Falta el título de la tarea.');
  const link = d.link ? safeHttpsUrl(d.link) || falla('El link tiene que empezar con https://') : undefined;
  const responsable = d.responsable === 'cm' || d.responsable === 'cero' ? d.responsable : undefined;
  const t0: PafTask = {
    id: ctx.newId(), titulo, estado: d.mandar && !responsable ? 'habilitada' : 'borrador',
    ...(d.mandar && !responsable ? { habilitadaEn: ctx.ahora } : {}),
    ...(d.detalle ? { detalle: d.detalle } : {}), ...(fecha(d.fecha) ? { fecha: d.fecha } : {}),
    ...(link ? { link } : {}), ...(d.tema ? { tema: d.tema as PafTask['tema'] } : {}),
    ...(d.paraQue ? { paraQue: d.paraQue } : {}), ...(responsable ? { responsable } : {}),
    ...(d.archivos ? { pideArchivos: true } : {}),
  };
  // Mandada sin fecha: plazo de una semana, para que no quede sin seguimiento
  const t = t0.estado === 'habilitada' ? conPlazo(t0, ctx.hoy) : t0;
  const visible = t.estado === 'habilitada';
  return {
    updates: { pafTareas: [...(p.pafTareas || []), t] },
    lineas: [`Tarea nueva: «${titulo}»${t.fecha ? ` para el ${ddmm(t.fecha)}` : ''}${responsable ? ` (la hace ${responsable === 'cm' ? 'la CM' : '.CERO'}, no la ve el estudio)` : visible ? ' → visible en su portal' : ' → oculta (para mandarla: tarea <ID> <n> mandar)'}`],
    nota: `Tarea nueva${visible ? ' (mandada)' : ''}: ${titulo}`,
  };
}

export type AccionTarea = 'mandar' | 'aprobar' | 'reabrir' | 'deshacer' | 'sacar' | 'fecha' | 'primero' | 'borrar' | 'titulo' | 'link';

export function tareaAccion(p: Pick<Project, 'pafTareas' | 'clientName'>, ref: string, accion: AccionTarea, arg: string | undefined, ctx: Ctx): Resultado {
  const t = buscarTarea(p, ref);
  const tareas = p.pafTareas || [];
  const reemplazar = (nueva: PafTask) => tareas.map((x) => (x.id === t.id ? nueva : x));
  let lista: PafTask[];
  let que: string;
  switch (accion) {
    case 'mandar': {
      if (t.estado !== 'borrador') falla(`«${t.titulo}» ya la tiene (${ESTADO_CORTO[t.estado]}).`);
      const { motivo: _m, ...rest } = t;
      const nueva = conPlazo({ ...rest, estado: 'habilitada' as const, habilitadaEn: ctx.ahora }, ctx.hoy);
      lista = reemplazar(nueva);
      que = `mandada a su portal${!t.fecha && nueva.fecha ? ` (sin fecha: le pongo el ${ddmm(nueva.fecha)}; cambiala con "fecha")` : ''}`;
      break;
    }
    case 'aprobar':
      if (t.estado === 'aprobada') falla(`«${t.titulo}» ya está lista.`);
      lista = reemplazar(approveTask(t, arg || (t.avisoEn ? 'Portal' : 'WhatsApp'), ctx.ahora));
      que = `aprobada (${arg || (t.avisoEn ? 'Portal' : 'WhatsApp')})${t.estado !== 'enviada' ? ' — ojo: el estudio no había tocado "Terminé"' : ''}`;
      break;
    case 'reabrir':
      if (!arg?.trim()) falla('Para pedir ajustes hace falta el motivo (lo ve el estudio).');
      lista = reemplazar(reopenTask(t, arg!, ctx.ahora));
      que = `vuelve a estar en su portal con ajustes: "${arg!.trim().slice(0, 140)}"`;
      break;
    case 'deshacer':
      if (t.estado !== 'aprobada') falla(`«${t.titulo}» no está aprobada.`);
      lista = reemplazar(deshacerAprobacion(t));
      que = 'se le vuelve a mostrar como estaba (sin "ajustes")';
      break;
    case 'sacar':
      lista = reemplazar({ ...t, estado: 'borrador' });
      que = 'oculta: ya no la ve';
      break;
    case 'fecha':
      lista = reemplazar(arg && arg !== '-' ? { ...t, fecha: fecha(arg)! } : (({ fecha: _f, ...rest }) => rest)(t));
      que = arg && arg !== '-' ? `fecha ${ddmm(arg)}` : 'sin fecha';
      break;
    case 'primero':
      lista = tareas.map((x) => (x.id === t.id ? { ...x, prioritaria: true } : (({ prioritaria: _p, ...rest }) => rest)(x)));
      que = 'va primero en su portal';
      break;
    case 'titulo':
      if (!arg?.trim()) falla('Falta el título nuevo.');
      lista = reemplazar({ ...t, titulo: arg!.trim() });
      que = `ahora se llama «${arg!.trim()}»`;
      break;
    case 'link': {
      const url = safeHttpsUrl(arg || '') || falla('El link tiene que empezar con https://');
      lista = reemplazar({ ...t, link: url });
      que = `link ${url}`;
      break;
    }
    case 'borrar':
      lista = tareas.filter((x) => x.id !== t.id);
      que = 'borrada';
      break;
    default:
      return falla(`No conozco "${accion}". Opciones: mandar, aprobar, reabrir, deshacer, sacar, fecha, primero, titulo, link, borrar.`);
  }
  return { updates: { pafTareas: lista }, lineas: [`«${t.titulo}»: ${que}.`], nota: `Tarea «${t.titulo}»: ${que}` };
}

// ---------- camino y pedidos del paso ----------

export function verCamino(p: Project): string[] {
  const e = estadosDelCamino(p);
  return PASOS_CAMINO.filter((x) => e[x.id] !== 'no').map((x) => `${e[x.id] === 'ahora' ? '▶' : e[x.id] === 'hecho' ? '✓' : '·'} ${x.n}. ${x.titulo} (${x.id})${e[x.id] === 'ahora' ? ` — listo cuando: ${x.listo}` : ''}`);
}

export function pasoCambio(p: Project, pasoId: string, estado: string): Resultado {
  if (pasoId === 'siguiente') {
    const actual = pasoAhora(p);
    const { camino, siguiente } = avanzarCamino(p);
    if (!actual) falla('No hay paso en "Ahora".');
    return { updates: { pafCamino: camino }, lineas: [`«${actual!.titulo}» queda hecho${siguiente ? `; ahora: «${siguiente.titulo}»` : ''}.`], nota: `Camino: ${actual!.titulo} hecho${siguiente ? `, ahora ${siguiente.titulo}` : ''}` };
  }
  const paso = pasoPorId(pasoId) || falla(`No existe el paso "${pasoId}". Pasos: ${PASOS_CAMINO.map((x) => x.id).join(', ')}.`);
  const est = ({ hecho: 'hecho', ahora: 'ahora', despues: 'despues', después: 'despues', no: 'no', 'no-va': 'no' } as Record<string, EstadoPaso>)[estado] || falla('Estado: hecho, ahora, despues o no.');
  return { updates: { pafCamino: ponerEstado(p, paso.id, est) }, lineas: [`«${paso.titulo}» → ${ESTADO_PASO_LABEL[est]}.`], nota: `Camino: ${paso.titulo} → ${ESTADO_PASO_LABEL[est]}` };
}

export function pedidosAhora(p: Project, ctx: Ctx): { paso: ReturnType<typeof pasoAhora>; pedidos: Pedido[] } {
  const paso = pasoAhora(p);
  return { paso, pedidos: paso ? pedidosDelPaso(p, paso, ctx.biblio || [], ctx.hoy, true) : [] };
}

export function listarPedidos(p: Project, ctx: Ctx): string[] {
  const { paso, pedidos } = pedidosAhora(p, ctx);
  if (!paso) return ['No hay paso en "Ahora".'];
  return [`Paso ahora: ${paso.n}. ${paso.titulo}`, ...pedidos.map((x, i) => `p${i + 1} ${x.titulo} · ${ESTADO_PEDIDO_LABEL[x.estado]}${x.atrasada ? ' ATRASADA' : ''}${x.origen === 'biblioteca' ? ` · Biblioteca (${x.modo === 'ver' ? 'para ver' : 'para completar'})` : ''}`)];
}

export function pedidoAccion(p: Project, ref: string, accion: 'mandar' | 'sacar', ctx: Ctx): Resultado {
  const { paso, pedidos } = pedidosAhora(p, ctx);
  const i = Number(ref.replace(/^p/i, '')) - 1;
  const pedido = pedidos[i] || pedidos.find((x) => norm(x.titulo).includes(norm(ref))) || falla(`No encontré el pedido "${ref}" en el paso de ahora.`);
  const updates = accion === 'mandar'
    ? mandarPedido(p, pedido, paso!, { ahora: ctx.ahora, hoy: ctx.hoy, newId: ctx.newId })
    : sacarPedido(p, pedido, { ahora: ctx.ahora, newId: ctx.newId });
  if (!Object.keys(updates).length) falla(`«${pedido.titulo}» no cambia (${ESTADO_PEDIDO_LABEL[pedido.estado]}).`);
  return { updates: updates as Partial<Project>, lineas: [`«${pedido.titulo}»: ${accion === 'mandar' ? 'se lo mandás' : 'se lo sacás'}.`], nota: `${accion === 'mandar' ? 'Mandado' : 'Sacado'}: ${pedido.titulo}` };
}

// ---------- biblioteca ----------

export function buscarRecurso(biblio: Recurso[], ref: string): Recurso {
  const r = biblio.find((x) => x.id === ref);
  if (r) return r;
  const c = biblio.filter((x) => x.estado !== 'archivado' && norm(x.titulo).includes(norm(ref)));
  if (c.length === 1) return c[0];
  return falla(c.length ? `"${ref}" coincide con ${c.length} recursos: ${c.slice(0, 5).map((x) => `${x.titulo} (${x.id})`).join('; ')}` : `No encontré "${ref}" en la Biblioteca.`);
}

export function darRecurso(p: Project, ref: string, modo: ModoHabilitar, ctx: Ctx, opts: { fecha?: string; grupo?: string } = {}): Resultado {
  const r = buscarRecurso(ctx.biblio || [], ref);
  const updates = habilitarRecurso(p, r, modo, { id: ctx.newId(), ahora: ctx.ahora, fecha: fecha(opts.fecha), grupo: opts.grupo || (modo === 'ver' ? 'Para vos' : undefined), tema: pasoAhora(p)?.tema });
  const loTenia = (p.pafBloques || []).some((b) => b.recursoId === r.id && b.visible) || (p.pafTareas || []).some((t) => t.recursoId === r.id && t.estado === 'habilitada');
  const quita = loTenia && !(updates.pafTareas?.some((t) => t.recursoId === r.id && t.estado === 'habilitada') || updates.pafBloques?.some((b) => b.recursoId === r.id));
  return {
    updates: updates as Partial<Project>,
    lineas: [quita ? `«${r.titulo}»: se lo sacás de su portal (ya lo tenía así).` : `«${r.titulo}» → su portal, ${modo === 'ver' ? 'para ver' : 'como tarea para completar'}.`],
    nota: `${quita ? 'Sacado' : 'Habilitado'} de la Biblioteca: ${r.titulo}${quita ? '' : ` (${modo === 'ver' ? 'para ver' : 'para completar'})`}`,
  };
}

export function recursoNuevo(d: { titulo: string; url: string; descripcion?: string; etapa?: string; hito?: number; area?: string; textoPortal?: string; origen?: string }, ctx: Ctx): Resultado {
  const url = safeHttpsUrl(d.url) || falla('El link tiene que empezar con https://');
  if (!d.titulo.trim()) falla('Falta el título.');
  const etapa = (['P', 'A', 'F', 'General'].includes(d.etapa || '') ? d.etapa : 'P') as Recurso['etapa'];
  const recurso: Recurso = {
    id: `r_${ctx.newId()}`, titulo: d.titulo.trim(), url, area: (d.area as Recurso['area']) || 'Clientes', etapa, estado: 'borrador', creadoEn: ctx.ahora,
    ...(d.descripcion ? { descripcion: d.descripcion } : {}), ...(etapa === 'P' && d.hito ? { hito: d.hito } : {}),
    ...(d.textoPortal ? { textoPortal: d.textoPortal } : {}), ...(d.origen ? { origen: d.origen } : {}),
  };
  return { updates: {}, recurso, lineas: [`Recurso nuevo en la Biblioteca: «${recurso.titulo}» (${etapa}${recurso.hito ? `, hito ${recurso.hito}` : ''}, borrador) → ${url}`], nota: '' };
}

// ---------- portal: avisos, bloques, pausa ----------

export function avisoNuevo(p: Project, texto: string, opts: { titulo?: string; link?: string; fijar?: boolean }, ctx: Ctx): Resultado {
  if (!texto.trim()) falla('Falta el texto del aviso.');
  const link = opts.link ? safeHttpsUrl(opts.link) || falla('El link tiene que empezar con https://') : undefined;
  const lista = (p.pafAnuncios || []).map((a) => (opts.fijar ? { ...a, fijado: false } : a));
  const a: PafAnnouncement = { id: ctx.newId(), texto: texto.trim(), publicado: true, creadoEn: ctx.ahora, ...(opts.titulo ? { titulo: opts.titulo } : {}), ...(link ? { link } : {}), ...(opts.fijar ? { fijado: true } : {}) };
  return { updates: { pafAnuncios: [...lista, a] }, lineas: [`Aviso en su portal${opts.fijar ? ' (fijado arriba)' : ''}: "${a.texto.slice(0, 80)}"`], nota: `Aviso${opts.fijar ? ' fijado' : ''}: ${a.texto.slice(0, 80)}` };
}

export function avisoSacar(p: Project, ref: string): Resultado {
  const lista = p.pafAnuncios || [];
  const a = lista.find((x) => x.id === ref) || lista.filter((x) => x.publicado).slice(-1)[0];
  if (!a) falla('No hay avisos publicados.');
  return { updates: { pafAnuncios: lista.map((x) => (x.id === a!.id ? { ...x, publicado: false, fijado: false } : x)) }, lineas: [`Se saca el aviso "${a!.texto.slice(0, 60)}".`], nota: `Aviso sacado: ${a!.texto.slice(0, 60)}` };
}

export function bloqueNuevo(p: Project, d: { titulo: string; url?: string; texto?: string; grupo?: string }, ctx: Ctx): Resultado {
  if (!d.titulo.trim()) falla('Falta el título del bloque.');
  const url = d.url ? safeHttpsUrl(d.url) || falla('El link tiene que empezar con https://') : undefined;
  if (!url && !d.texto) falla('Un bloque necesita un link (--link) o un texto (--texto).');
  const b: PafBloque = { id: ctx.newId(), tipo: url ? tipoDeLink(url) : 'texto', titulo: d.titulo.trim(), visible: true, creadoEn: ctx.ahora, ...(url ? { url } : {}), ...(d.texto ? { texto: d.texto } : {}), ...(d.grupo ? { grupo: d.grupo } : {}) };
  return { updates: { pafBloques: [...(p.pafBloques || []), b] }, lineas: [`Bloque en su portal: «${b.titulo}»${d.grupo ? ` (en "${d.grupo}")` : ''}`], nota: `Bloque en el portal: ${b.titulo}` };
}

export function bloqueSacar(p: Project, ref: string): Resultado {
  const lista = p.pafBloques || [];
  const c = lista.filter((b) => b.id === ref || norm(b.titulo).includes(norm(ref)));
  if (c.length !== 1) falla(c.length ? `"${ref}" coincide con ${c.length} bloques.` : `No encontré el bloque "${ref}".`);
  return { updates: { pafBloques: lista.map((b) => (b.id === c[0].id ? { ...b, visible: false } : b)) }, lineas: [`«${c[0].titulo}» deja de verse en su portal.`], nota: `Bloque oculto: ${c[0].titulo}` };
}

export { ACCESOS_ARRIBA };

// ---------- accesos ("A un toque" y la lista de accesos del portal) ----------

const accesosDe = (p: Project): PafAccess[] => (p.pafPortal ? draftAccesos(p.pafPortal) : []);

export function listarAccesos(p: Project): string[] {
  const l = accesosDe(p);
  if (!l.length) return ['Sin accesos en su portal.'];
  const arriba = l.filter((a) => !esDrive(a.url)).slice(0, ACCESOS_ARRIBA);
  return l.map((a, i) => `${i + 1}. ${a.nombre} · ${a.url}${esDrive(a.url) ? '  (en el cuadro "Tu Drive")' : arriba.includes(a) ? '  (a un toque)' : ''}`);
}

function buscarAcceso(l: PafAccess[], ref: string): PafAccess {
  const n = Number(ref.replace('#', ''));
  if (Number.isInteger(n) && n >= 1 && n <= l.length) return l[n - 1];
  const c = l.filter((a) => a.id === ref || norm(a.nombre).includes(norm(ref)));
  if (c.length !== 1) falla(c.length ? `"${ref}" coincide con ${c.length} accesos.` : `No encontré el acceso "${ref}".`);
  return c[0];
}

const conAccesos = (p: Project, accesos: PafAccess[]): Partial<Project> => ({ pafPortal: { ...p.pafPortal!, accesos } });

export function accesoNuevo(p: Project, nombre: string, link: string, opts: { primero?: boolean }, ctx: Ctx): Resultado {
  if (!p.pafPortal) falla('El cliente no tiene portal.');
  const url = safeHttpsUrl(normalizeLinkInput(link || '')) || falla('Falta el link (--link https://...).');
  const l = accesosDe(p);
  if (l.some((a) => a.url === url)) falla('Ese link ya está en sus accesos.');
  const a: PafAccess = { id: ctx.newId(), nombre: nombre.trim().slice(0, 60) || defaultAccessName(url), url };
  const lista = opts.primero ? [a, ...l] : [...l, a];
  const pos = lista.filter((x) => !esDrive(x.url)).indexOf(a);
  return { updates: conAccesos(p, lista), lineas: [`Acceso «${a.nombre}» en su portal${esDrive(url) ? ', adentro del cuadro "Tu Drive"' : pos < ACCESOS_ARRIBA ? ', se ve en "A un toque"' : ', en la lista de accesos'}.`], nota: `Acceso en el portal: ${a.nombre}` };
}

export function accesoSacar(p: Project, ref: string): Resultado {
  const l = accesosDe(p);
  const a = buscarAcceso(l, ref);
  return { updates: conAccesos(p, l.filter((x) => x !== a)), lineas: [`Se saca el acceso «${a.nombre}» de su portal.`], nota: `Acceso sacado: ${a.nombre}` };
}

export function accesoPrimero(p: Project, ref: string): Resultado {
  const l = accesosDe(p);
  const a = buscarAcceso(l, ref);
  return { updates: conAccesos(p, [a, ...l.filter((x) => x !== a)]), lineas: [`«${a.nombre}» pasa primero en sus accesos ("A un toque").`], nota: `Acceso primero: ${a.nombre}` };
}

// ---------- reporte de la semana ----------

export function reporteNuevo(
  p: Project,
  d: { hicimos: string; aprobaste?: string; falta?: string; viene?: string; numeros?: string; desde?: string; hasta?: string },
  ctx: Ctx,
  portalUrl = '',
): Resultado {
  if (!d.hicimos?.trim()) falla('Falta qué hicimos esta semana (--hicimos "...").');
  const hasta = fecha(d.hasta) || ctx.hoy;
  const desde = fecha(d.desde) || sumarDias(hasta, -6);
  const r = { id: ctx.newId(), desde, hasta, hicimos: d.hicimos.trim(), aprobaste: d.aprobaste?.trim() || '', falta: d.falta?.trim() || '', viene: d.viene?.trim() || '', numeros: d.numeros?.trim() || '', publicado: true, creadoEn: ctx.ahora };
  const updates: Partial<Project> = { pafReportes: [...(p.pafReportes || []), r] };
  // Si la sección de reportes estaba apagada para este cliente, se prende
  if (p.pafPortal?.secciones?.reportes === false) updates.pafPortal = { ...p.pafPortal, secciones: { ...p.pafPortal.secciones, reportes: true } };
  const nombre = (p.ownerName || p.clientName).split(' ')[0];
  const whatsapp = [
    `Hola ${nombre}! Te dejamos el resumen de la semana en tu portal${portalUrl ? `: ${portalUrl}` : '.'}`,
    `Lo principal: ${r.hicimos.split('\n')[0].slice(0, 160)}`,
    ...(r.viene ? [`Lo que viene: ${r.viene.split('\n')[0].slice(0, 160)}`] : []),
    'Cualquier cosa, escribinos por acá.',
  ].join('\n');
  return {
    updates,
    lineas: [`Reporte del ${ddmm(desde)} al ${ddmm(hasta)} publicado en su portal (Avances).`, ...(updates.pafPortal ? ['Se prende la sección Reportes en su portal.'] : [])],
    nota: `Reporte de la semana (${ddmm(desde)} al ${ddmm(hasta)})`,
    whatsapp,
  };
}

export function pausar(p: Project, hasta: string | undefined, ctx: Ctx): Resultado {
  if (!p.pafPortal) falla('El cliente no tiene portal.');
  const pausa = { desde: ctx.hoy, ...(fecha(hasta) ? { hasta } : {}) };
  return { updates: { pafPortal: { ...p.pafPortal!, pausa } }, lineas: [`En pausa desde hoy${hasta ? ` hasta el ${ddmm(hasta)}` : ''}: su portal dice "en pausa" y no le pide nada.`], nota: `Pausa${hasta ? ` hasta el ${ddmm(hasta)}` : ''}` };
}

export function reanudar(p: Project): Resultado {
  if (!p.pafPortal?.pausa) falla('No está en pausa.');
  return { updates: { pafPortal: { ...p.pafPortal!, pausa: null } }, lineas: ['Se reanuda: su portal vuelve a mostrar sus tareas.'], nota: 'Reanudado' };
}

// ---------- reuniones ----------

export function acuerdo(p: Project, d: { fecha?: string; acuerdos: string; proximos?: string; publicar?: boolean; reunionId?: string }, ctx: Ctx): Resultado {
  const dia = fecha(d.fecha) || ctx.hoy;
  if (!d.acuerdos.trim()) falla('Faltan los acuerdos.');
  const r: PafMeetingSummary = { id: ctx.newId(), fecha: dia, acuerdos: d.acuerdos.trim(), proximosPasos: (d.proximos || '').trim(), publicado: d.publicar !== false };
  const reunion = d.reunionId ? { id: d.reunionId, cambios: { notes: `Acordamos: ${r.acuerdos}${r.proximosPasos ? `\nSigue: ${r.proximosPasos}` : ''}`, completed: true } } : undefined;
  return {
    updates: { pafResumenes: [...(p.pafResumenes || []), r] }, reunion,
    lineas: [`Acuerdos del ${ddmm(dia)}${r.publicado ? ' (los ve en su portal)' : ' (solo para vos)'}: ${r.acuerdos.slice(0, 120)}${r.proximosPasos ? ` · Sigue: ${r.proximosPasos.slice(0, 80)}` : ''}`, ...(reunion ? ['La reunión queda hecha, con la nota.'] : [])],
    nota: `Acuerdos de la reunión del ${ddmm(dia)}`,
  };
}

export function reunionNueva(p: Project, d: { fecha: string; hora?: string; objetivo?: string; preparar?: string; conCM?: boolean; duracion?: number }, ctx: Ctx): { meeting: AgendaMeeting; lineas: string[] } {
  const dia = fecha(d.fecha) || falla('Falta la fecha (AAAA-MM-DD).');
  if (d.hora && !/^\d{2}:\d{2}$/.test(d.hora)) falla('La hora va como HH:MM.');
  const meeting: AgendaMeeting = {
    id: `m_${ctx.newId()}`, title: `${p.clientName}${d.objetivo ? ` · ${d.objetivo}` : ''}`, date: dia, completed: false, createdAt: ctx.ahora,
    projectId: p.id, projectName: p.clientName, ...(d.hora ? { time: d.hora } : { proposed: true }),
    ...(d.objetivo ? { objetivo: d.objetivo } : {}), ...(d.preparar ? { preparar: d.preparar } : {}),
    ...(d.conCM ? { conCM: true } : {}), ...(d.duracion ? { durationHours: d.duracion } : {}),
    ...(p.clientPhone ? { clientPhone: p.clientPhone } : {}),
  };
  return { meeting, lineas: [`Reunión ${ddmm(dia)}${d.hora ? ` ${d.hora}` : ' (sin hora: queda propuesta)'}${d.objetivo ? ` · ${d.objetivo}` : ''}. No va sola a tu Google Calendar: la agendo con el conector de Calendar o la abrís en el CRM.`] };
}

// ---------- fechas y cobros ----------

export function arranque(p: Project, nueva: string, correr: boolean, ctx: Ctx): Resultado {
  const anterior = inicioPrograma(p)?.slice(0, 10);
  const updates = cambiarArranque(p, anterior, fecha(nueva)!, { agreement: ctx.agreement, correrCuotas: correr });
  const dias = anterior ? diasEntre(anterior, nueva) : 0;
  const n = cuotasSinCobrar(ctx.agreement).length;
  return { updates, lineas: [`Empezaron el ${ddmm(nueva)} (antes ${ddmm(anterior)}): hoy es la semana ${semanaDelPrograma(nueva, ctx.hoy)}.`, ...(correr && n && dias ? [`Se corren ${n} cuotas sin cobrar ${dias} días.`] : [])], nota: `Arranque del programa: ${ddmm(nueva)}` };
}

export function moverCuota(nueva: string, soloLaProxima: boolean, ctx: Ctx): Resultado {
  const proxima = cuotasSinCobrar(ctx.agreement)[0] || falla('No hay cuotas sin cobrar.');
  const dias = diasEntre(proxima.dueDate, fecha(nueva)!);
  const updates = correrCuotas(ctx.agreement!, dias, soloLaProxima ? proxima.id : undefined);
  return { updates, lineas: [`${proxima.title || `Cuota ${proxima.number}`} pasa del ${ddmm(proxima.dueDate)} al ${ddmm(nueva)}${soloLaProxima ? '' : '; las siguientes sin cobrar se corren igual'}.`], nota: `Cobros: ${proxima.title || `cuota ${proxima.number}`} al ${ddmm(nueva)}` };
}

// ---------- WhatsApp (lo manda Juan) ----------

export function recordatorio(p: Project, portalUrl: string): string {
  const pendientes = (p.pafTareas || []).filter((t) => t.estado === 'habilitada' && (t.responsable || 'estudio') === 'estudio');
  if (!pendientes.length) return '';
  return avisoPedido(p.ownerName || p.clientName, pendientes, portalUrl);
}

// ---------- el tablero: todo lo de un cliente en pocas líneas ----------

export function tablero(p: Project, ctx: Ctx): string[] {
  const meetings = (ctx.meetings || []).filter((m) => m.projectId === p.id);
  const inicio = inicioPrograma(p);
  const tareas = p.pafTareas || [];
  const terminadas = tareas.filter((t) => t.estado === 'enviada');
  const laTiene = tareas.filter((t) => t.estado === 'habilitada' && (t.responsable || 'estudio') === 'estudio');
  const nuestras = tareas.filter((t) => t.responsable && t.responsable !== 'estudio' && t.estado !== 'aprobada');
  const paso = pasoAhora(p);
  const proxima = meetings.filter((m) => !m.completed && m.date >= ctx.hoy).sort((a, b) => `${a.date}${a.time || ''}`.localeCompare(`${b.date}${b.time || ''}`))[0];
  const ultimas = meetings.filter((m) => m.date < ctx.hoy).sort((a, b) => b.date.localeCompare(a.date));
  const sinAcuerdos = ultimas.find((m) => !(p.pafResumenes || []).some((r) => r.fecha === m.date) && !m.notes?.trim());
  const cuota = cuotasSinCobrar(ctx.agreement)[0];
  const salud = saludCliente(p, { meetings: ctx.meetings || [], today: ctx.hoy }).motivos.filter((m) => m.texto !== 'Sin próxima acción definida');
  const out = [
    `${p.pafClienteId || p.id} · ${p.clientName}${p.ownerName ? ` (${p.ownerName})` : ''}${p.pafPortal?.pausa ? ' · EN PAUSA' : ''}${p.archived ? ' · ARCHIVADO' : ''}`,
    `Semana ${inicio ? semanaDelPrograma(inicio, ctx.hoy) : '—'} (empezó ${ddmm(inicio)}) · Paso: ${paso ? `${paso.n}. ${paso.titulo}` : '—'} · Portal ${p.pafPortal?.publishedAt ? 'publicado' : 'SIN PUBLICAR'}`,
  ];
  if (salud.length) out.push(`Atención: ${salud.map((m) => m.texto).join(' · ')}`);
  if (terminadas.length) out.push(`Dice que terminó (revisar): ${terminadas.map((t) => `#${tareas.indexOf(t) + 1} ${t.titulo}`).join(' · ')}`);
  if (laTiene.length) out.push(`La tiene: ${laTiene.map((t) => `#${tareas.indexOf(t) + 1} ${t.titulo}${t.fecha ? ` (${ddmm(t.fecha)}${t.fecha < ctx.hoy ? ' ATRASADA' : ''})` : ''}`).join(' · ')}`);
  if (nuestras.length) out.push(`Lo nuestro: ${nuestras.map((t) => `#${tareas.indexOf(t) + 1} ${t.titulo}`).join(' · ')}`);
  out.push(`Reunión: ${proxima ? `${ddmm(proxima.date)}${proxima.time ? ` ${proxima.time}` : ''}${proxima.objetivo ? ` · ${proxima.objetivo}` : ''}` : 'ninguna agendada'}${sinAcuerdos ? ` · falta anotar lo acordado el ${ddmm(sinAcuerdos.date)}` : ''}`);
  if (cuota) out.push(`Próxima cuota: ${cuota.title || `#${cuota.number}`} ${ddmm(cuota.dueDate)} (${cuota.expectedAmount} ${cuota.currency})`);
  // Qué haría yo ahora
  const sug: string[] = [];
  if (terminadas.length) sug.push(`revisar #${tareas.indexOf(terminadas[0]) + 1} y aprobarla o pedir ajustes`);
  if (sinAcuerdos) sug.push(`anotar lo acordado el ${ddmm(sinAcuerdos.date)}`);
  if (paso && !laTiene.length && !terminadas.length) sug.push(`mandarle lo del paso «${paso.titulo}» (ver "pedidos")`);
  if (laTiene.some((t) => t.fecha && t.fecha < ctx.hoy)) sug.push('recordarle las atrasadas por WhatsApp');
  if (!proxima && !p.pafPortal?.pausa) sug.push('agendar la próxima reunión');
  if (sug.length) out.push(`Sugerido: ${sug.join(' · ')}`);
  return out;
}

export const estadoPedidoDe = estadoDeTarea;
