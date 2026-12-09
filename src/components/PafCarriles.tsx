import React from 'react';
import { Check } from 'lucide-react';
import type { Project } from '../types';
import { pasoAhora } from '../portal/camino';

export type CarrilDestino = 'tareas' | 'entregas' | 'inicio';
type Item = { id: string; titulo: string; meta: string; tono: 'estudio' | 'espera' | 'vencido' | 'neutro' | 'ok'; visto?: string; ir: CarrilDestino; fecha?: string; entrega?: boolean };

const ddmm = (f?: string) => (f ? f.slice(5, 10).split('-').reverse().join('/') : '');

/** Las tres columnas del panel: qué le toca al estudio, qué nos toca a nosotros y lo último que quedó listo */
export function carrilesDe(project: Project, today: string): { estudio: Item[]; nos: Item[]; listo: Item[] } {
  const tareas = project.pafTareas || [];
  const entregas = project.pafEntregas || [];
  const estudio: Item[] = tareas
    .filter((t) => t.estado === 'habilitada' && (t.responsable || 'estudio') === 'estudio')
    .sort((a, b) => (a.fecha || '9999').localeCompare(b.fecha || '9999'))
    .map((t): Item => ({ id: t.id, titulo: t.titulo, meta: t.fecha ? `${t.fecha < today ? 'venció' : 'vence'} ${ddmm(t.fecha)}` : 'sin fecha', tono: t.fecha && t.fecha < today ? 'vencido' : 'estudio', visto: 'lo ve', ir: 'tareas', fecha: t.fecha }))
    // Una entrega que le pediste que mire también es de su lado (así coincide con lo que ve en su portal)
    .concat(entregas.filter((d) => d.publicada && d.estado === 'en_revision').map((d): Item => ({ id: d.id, titulo: d.titulo, meta: d.hasta ? `que la mire · ${ddmm(d.hasta)}` : 'que la mire', tono: d.hasta && d.hasta < today ? 'vencido' : 'estudio', visto: 'lo ve', ir: 'entregas', fecha: d.hasta })));
  const nos: Item[] = [
    ...tareas.filter((t) => t.estado === 'enviada').map((t): Item => ({ id: t.id, titulo: t.titulo, meta: 'para revisar', tono: 'espera', ir: 'tareas' })),
    ...tareas.filter((t) => t.estado === 'habilitada' && t.responsable && t.responsable !== 'estudio')
      .map((t): Item => ({ id: t.id, titulo: t.titulo, meta: `${t.responsable === 'cm' ? 'CM' : 'Juan'}${t.fecha ? ` · ${ddmm(t.fecha)}` : ''}`, tono: 'neutro', visto: 'lo ve', ir: 'tareas' })),
    ...entregas.filter((d) => d.estado === 'ajustes').map((d): Item => ({ id: d.id, titulo: d.titulo, meta: 'pidió ajustes', tono: 'espera', visto: d.publicada ? 'lo ve' : 'oculto', ir: 'entregas', entrega: true })),
    ...entregas.filter((d) => !d.estado).map((d): Item => ({ id: d.id, titulo: d.titulo, meta: 'entrega por preparar', tono: 'neutro', visto: d.publicada ? 'lo ve' : 'oculto', ir: 'entregas', entrega: true })),
  ];
  const paso = pasoAhora(project);
  if (paso) for (const x of project.pafCamino?.extras?.[paso.id] || []) if (!x.hecha) nos.push({ id: x.id, titulo: x.texto, meta: 'tarea suelta', tono: 'neutro', ir: 'inicio' });
  const listo: Item[] = [
    ...tareas.filter((t) => t.estado === 'aprobada').map((t) => ({ fecha: t.aprobacion?.fecha || t.habilitadaEn || '', item: { id: t.id, titulo: t.titulo, meta: ddmm(t.aprobacion?.fecha || t.habilitadaEn), tono: 'ok', ir: 'tareas' } as Item })),
    ...entregas.filter((d) => d.estado === 'entregada' || d.estado === 'aprobada').map((d) => ({ fecha: d.fecha || '', item: { id: d.id, titulo: d.titulo, meta: ddmm(d.fecha), tono: 'ok', visto: d.publicada ? 'lo ve' : 'oculto', ir: 'entregas' } as Item })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 4).map((x) => x.item);
  return { estudio, nos, listo };
}

const CHIP: Record<Item['tono'], React.CSSProperties> = {
  estudio: { background: '#5AA9FF26', color: '#5AA9FF' },
  espera: { background: '#F5B94226', color: '#D9A02F' },
  vencido: { background: '#F43F5E26', color: '#F43F5E' },
  neutro: { background: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' },
  ok: { background: '#3DD68C26', color: '#2FB878' },
};

/** Lo del paso que todavía no le mandaste: aparece solo, a un toque */
export type Sugerido = { id: string; titulo: string; detalle?: string; onMandar: () => void };

export const PafCarriles: React.FC<{
  project: Project;
  onIr: (d: CarrilDestino) => void;
  sugeridos?: Sugerido[];
  /** Le toca al estudio: un WhatsApp para recordárselo */
  onRecordar?: (titulo: string, fecha?: string) => void;
  /** Nos toca: entregarla en la mesa */
  onEntregar?: (id: string, titulo: string) => void;
  /** Cómo se llama el otro lado ("Le toca a David") */
  quien?: string;
}> = ({ project, onIr, sugeridos = [], onRecordar, onEntregar, quien }) => {
  const today = new Date().toLocaleDateString('en-CA');
  const { estudio, nos, listo } = carrilesDe(project, today);
  const columnas = [
    { k: 'estudio', titulo: quien ? `Le toca a ${quien}` : 'Le toca al estudio', color: '#5AA9FF', clase: 'cd-lane-estudio', items: estudio, vacio: 'Nada pendiente de su lado.' },
    { k: 'nos', titulo: 'Nos toca', color: '#FF8A3D', clase: 'cd-lane-nos', items: nos, vacio: 'Nada pendiente de tu lado.' },
    { k: 'listo', titulo: 'Listo', color: '#3DD68C', clase: 'cd-lane-listo', items: listo, vacio: 'Todavía nada.' },
  ];
  const accion = (k: string, i: Item) => {
    if (k === 'estudio' && onRecordar) return { label: 'Recordar', fn: () => onRecordar(i.titulo, i.fecha) };
    if (k === 'nos' && i.entrega && onEntregar) return { label: 'Entregar', fn: () => onEntregar(i.id, i.titulo) };
    return null;
  };
  return (
    <section aria-label="Quién mueve" className="grid gap-2.5 md:grid-cols-3">
      {columnas.map((c) => (
        <div key={c.titulo} className={`${c.clase} flex min-h-[180px] flex-col gap-2 rounded-[20px] p-3`}>
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-[11px] font-bold uppercase tracking-[0.06em]" style={{ color: c.color }}>{c.titulo}</span>
            <span className="font-display text-sm font-bold" style={{ color: c.color }}>{c.items.length}</span>
          </div>
          {c.items.length === 0 && !(c.k === 'estudio' && sugeridos.length) && <p className="px-1 text-xs text-[var(--text-tertiary)]">{c.vacio}</p>}
          {c.items.slice(0, 6).map((i) => {
            const a = accion(c.k, i);
            return (
              <div key={i.id} className="flex items-stretch gap-1 rounded-2xl bg-[var(--bg-surface)] shadow-sm hover:ring-1 hover:ring-[var(--border-strong)]">
                <button type="button" onClick={() => onIr(i.ir)} className="flex min-w-0 flex-1 flex-col gap-2 p-3 text-left">
                  <span className="flex items-start gap-2 text-sm font-medium leading-snug text-[var(--text-primary)]">
                    {i.tono === 'ok' && <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#3DD68C]" strokeWidth={3} />}{i.titulo}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="cd-chip" style={CHIP[i.tono]}>{i.meta}</span>
                    {i.visto && !a && <span className="text-[11px] text-[var(--text-tertiary)]">{i.visto}</span>}
                  </span>
                </button>
                {a && <button type="button" onClick={a.fn} className="m-2 self-center rounded-lg border px-2.5 py-1.5 text-[11px] font-bold" style={{ borderColor: `${c.color}55`, color: c.color }}>{a.label}</button>}
              </div>
            );
          })}
          {c.items.length > 6 && <button type="button" onClick={() => onIr(c.items[6].ir)} className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">Ver {c.items.length - 6} más</button>}
          {c.k === 'estudio' && sugeridos.length > 0 && (
            <div className="mt-1 space-y-1.5">
              <p className="px-1 text-[10px] font-bold uppercase tracking-[0.1em]" style={{ color: c.color }}>Del paso, a un toque</p>
              {sugeridos.map((x) => (
                <div key={x.id} className="flex items-center gap-2 rounded-2xl border border-dashed p-2.5" style={{ borderColor: `${c.color}66` }}>
                  <span className="min-w-0 flex-1 text-[13px] leading-snug text-[var(--text-primary)]">{x.titulo}{x.detalle && <span className="block text-[11px] text-[var(--text-tertiary)]">{x.detalle}</span>}</span>
                  <button type="button" onClick={x.onMandar} className="shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-zinc-900" style={{ background: c.color }}>+ Mandar</button>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
};
