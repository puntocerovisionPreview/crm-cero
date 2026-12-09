// Biblioteca, Mi escritorio y Esta semana: lo que Juan reutiliza y abre todos los días.
// Todo es privado de Juan (colecciones "biblioteca" y "escritorio", solo el dueño).
import type { Project } from '../types';
import { PRESENCIA_HITOS, draftAccesos, safeHttpsUrl } from '../portal/model';
import { formatWhatsAppUrl } from '../utils/contact';

export const BIBLIOTECA_COLLECTION = 'biblioteca';
export const ESCRITORIO_DOC = ['escritorio', 'general'] as const;

/** Las mismas 5 áreas que las carpetas de la compu, Drive y los chats */
export const AREAS = ['Método', 'Venta', 'Clientes', 'Herramientas', 'Empresa'] as const;
export type Area = (typeof AREAS)[number];

export const ETAPAS = ['P', 'A', 'F', 'General'] as const;
export type Etapa = (typeof ETAPAS)[number];
export const ETAPA_LABEL: Record<Etapa, string> = { P: 'P · Presencia', A: 'A · Adquisición', F: 'F · Conversión', General: 'General' };

export type EstadoRecurso = 'probado' | 'borrador' | 'archivado';

/** Un recurso reutilizable: una guía, un video, un modelo, un Excel… */
export interface Recurso {
  id: string;
  titulo: string;
  descripcion?: string;
  url: string;
  area: Area;
  etapa: Etapa;
  /** Solo en P: el hito del portal (1 a 5) en el que se usa */
  hito?: number;
  estado: EstadoRecurso;
  /** Constancia: con qué cliente nació (ej. "Adrede") */
  origen?: string;
  /** Texto que se le muestra al estudio si se manda a su portal */
  textoPortal?: string;
  creadoEn: string; // ISO
}

export const hitoLabel = (h?: number) => (h && PRESENCIA_HITOS[h - 1] ? `${h} · ${PRESENCIA_HITOS[h - 1]}` : '');

export interface FiltroBiblioteca {
  area?: Area | '';
  etapa?: Etapa | '';
  texto?: string;
  verArchivados?: boolean;
}

/** Filtra y ordena: probados primero, después los más nuevos */
/** Lo interno de .CERO (guías nuestras): nunca se ofrece para el portal del cliente */
export const esInterno = (r: Pick<Recurso, 'titulo' | 'descripcion'>) => /(^|[^a-záéíóúñ])intern[oa]s?([^a-záéíóúñ]|$)/i.test(`${r.titulo} ${r.descripcion || ''}`);

export function filtrarRecursos(items: Recurso[], f: FiltroBiblioteca = {}): Recurso[] {
  const q = (f.texto || '').trim().toLowerCase();
  return items
    .filter((r) => (f.verArchivados ? true : r.estado !== 'archivado'))
    .filter((r) => !f.area || r.area === f.area)
    .filter((r) => !f.etapa || r.etapa === f.etapa)
    .filter((r) => !q || `${r.titulo} ${r.descripcion || ''} ${r.origen || ''}`.toLowerCase().includes(q))
    .sort((a, b) => Number(b.estado === 'probado') - Number(a.estado === 'probado') || b.creadoEn.localeCompare(a.creadoEn));
}

/** Los que sirven para un cliente según su etapa de hoy: los de su hito de P y los de P sin hito */
export function recursosParaHito(items: Recurso[], hito: number): Recurso[] {
  // Lo interno de .CERO nunca se ofrece para el portal (antes, Anuncios lo mostraba igual)
  return filtrarRecursos(items, { etapa: 'P' }).filter((r) => (!r.hito || r.hito === hito) && !esInterno(r));
}

/** Valida lo que se carga a mano. Devuelve el error o null */
export function validarRecurso(r: Pick<Recurso, 'titulo' | 'url'>): string | null {
  if (!r.titulo.trim()) return 'Poné un título.';
  if (!safeHttpsUrl(r.url)) return 'El link tiene que empezar con https://';
  return null;
}

