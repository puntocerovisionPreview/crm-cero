/**
 * Guardado del portal mientras Juan escribe (dic 2026).
 * Antes: cada pausa de 0,8 s guardaba en la ficha y publicaba el portal. Gastaba cupo de Firestore
 * y el estudio veía texto a medio escribir.
 * Ahora: guarda en la ficha después de `espera` (2 s) sin cambios, y publica recién cuando sale del campo
 * (o, si el cambio no fue en un campo de texto —un interruptor, un color—, a los 2 s).
 * Al cerrar la ficha, lo que quedó se guarda y se publica.
 */
export type GuardadoDiferido = {
  /** Hubo un cambio: reinicia la espera */
  cambio: () => void;
  /** Salió de un campo de texto: guarda y publica lo que haya */
  salirDelCampo: () => void;
  /** Se cierra la ficha: guarda y publica lo que haya */
  cerrar: () => void;
  /** Ya se publicó por otro lado (botón "Publicar"): no hay nada pendiente */
  limpiar: () => void;
  /** Hay algo esperando guardarse o publicarse */
  pendiente: () => boolean;
};

export function crearGuardadoDiferido(opts: {
  /** Guarda en la ficha. Devuelve true si había algo nuevo. */
  guardar: () => boolean;
  /** Publica el portal */
  publicar: () => void;
  /** El portal está publicado (si no, solo se guarda) */
  puedePublicar: () => boolean;
  /** Juan tiene el cursor en un campo de texto */
  escribiendo: () => boolean;
  espera?: number;
}): GuardadoDiferido {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let porPublicar = false;
  const flush = (forzar: boolean) => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (opts.guardar() && opts.puedePublicar()) porPublicar = true;
    if (porPublicar && opts.puedePublicar() && (forzar || !opts.escribiendo())) {
      porPublicar = false;
      opts.publicar();
    }
  };
  return {
    cambio: () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => flush(false), Math.max(1500, opts.espera ?? 2000));
    },
    salirDelCampo: () => flush(true),
    cerrar: () => flush(true),
    limpiar: () => { if (timer) { clearTimeout(timer); timer = null; } porPublicar = false; },
    pendiente: () => porPublicar || !!timer,
  };
}

/** Un campo donde se escribe texto (no un botón, un interruptor ni un color) */
export function esCampoDeTexto(el: unknown): boolean {
  const e = el as { tagName?: string; type?: string; isContentEditable?: boolean } | null;
  if (!e || !e.tagName) return false;
  if (e.isContentEditable) return true;
  if (e.tagName === 'TEXTAREA') return true;
  if (e.tagName !== 'INPUT') return false;
  return ['text', 'url', 'email', 'search', 'tel', 'number', ''].includes((e.type || 'text').toLowerCase());
}
