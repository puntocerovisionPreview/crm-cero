// Tipo visible de un recurso, deducido del link (para el color de su tarjeta)
import type { Recurso } from './model';

export type TipoRecurso = 'Excel' | 'PDF' | 'Video' | 'Doc' | 'Guía' | 'Link';

export function tipoDeRecurso(r: Pick<Recurso, 'url' | 'titulo'>): TipoRecurso {
  const u = r.url.toLowerCase();
  const t = r.titulo.toLowerCase();
  if (/youtube\.com|youtu\.be|loom\.com|vimeo\.com|\.mp4/.test(u) || t.startsWith('video')) return 'Video';
  if (/spreadsheets|\.xlsx?\b/.test(u) || t.includes('excel') || t.includes('planilla')) return 'Excel';
  if (/document\/d\//.test(u)) return t.includes('guía') || t.includes('guia') ? 'Guía' : 'Doc';
  if (/\.pdf\b/.test(u) || t.includes('pdf')) return 'PDF';
  if (/drive\.google\.com\/file/.test(u)) return t.includes('guía') || t.includes('guia') || t.startsWith('cómo') ? 'Guía' : 'PDF';
  return 'Link';
}

const COLORES: Record<TipoRecurso, string> = { Excel: '#3DD68C', PDF: '#F5B942', Video: '#FF8A3D', Doc: '#C9C3FF', Guía: '#5AA9FF', Link: '#9FD0FF' };
export const colorDeRecurso = (t: TipoRecurso) => COLORES[t];
