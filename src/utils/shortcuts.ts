/**
 * ATAJOS DE TECLADO: la única lista. La usan la ventana de atajos (?), Ajustes → Ayuda y guías,
 * la Ayuda y los carteles del buscador (⌘K). Si cambiás una tecla en App.tsx (handleKeyDown),
 * cambiala acá también: el test tests/dinero-cobros.test.ts revisa que coincidan.
 */
export interface Atajo {
  key: string;
  desc: string;
  /** true si lleva a Cerebro (se oculta cuando Cerebro está oculto) */
  cerebro?: boolean;
}

export interface GrupoAtajos {
  title: string;
  items: Atajo[];
}

export const ATAJOS: GrupoAtajos[] = [
  {
    title: 'Ir a',
    items: [
      { key: '1', desc: 'Hoy' },
      { key: '2', desc: 'Clientes' },
      { key: '3', desc: 'Dinero' },
      { key: '4', desc: 'Cerebro', cerebro: true },
      { key: '5', desc: 'Ajustes' },
      { key: 'C', desc: 'Calendario' },
      { key: 'H', desc: 'Horizonte' },
      { key: 'F', desc: 'Modo foco' },
      { key: 'G', desc: 'Grafo (Cerebro)', cerebro: true },
      { key: 'N', desc: 'Notas (Cerebro)', cerebro: true },
    ],
  },
  {
    title: 'Crear',
    items: [
      { key: 'T', desc: 'Tarea para hoy' },
      { key: 'R', desc: 'Reunión' },
      { key: 'P', desc: 'Cliente o proyecto' },
    ],
  },
  {
    title: 'Herramientas',
    items: [
      { key: '⌘K / Ctrl+K', desc: 'Buscador' },
      { key: '⌘J / Ctrl+J', desc: 'Copiloto' },
      { key: 'M', desc: 'Sonido sí / no' },
      { key: '?', desc: 'Ver estos atajos' },
      { key: 'Esc', desc: 'Cerrar ventanas' },
    ],
  },
];

export function atajosVisibles(hideCerebro: boolean): GrupoAtajos[] {
  return ATAJOS.map(g => ({ ...g, items: g.items.filter(a => !(hideCerebro && a.cerebro)) }));
}

/** Tecla real para un destino o acción del buscador (undefined si no hay atajo) */
export const TECLA = {
  hoy: '1',
  clientes: '2',
  dinero: '3',
  cerebro: '4',
  ajustes: '5',
  calendario: 'C',
  horizonte: 'H',
  foco: 'F',
  grafo: 'G',
  notas: 'N',
  tarea: 'T',
  reunion: 'R',
  proyecto: 'P',
  sonido: 'M',
  copiloto: '⌘J',
} as const;