// ---------- Mi escritorio ----------

export interface LinkEscritorio {
  id: string;
  nombre: string;
  url: string;
}

/** Una de las 3 propuestas de la semana (la deja la revisión del viernes o Juan a mano) */
export interface PropuestaSemana {
  id: string;
  texto: string;
  /** Dónde se trabaja: un link (Drive, CRM, web) */
  link?: string;
  /** En qué chat de Claude se hace (ej. "06_CLIENTES/Adrede") */
  chat?: string;
  hecho?: boolean;
}

export interface EscritorioDoc {
  links: LinkEscritorio[];
  semana: PropuestaSemana[];
  /** Lunes de la semana de las propuestas (YYYY-MM-DD) */
  semanaDel?: string;
  /** Quién las escribió: "Revisión del viernes" o "Juan" */
  semanaDe?: string;
  actualizado?: string;
}

/** Los accesos generales que se sugieren la primera vez (Juan pega los links) */
export const LINKS_SUGERIDOS = ['Drive de .CERO', 'Biblioteca en Drive', 'Tally', 'Proyecto .CERO en ChatGPT', 'GitHub del CRM'];

export const ESCRITORIO_VACIO: EscritorioDoc = { links: [], semana: [] };

/** Máximo 3 propuestas, con texto; los links solo https */
export function limpiarSemana(items: PropuestaSemana[]): PropuestaSemana[] {
  return items
    .filter((p) => p.texto.trim())
    .slice(0, 3)
    .map((p) => {
      const link = p.link ? safeHttpsUrl(p.link) : null;
      return { id: p.id, texto: p.texto.trim().slice(0, 300), ...(link ? { link } : {}), ...(p.chat?.trim() ? { chat: p.chat.trim().slice(0, 120) } : {}), ...(p.hecho ? { hecho: true } : {}) };
    });
}

