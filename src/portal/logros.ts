import type { PafPortalDoc } from './model';

/** La última reunión, si fue en los últimos `dias` días: el "Hoy acordamos" que queda arriba una semana */
export function acuerdoReciente(reuniones: PafPortalDoc['reuniones'], hoy: string, dias = 7): NonNullable<PafPortalDoc['reuniones']>[number] | null {
  const ultima = [...(reuniones || [])].sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
  if (!ultima) return null;
  const diff = Math.round((Date.parse(hoy.slice(0, 10)) - Date.parse(ultima.fecha.slice(0, 10))) / 86400000);
  return diff >= 0 && diff <= dias ? ultima : null;
}
