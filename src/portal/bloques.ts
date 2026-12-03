// Portal libre: bloques que Juan le muestra al estudio además del plan de Presencia.
// Se guardan en el proyecto (pafBloques) y viajan al portal ya limpios (solo visibles, solo https,
// nunca la carpeta interna ni la ficha). El portal no lee la Biblioteca: el recurso se copia al bloque.
import { embedUrl, isPrivateUrl, safeHttpsUrl } from './model';

export type TipoBloque = 'link' | 'archivo' | 'video' | 'texto';

export const TIPOS_BLOQUE: { id: TipoBloque; label: string; hint: string }[] = [
  { id: 'link', label: 'Link', hint: 'Una web, un formulario, un Tally…' },
  { id: 'archivo', label: 'Archivo de Drive', hint: 'Un PDF, una guía, un Excel (compartido con el estudio)' },
  { id: 'video', label: 'Video', hint: 'YouTube, Loom, Vimeo o un video de Drive: se ve adentro del portal' },
  { id: 'texto', label: 'Texto', hint: 'Un mensaje o una explicación corta' },
];

/** Lo que guarda Juan en la ficha */
export interface PafBloque {
  id: string;
  tipo: TipoBloque;
  titulo: string;
  texto?: string;
  url?: string;
  /** Título bajo el que se agrupa en el portal (ej. "Accesos", "Tu semana") */
  grupo?: string;
  /** Oculto = no viaja al portal */
  visible: boolean;
  /** Si salió de la Biblioteca: de qué recurso */
  recursoId?: string;
  creadoEn: string; // ISO
}

/** Lo que ve el estudio */
export interface PafPortalBloque {
  id: string;
  tipo: TipoBloque;
  titulo: string;
  texto?: string;
  url?: string;
  /** Video o archivo que se ve adentro del portal (iframe) */
  embed?: string;
  grupo?: string;
}

export const MAX_BLOQUES = 40;

/** Qué tipo de bloque conviene para un link (para lo que viene de la Biblioteca) */
export function tipoDeLink(url: string): TipoBloque {
  const embed = embedUrl(url);
  if (embed && !/drive\.google\.com/.test(embed)) return 'video';
  if (/drive\.google\.com|docs\.google\.com/.test(url)) return /\.(mp4|mov|webm)\b/i.test(url) ? 'video' : 'archivo';
  return 'link';
}

/** Problema de un bloque antes de guardarlo (null si está bien) */
export function problemaBloque(b: Pick<PafBloque, 'tipo' | 'titulo' | 'texto' | 'url'>, privados: (string | undefined)[] = []): string | null {
  if (!b.titulo.trim()) return 'Poné un título.';
  if (b.tipo === 'texto') return b.texto?.trim() ? null : 'Escribí el texto.';
  const url = b.url ? safeHttpsUrl(b.url.trim()) : null;
  if (!url) return 'El link tiene que empezar con https://';
  if (isPrivateUrl(url, privados)) return 'Es la carpeta interna o la ficha: eso no lo puede ver el estudio.';
  if (b.tipo === 'video' && !embedUrl(url)) return 'Ese link no se puede ver adentro del portal. Usá YouTube, Loom, Vimeo o un archivo de Drive, o elegí "Link".';
  return null;
}

/** Solo los visibles, en el orden de Juan, limpios. Los que tienen problemas no salen. */
export function publicBloques(items: PafBloque[] = [], privados: (string | undefined)[] = []): PafPortalBloque[] {
  return items
    .filter((b) => b.visible && !problemaBloque(b, privados))
    .slice(0, MAX_BLOQUES)
    .map((b) => {
      const url = b.tipo === 'texto' ? null : safeHttpsUrl(b.url!.trim());
      // Video siempre adentro; un archivo de Drive también se puede leer adentro
      const embed = url && (b.tipo === 'video' || b.tipo === 'archivo') ? embedUrl(url) : null;
      return {
        id: b.id,
        tipo: b.tipo,
        titulo: b.titulo.trim().slice(0, 120),
        ...(b.texto?.trim() ? { texto: b.texto.trim().slice(0, 3000) } : {}),
        ...(url ? { url } : {}),
        ...(embed ? { embed } : {}),
        ...(b.grupo?.trim() ? { grupo: b.grupo.trim().slice(0, 60) } : {}),
      };
    });
}

/** Agrupa en el orden en que aparece cada grupo por primera vez. Los sin grupo van juntos donde aparecen. */
export function agruparBloques<T extends { grupo?: string }>(items: T[]): { grupo: string; items: T[] }[] {
  const out: { grupo: string; items: T[] }[] = [];
  for (const b of items) {
    const g = b.grupo?.trim() || '';
    const prev = out.find((x) => x.grupo === g);
    if (prev) prev.items.push(b);
    else out.push({ grupo: g, items: [b] });
  }
  return out;
}

/** Mueve un bloque una posición (dir -1 arriba, +1 abajo) */
export function moverBloque<T extends { id: string }>(items: T[], id: string, dir: -1 | 1): T[] {
  const i = items.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= items.length) return items;
  const next = [...items];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