/** Lunes de la semana de `fecha` (YYYY-MM-DD) */
export function lunesDe(fecha: Date): string {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Las propuestas son de una semana que ya pasó */
export const semanaVieja = (doc: Pick<EscritorioDoc, 'semanaDel'>, hoy = new Date()) => !!doc.semanaDel && doc.semanaDel < lunesDe(hoy);

// ---------- Accesos por cliente ----------

export interface AccesoCliente {
  nombre: string;
  url: string;
  /** Privado: nunca se manda al cliente */
  interno?: boolean;
}

/** Todos los links de un cliente en un lugar: Drive, portal, WhatsApp, Instagram, web y sus accesos */
export function accesosDeCliente(p: Project, origin = ''): AccesoCliente[] {
  const out: AccesoCliente[] = [];
  const add = (nombre: string, url: string | undefined | null, interno = false) => {
    const safe = url ? safeHttpsUrl(url) : null;
    if (safe && !out.some((x) => x.url === safe)) out.push({ nombre, url: safe, ...(interno ? { interno: true } : {}) });
  };
  const d = p.pafDrive || {};
  add('Drive compartida', d.carpetaCompartida);
  add('Drive interna', d.carpetaInterna, true);
  add('Ficha', d.ficha, true);
  if (p.pafClienteId && origin) add('Portal (como lo ve)', `${origin}/portal?ver=${encodeURIComponent(p.pafClienteId)}`);
  if (p.clientPhone?.trim()) add('WhatsApp', formatWhatsAppUrl(p.clientPhone));
  add('Instagram', p.instagramUrl);
  add('Google', p.googleMapsUrl);
  add('Web', p.websiteUrl);
  add('Asana', p.asanaUrl);
  add('Carpeta de venta', p.carpetaUrl, true);
  if (p.pafPortal) for (const a of draftAccesos(p.pafPortal)) add(a.nombre, a.url);
  for (const k of p.keyLinks || []) add(k.title, k.url);
  return out;
}

/** El chat de Claude de cada cliente se abre en su carpeta */
export const chatDeCliente = (p: Pick<Project, 'clientName' | 'chatClaude'>) => p.chatClaude?.trim() || `06_CLIENTES/${p.clientName.trim()}`;

/** Clientes activos que van en el escritorio: PAF primero, sin posibles ni archivados */
export function clientesDelEscritorio(projects: Project[]): Project[] {
  return projects
    .filter((p) => !p.archived && !p.isLead)
    .sort((a, b) => Number(b.serviceType === 'paf') - Number(a.serviceType === 'paf') || a.clientName.localeCompare(b.clientName));
}

// ---------- Primeros recursos (los encontró Claude en el Drive de Juan el 03/12/2026) ----------
// Se cargan solos la primera vez que la Biblioteca está vacía. IDs fijos: cargarlos dos veces no duplica nada.
const drive = (id: string) => `https://drive.google.com/file/d/${id}/view`;
export const RECURSOS_INICIALES: Recurso[] = [
  {
    id: 'inicial-video-bienvenida', titulo: 'Video de bienvenida al Método PAF', url: drive('1Li88Hwtxw1ciPcgSheyIA-j_AensWmSJ'),
    descripcion: 'Video corto de bienvenida (009_Bienvenida-Metodo-PAF.mp4). Se ve adentro del portal.',
    textoPortal: 'Te dejamos un video corto para que veas cómo vamos a trabajar juntos.',
    area: 'Método', etapa: 'P', hito: 1, estado: 'borrador', creadoEn: '2026-12-03T00:00:05.000Z',
  },
  {
    id: 'inicial-pdf-bienvenida', titulo: 'Bienvenida (PDF del modelo)', url: drive('17lP_7q3wrrshYAdi5kUPGFSvsBWwpobe'),
    descripcion: '00_BIENVENIDA.pdf de la carpeta modelo del cliente. Es el mismo que recibió Adrede.',
    textoPortal: 'Acá tenés la bienvenida con todo lo que vamos a hacer y cómo.',
    area: 'Método', etapa: 'P', hito: 1, estado: 'probado', origen: 'Adrede', creadoEn: '2026-12-03T00:00:04.000Z',
  },
  {
    id: 'inicial-excel-cliente-ideal', titulo: 'Excel de cliente ideal, nicho y oferta (versión completa)', url: drive('11F2dtlB5rUGr_anm7XJakKpzsGIr3gBf'),
    descripcion: 'Modelo de la carpeta del cliente. Es el Excel estándar de cliente ideal para todos los estudios (el corto fue solo una adaptación para Adrede).',
    area: 'Método', etapa: 'P', hito: 2, estado: 'probado', origen: 'Adrede', creadoEn: '2026-12-03T00:00:03.000Z',
  },
  {
    id: 'inicial-excel-competidores', titulo: 'Excel de competidores (opcional)', url: drive('1P-FNXj5KMwNWF_BRvgXXUmE_rRMKHNCH'),
    descripcion: 'Para que el estudio nos pase sus competidores antes del diagnóstico.',
    textoPortal: 'Si podés, completá este Excel con 3 a 5 estudios que veas como competencia.',
    area: 'Método', etapa: 'P', hito: 2, estado: 'borrador', creadoEn: '2026-12-03T00:00:02.000Z',
  },
  {
    id: 'inicial-guia-meta-agent', titulo: 'Guía interna: carga y prueba de Meta Business Agent', url: 'https://docs.google.com/document/d/1iCyj0VJh3mT100nIheoNieETDrDBQhZUuqK2Al2ygj4/edit',
    descripcion: 'Interna de .CERO (no va al portal del cliente).',
    area: 'Herramientas', etapa: 'A', estado: 'borrador', creadoEn: '2026-12-03T00:00:01.000Z',
  },
];
