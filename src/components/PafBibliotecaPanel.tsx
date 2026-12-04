import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { AgendaMeeting, Project } from '../types';
import { newItemId } from '../panels/model';
import { esInterno, filtrarRecursos, type Recurso } from '../biblioteca/model';
import { loadBiblioteca, sembrarSiVacia } from '../biblioteca/store';
import { habilitarRecurso, modoDeRecurso, pasoAhora, recursosDelPaso, type ModoHabilitar } from '../portal/camino';
import { republishIfPublished } from '../portal/store';
import { conHistorial } from '../portal/historial';
import { BotonModo } from './PafCamino';
import { colorDeRecurso, tipoDeRecurso } from '../biblioteca/tipos';

/**
 * "De la Biblioteca": todo lo reutilizable, con lo del paso de ahora primero.
 * Para ver → va a su portal. Para completar → pasa a "Le toca al estudio" con su botón Terminé.
 */
export const PafBibliotecaPanel: React.FC<{
  project: Project;
  meetings: AgendaMeeting[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  onClose: () => void;
}> = ({ project, meetings, onUpdateProject, onClose }) => {
  const [items, setItems] = useState<Recurso[] | null>(null);
  const [error, setError] = useState('');
  const [texto, setTexto] = useState('');
  // Si la Biblioteca nunca se abrió, se cargan acá los primeros recursos (así no aparece vacía)
  useEffect(() => {
    loadBiblioteca()
      .then(async (lista) => (await sembrarSiVacia(lista)) ? loadBiblioteca(true) : lista)
      .then((l) => setItems(l.filter((r) => !esInterno(r))))
      .catch((e: Error) => { setItems([]); setError(e.message); });
  }, []);
  const paso = pasoAhora(project);
  const lista = useMemo(() => {
    if (!items) return [];
    const delPaso = paso ? recursosDelPaso(items, paso) : [];
    const resto = filtrarRecursos(items, { texto }).filter((r) => !delPaso.includes(r));
    return [...delPaso.filter((r) => !texto || r.titulo.toLowerCase().includes(texto.toLowerCase())).map((r) => ({ r, ahora: true })), ...resto.map((r) => ({ r, ahora: false }))];
  }, [items, paso, texto]);

  const habilitar = (r: Recurso, modo: ModoHabilitar) => {
    try {
      const antes = modoDeRecurso(project, r.id);
      const cambios = habilitarRecurso(project, r, modo, { id: newItemId(), ahora: new Date().toISOString(), tema: paso?.tema, grupo: 'Para esta etapa' });
      const nota = antes === modo ? `Le sacó «${r.titulo}»` : `Le habilitó para ${modo === 'ver' ? 'ver' : 'completar'} «${r.titulo}»`;
      const updates = { ...cambios, ...conHistorial(project, nota) };
      setError('');
      onUpdateProject(project.id, updates);
      republishIfPublished({ ...project, ...updates }, meetings).catch((e: Error) => setError(e.message));
    } catch (e) { setError((e as Error).message); }
  };

  return (
    <section aria-label="Habilitar desde la Biblioteca" className="cd-card space-y-3 p-4 sm:p-5" style={{ borderColor: '#FF8A3D66', boxShadow: 'inset 0 3px 0 #FF8A3D' }}>
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="cd-title flex-1 text-xl">Habilitale algo de la Biblioteca</h3>
        <span className="text-xs text-[var(--text-tertiary)]"><b style={{ color: '#3DD68C' }}>Para ver</b> va a su portal · <b style={{ color: '#5AA9FF' }}>Para completar</b> pasa a "Le toca al estudio"</span>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1.5 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-muted)]"><X className="h-4 w-4" /></button>
      </div>
      <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar en la Biblioteca" aria-label="Buscar en la Biblioteca"
        className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]" />
      {items === null && <p className="text-sm text-[var(--text-tertiary)]">Cargando…</p>}
      {items && lista.length === 0 && <p className="text-sm text-[var(--text-tertiary)]">{items.length === 0 ? 'La Biblioteca está vacía: cargá recursos desde Biblioteca, en el menú.' : 'Nada con esa búsqueda.'}</p>}
      <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {lista.slice(0, 16).map(({ r, ahora }) => {
          const m = modoDeRecurso(project, r.id);
          const tipo = tipoDeRecurso(r);
          const col = colorDeRecurso(tipo);
          return (
            <li key={r.id} className="flex flex-col overflow-hidden rounded-[18px] border bg-[var(--bg-surface-muted)]" style={{ borderColor: ahora ? '#FF8A3D66' : 'var(--border-subtle)' }}>
              <div className="flex h-12 items-start justify-between p-2.5" style={{ background: `${col}22` }}>
                <span className="cd-chip" style={{ background: col, color: '#0B0C0F' }}>{tipo}</span>
                {ahora && paso && <span className="cd-chip" style={{ background: '#FF8A3D', color: '#120A04' }}>paso {paso.n}</span>}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3">
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-h-[36px] text-sm font-medium leading-snug text-[var(--text-primary)] hover:underline">
                  {r.titulo} <ExternalLink className="inline h-3 w-3 opacity-50" />
                </a>
                <div className="mt-auto flex gap-1.5">
                  <BotonModo on={m === 'ver'} color="#3DD68C" onClick={() => habilitar(r, 'ver')}>{m === 'ver' ? '✓ Lo ve' : 'Para ver'}</BotonModo>
                  <BotonModo on={m === 'completar'} color="#5AA9FF" onClick={() => habilitar(r, 'completar')}>{m === 'completar' ? '✓ Completa' : 'Para completar'}</BotonModo>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </section>
  );
};
