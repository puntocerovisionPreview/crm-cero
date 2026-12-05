import React, { useMemo, useState } from 'react';
import { Check, MessageCircle, Plus, Send, Undo2, X } from 'lucide-react';
import type { AgendaMeeting, Project } from '../types';
import { newItemId } from '../panels/model';
import type { Recurso } from '../biblioteca/model';
import type { PasoCamino } from '../portal/camino';
import { approveTask, deshacerAprobacion, reopenTask, type PafTask } from '../portal/model';
import { ESTADO_PEDIDO_LABEL, avisoPedido, mandarPedido, pedidosDelPaso, sacarPedido, type EstadoPedido, type Pedido } from '../portal/pedidos';
import { republishIfPublished } from '../portal/store';
import { conHistorial } from '../portal/historial';
import { formatWhatsAppUrl } from '../utils/contact';
import { hapticFeedback } from '../utils/haptics';

const TONO: Record<EstadoPedido, string> = {
  termino: 'bg-amber-400/15 text-[var(--semantic-amber)]',
  sin_mandar: 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]',
  la_tiene: 'bg-sky-500/15 text-[var(--semantic-indigo)]',
  lo_ve: 'bg-sky-500/15 text-[var(--semantic-indigo)]',
  lista: 'bg-emerald-500/15 text-[var(--semantic-green)]',
};

const btn = 'inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold';
const fuerte = `${btn} bg-[var(--text-primary)] text-[var(--bg-surface)] hover:opacity-90`;
const suave = `${btn} border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]`;

/**
 * "Lo que le pedís en este paso": una sola lista (método, Biblioteca y lo suelto), cada cosa con
 * su estado en palabras y el botón que la mueve. Lo aprobado sin querer se vuelve a mostrar desde acá.
 */
export const PafPedidos: React.FC<{
  project: Project;
  meetings: AgendaMeeting[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  paso: PasoCamino;
  biblio: Recurso[] | null;
  /** El paso de ahora: suma lo suelto que sigue abierto */
  esAhora: boolean;
  /** En la pestaña Tareas: solo lo del paso que todavía no le mandaste (lo demás ya está en la lista) */
  soloSinMandar?: boolean;
}> = ({ project, meetings, onUpdateProject, paso, biblio, esAhora, soloSinMandar }) => {
  const today = new Date().toLocaleDateString('en-CA');
  const pedidos = useMemo(() => pedidosDelPaso(project, paso, biblio || [], today, esAhora), [project, paso, biblio, today, esAhora]);
  const [ajustando, setAjustando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [nuevo, setNuevo] = useState('');
  const [verListas, setVerListas] = useState(false);
  const [error, setError] = useState('');

  const save = (updates: Partial<Project>, nota: string) => {
    setError('');
    const all = { ...updates, ...conHistorial(project, nota) };
    onUpdateProject(project.id, all);
    republishIfPublished({ ...project, ...all }, meetings).catch((e: Error) => setError(e.message));
  };
  const cambiarTarea = (id: string, fn: (t: PafTask) => PafTask, nota: string) =>
    save({ pafTareas: (project.pafTareas || []).map((t) => (t.id === id ? fn(t) : t)) }, nota);

  const mandar = (x: Pedido) => {
    try {
      hapticFeedback.light();
      save(mandarPedido(project, x, paso, { ahora: new Date().toISOString(), hoy: today, newId: newItemId }) as Partial<Project>, `Le mandó «${x.titulo}»`);
    } catch (e) { setError((e as Error).message); }
  };
  const sacar = (x: Pedido) => save(sacarPedido(project, x, { ahora: new Date().toISOString(), newId: newItemId }) as Partial<Project>, `Le sacó «${x.titulo}»`);
  const aprobar = (x: Pedido) => {
    if (!x.tarea) return;
    if (x.estado === 'la_tiene' && !window.confirm(`Todavía no avisó que terminó «${x.titulo}». ¿La marcás lista igual?`)) return;
    hapticFeedback.success();
    cambiarTarea(x.tarea.id, (t) => approveTask(t, t.avisoEn ? 'Portal' : 'WhatsApp'), `Tarea completada: ${x.titulo}`);
  };
  const volver = (x: Pedido) => x.tarea && cambiarTarea(x.tarea.id, deshacerAprobacion, `Volvió a mostrarle «${x.titulo}» (la había aprobado sin querer)`);
  const pedirAjustes = (x: Pedido) => {
    if (!x.tarea || !motivo.trim()) return;
    cambiarTarea(x.tarea.id, (t) => reopenTask(t, motivo), `Pidió ajustes en ${x.titulo}: ${motivo.trim()}`);
    setAjustando(null); setMotivo('');
  };
  const sumar = (ev: React.FormEvent) => {
    ev.preventDefault();
    const titulo = nuevo.trim();
    if (!titulo) return;
    const t: PafTask = { id: newItemId(), titulo, estado: 'habilitada', habilitadaEn: new Date().toISOString(), ...(paso.tema ? { tema: paso.tema } : {}) };
    save({ pafTareas: [...(project.pafTareas || []), t] }, `Le pidió «${titulo}»`);
    setNuevo('');
  };

  const nombre = (project.ownerName || project.clientName || '').split(' ')[0];
  const portal = `${window.location.origin}/portal`;
  const wa = (lista: { titulo: string }[]) => (project.clientPhone ? formatWhatsAppUrl(project.clientPhone, avisoPedido(nombre, lista, portal)) : '');
  const abiertas = pedidos.filter((x) => x.estado !== 'lista');
  const listas = pedidos.filter((x) => x.estado === 'lista');
  const laTiene = pedidos.filter((x) => x.estado === 'la_tiene');
  const visibles = soloSinMandar ? pedidos.filter((x) => x.estado === 'sin_mandar') : verListas ? pedidos : abiertas;

  if (soloSinMandar) {
    if (!visibles.length) return null;
    return (
      <section aria-label="Para mandar en este paso" className="rounded-2xl border border-dashed border-[var(--border-strong)] p-3.5">
        <p className="text-sm font-bold text-[var(--text-primary)]">Para mandar en «{paso.titulo}»</p>
        <ul className="mt-2 divide-y divide-[var(--border-subtle)]">
          {visibles.map((x) => (
            <li key={x.key} className="flex flex-wrap items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-[var(--text-primary)]">{x.titulo}</span>
                <span className="block text-xs text-[var(--text-tertiary)]">{x.origen === 'biblioteca' ? (x.modo === 'ver' ? 'De la Biblioteca · para mirar' : 'De la Biblioteca') : 'Del método'}</span>
              </span>
              <button type="button" onClick={() => mandar(x)} className={fuerte}><Send className="h-3.5 w-3.5" />Mandárselo</button>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="text-xs text-[var(--semantic-red)]">{error}</p>}
      </section>
    );
  }

  return (
    <section aria-label="Lo que le pedís" className="cd-card space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="cd-eyebrow">Lo que le pedís · paso {paso.n}</p>
          <p className="text-[13px] text-[var(--text-secondary)]">Un botón por cosa. Nada le llega hasta que tocás «Mandárselo».</p>
        </div>
        {laTiene.length > 0 && wa(laTiene) && (
          <a href={wa(laTiene)} target="_blank" rel="noopener noreferrer" className={suave}><MessageCircle className="h-3.5 w-3.5" />Avisarle por WhatsApp</a>
        )}
      </div>

      {biblio === null && <p className="text-xs text-[var(--text-tertiary)]">Cargando…</p>}
      {biblio !== null && !pedidos.length && <p className="text-sm text-[var(--text-tertiary)]">En este paso no hay nada para pedirle. Si se te ocurre algo, sumalo abajo.</p>}
      {biblio !== null && pedidos.length > 0 && !abiertas.length && !verListas && <p className="text-sm text-[var(--text-secondary)]">Todo lo de este paso está listo.</p>}

      <ul className="space-y-2">
        {visibles.map((x) => (
          <li key={x.key} className={`rounded-2xl border p-3 ${x.estado === 'termino' ? 'border-amber-400/40 bg-amber-400/[0.04]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]'}`}>
            <div className="flex flex-wrap items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className={`text-[15px] font-medium leading-snug ${x.estado === 'lista' ? 'text-[var(--text-tertiary)]' : 'text-[var(--text-primary)]'}`}>{x.titulo}</p>
                {x.paraQue && x.estado !== 'lista' && <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">{x.paraQue}</p>}
                <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">
                  {x.origen === 'biblioteca' ? (x.modo === 'ver' ? 'De la Biblioteca · para mirar' : 'De la Biblioteca') : x.origen === 'suelto' ? 'Pedido suelto' : 'Del método'}
                  {x.tarea?.fecha && x.estado === 'la_tiene' ? ` · para el ${x.tarea.fecha.slice(8, 10)}/${x.tarea.fecha.slice(5, 7)}` : ''}
                  {x.tarea?.motivo && x.estado === 'la_tiene' ? ` · ajustes: ${x.tarea.motivo}` : ''}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${x.atrasada ? 'bg-rose-500/15 text-[var(--semantic-red)]' : TONO[x.estado]}`}>{x.atrasada ? 'Atrasada' : ESTADO_PEDIDO_LABEL[x.estado]}</span>
            </div>

            {ajustando === x.key ? (
              <form className="mt-2 flex flex-wrap gap-2" onSubmit={(ev) => { ev.preventDefault(); pedirAjustes(x); }}>
                <input autoFocus maxLength={140} value={motivo} onChange={(ev) => setMotivo(ev.target.value)} placeholder="Qué ajustar (lo ve el estudio)" aria-label="Qué ajustar"
                  className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]" />
                <button type="submit" disabled={!motivo.trim()} className={`${fuerte} disabled:opacity-40`}>Pedir ajustes</button>
                <button type="button" onClick={() => { setAjustando(null); setMotivo(''); }} className={suave}>Cancelar</button>
              </form>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {x.estado === 'sin_mandar' && <button type="button" onClick={() => mandar(x)} className={fuerte}><Send className="h-3.5 w-3.5" />Mandárselo</button>}
                {x.estado === 'termino' && <>
                  <button type="button" onClick={() => aprobar(x)} className={`${btn} bg-emerald-500 text-zinc-900 hover:opacity-90`}><Check className="h-3.5 w-3.5" />Está bien, aprobar</button>
                  <button type="button" onClick={() => setAjustando(x.key)} className={suave}>Pedir ajustes</button>
                </>}
                {x.estado === 'la_tiene' && <>
                  {wa([x]) && <a href={wa([x])} target="_blank" rel="noopener noreferrer" className={suave}><MessageCircle className="h-3.5 w-3.5" />Recordárselo</a>}
                  {x.tarea && <button type="button" onClick={() => aprobar(x)} className={suave}><Check className="h-3.5 w-3.5" />Ya está</button>}
                  <button type="button" onClick={() => sacar(x)} className={suave}><X className="h-3.5 w-3.5" />Sacárselo</button>
                </>}
                {x.estado === 'lo_ve' && <button type="button" onClick={() => sacar(x)} className={suave}><X className="h-3.5 w-3.5" />Sacárselo</button>}
                {x.estado === 'lista' && x.tarea && <button type="button" onClick={() => volver(x)} className={suave} title="La aprobaste sin querer: vuelve a su portal como estaba"><Undo2 className="h-3.5 w-3.5" />Volver a mostrársela</button>}
              </div>
            )}
          </li>
        ))}
      </ul>

      {listas.length > 0 && (
        <button type="button" onClick={() => setVerListas((v) => !v)} aria-expanded={verListas} className="text-xs font-semibold text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">
          {verListas ? 'Ocultar las listas' : `Ver ${listas.length} lista${listas.length === 1 ? '' : 's'} · si aprobaste una sin querer, se vuelve a mostrar`}
        </button>
      )}

      <form onSubmit={sumar} className="flex gap-2 border-t border-[var(--border-subtle)] pt-3">
        <input value={nuevo} onChange={(ev) => setNuevo(ev.target.value)} placeholder="Pedirle algo más (ej: pasame 3 fotos de la obra Belgrano)" aria-label="Pedirle algo más"
          className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]" />
        <button type="submit" disabled={!nuevo.trim()} className={`${fuerte} h-10 shrink-0 disabled:opacity-40`}><Plus className="h-3.5 w-3.5" />Pedírselo</button>
      </form>
      {error && <p role="alert" className="text-xs text-[var(--semantic-red)]">{error}</p>}
    </section>
  );
};
