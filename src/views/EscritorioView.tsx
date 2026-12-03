import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, ExternalLink, Lock, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import type { AgendaMeeting, Project } from '../types';
import { useVisitas } from '../portal/useVisitas';
import { saludCliente } from '../portal/salud';
import { pasoAhora, pasosSiguientes } from '../portal/camino';
import { newItemId } from '../panels/model';
import { safeHttpsUrl } from '../portal/model';
import {
  LINKS_SUGERIDOS, accesosDeCliente, chatDeCliente, clientesDelEscritorio, hitoLabel, limpiarSemana, lunesDe, recursosParaHito, semanaVieja,
  type EscritorioDoc, type LinkEscritorio, type PropuestaSemana, type Recurso,
} from '../biblioteca/model';
import { loadBiblioteca, saveEscritorio, subscribeEscritorio } from '../biblioteca/store';

const input = 'w-full rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-600';
const pill = 'inline-flex items-center gap-1 rounded-full border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800/60';

/**
 * Mi escritorio: lo que se abre todos los días, en una pantalla.
 * Arriba "Esta semana" (3 propuestas), después los accesos generales y los de cada cliente.
 */
export const EscritorioView: React.FC<{ projects: Project[]; meetings?: AgendaMeeting[]; navigate: (path: string) => void; showToast: (msg: string) => void; onUpdateProject?: (id: string, updates: Partial<Project>) => void }> = ({ projects, meetings = [], navigate, showToast, onUpdateProject }) => {
  const visitas = useVisitas();
  const today = new Date().toLocaleDateString('en-CA');
  const [doc, setDoc] = useState<EscritorioDoc | null>(null);
  const [recursos, setRecursos] = useState<Recurso[]>([]);
  const [error, setError] = useState('');
  const [editSemana, setEditSemana] = useState<PropuestaSemana[] | null>(null);
  const [editLinks, setEditLinks] = useState<LinkEscritorio[] | null>(null);
  /** Asana y chat de Claude de un cliente (se guardan en su ficha) */
  const [editCliente, setEditCliente] = useState<{ id: string; asana: string; chat: string } | null>(null);
  const guardarCliente = () => {
    if (!editCliente || !onUpdateProject) return;
    const asana = editCliente.asana.trim();
    if (asana && !safeHttpsUrl(asana)) { setError('El link de Asana tiene que empezar con https://'); return; }
    onUpdateProject(editCliente.id, { asanaUrl: asana ? safeHttpsUrl(asana)! : '', chatClaude: editCliente.chat.trim() });
    setEditCliente(null);
    showToast('Guardado en su ficha');
  };

  useEffect(() => subscribeEscritorio(setDoc, (e) => setError(e.message)), []);
  // Una lectura con caché (la comparte con la ficha del cliente): no queda escuchando la Biblioteca
  useEffect(() => { loadBiblioteca().then(setRecursos).catch(() => undefined); }, []);

  const clientes = useMemo(() => clientesDelEscritorio(projects), [projects]);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const guardar = (updates: Partial<EscritorioDoc>, msg: string) =>
    saveEscritorio(updates).then(() => showToast(msg)).catch((e: Error) => setError(e.message));

  const semana = doc?.semana || [];
  const vieja = doc ? semanaVieja(doc) : false;

  const guardarSemana = () => {
    if (!editSemana) return;
    guardar({ semana: limpiarSemana(editSemana), semanaDel: lunesDe(new Date()), semanaDe: 'Juan' }, 'Semana guardada');
    setEditSemana(null);
  };
  const marcar = (id: string) => guardar({ semana: semana.map((p) => (p.id === id ? { ...p, hecho: !p.hecho } : p)) }, 'Listo');

  const guardarLinks = () => {
    if (!editLinks) return;
    const malos = editLinks.filter((l) => l.url.trim() && !safeHttpsUrl(l.url));
    if (malos.length) { setError(`El link de "${malos[0].nombre || 'sin nombre'}" tiene que empezar con https://`); return; }
    guardar({ links: editLinks.filter((l) => l.nombre.trim() && l.url.trim()).map((l) => ({ ...l, nombre: l.nombre.trim(), url: safeHttpsUrl(l.url)! })) }, 'Accesos guardados');
    setEditLinks(null);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 sm:py-6 space-y-6">
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}

      {/* Esta semana */}
      <section className="rounded-2xl border border-zinc-700 bg-zinc-900/60 p-4 space-y-3" aria-label="Esta semana">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100">Esta semana</h2>
            <p className="text-xs text-zinc-400">
              {doc?.semanaDel ? `Semana del ${doc.semanaDel.split('-').reverse().join('/')}${doc.semanaDe ? ` · la escribió: ${doc.semanaDe}` : ''}` : 'Las 3 cosas que más mueven la empresa. Las deja la revisión del viernes; las podés cambiar.'}
            </p>
          </div>
          {!editSemana && <button type="button" onClick={() => setEditSemana(semana.length ? semana.map((p) => ({ ...p })) : [{ id: newItemId(), texto: '' }])} className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"><Pencil className="h-3 w-3" />Editar</button>}
        </div>
        {vieja && !editSemana && <p className="rounded-lg bg-amber-400/10 px-3 py-2 text-xs text-amber-200">Estas propuestas son de una semana que ya pasó. Pedile a Claude la revisión de la semana o escribí las de hoy.</p>}

        {editSemana ? (
          <div className="space-y-2">
            {editSemana.map((p, i) => (
              <div key={p.id} className="grid gap-1.5 sm:grid-cols-[1fr_200px_180px_auto]">
                <input className={input} value={p.texto} placeholder={`Propuesta ${i + 1} (ej: Mandar el Kit a Adrede)`} onChange={(e) => setEditSemana(editSemana.map((x) => (x.id === p.id ? { ...x, texto: e.target.value } : x)))} />
                <input className={input} value={p.link || ''} placeholder="Link (opcional)" onChange={(e) => setEditSemana(editSemana.map((x) => (x.id === p.id ? { ...x, link: e.target.value } : x)))} />
                <input className={input} value={p.chat || ''} placeholder="Chat de Claude (opcional)" onChange={(e) => setEditSemana(editSemana.map((x) => (x.id === p.id ? { ...x, chat: e.target.value } : x)))} />
                <button type="button" aria-label="Quitar" onClick={() => setEditSemana(editSemana.filter((x) => x.id !== p.id))} className="px-1 text-zinc-500 hover:text-rose-300"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <div className="flex items-center gap-3">
              {editSemana.length < 3 && <button type="button" onClick={() => setEditSemana([...editSemana, { id: newItemId(), texto: '' }])} className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"><Plus className="h-3 w-3" />Agregar (máximo 3)</button>}
              <button type="button" onClick={guardarSemana} className="btn-solid-primary ml-auto px-3 py-1.5 text-sm">Guardar</button>
              <button type="button" onClick={() => setEditSemana(null)} className="text-xs text-zinc-500 hover:text-zinc-300">Cancelar</button>
            </div>
          </div>
        ) : semana.length === 0 ? (
          <p className="text-sm text-zinc-500">Todavía no hay propuestas. El viernes la revisión deja 3; mientras, tocá Editar.</p>
        ) : (
          <ol className="space-y-2">
            {semana.map((p, i) => (
              <li key={p.id} className="flex items-start gap-3">
                <button type="button" onClick={() => marcar(p.id)} aria-label={p.hecho ? 'Marcar como pendiente' : 'Marcar como hecho'}
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${p.hecho ? 'border-emerald-400 bg-emerald-400/20 text-emerald-300' : 'border-zinc-600 text-zinc-400'}`}>
                  {p.hecho ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-[15px] ${p.hecho ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>{p.texto}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {p.link && <a href={p.link} target="_blank" rel="noopener noreferrer" className={pill}>Abrir <ExternalLink className="h-3 w-3" /></a>}
                    {p.chat && <span className="inline-flex items-center gap-1 text-xs text-zinc-400"><MessageSquare className="h-3 w-3" />Chat: {p.chat}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Accesos generales */}
      <section className="space-y-2" aria-label="Accesos generales">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-zinc-200">Accesos de .CERO</h2>
          {!editLinks && <button type="button" onClick={() => setEditLinks((doc?.links.length ? doc.links : LINKS_SUGERIDOS.map((nombre) => ({ id: newItemId(), nombre, url: '' }))).map((l) => ({ ...l })))} className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"><Pencil className="h-3 w-3" />Editar</button>}
        </div>
        {editLinks ? (
          <div className="space-y-1.5">
            {editLinks.map((l) => (
              <div key={l.id} className="grid gap-1.5 sm:grid-cols-[220px_1fr_auto]">
                <input className={input} value={l.nombre} placeholder="Nombre" onChange={(e) => setEditLinks(editLinks.map((x) => (x.id === l.id ? { ...x, nombre: e.target.value } : x)))} />
                <input className={input} value={l.url} placeholder="https://" onChange={(e) => setEditLinks(editLinks.map((x) => (x.id === l.id ? { ...x, url: e.target.value } : x)))} />
                <button type="button" aria-label="Quitar" onClick={() => setEditLinks(editLinks.filter((x) => x.id !== l.id))} className="px-1 text-zinc-500 hover:text-rose-300"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setEditLinks([...editLinks, { id: newItemId(), nombre: '', url: '' }])} className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"><Plus className="h-3 w-3" />Agregar</button>
              <span className="text-[11px] text-zinc-500">Los que quedan sin link no se guardan.</span>
              <button type="button" onClick={guardarLinks} className="btn-solid-primary ml-auto px-3 py-1.5 text-sm">Guardar</button>
              <button type="button" onClick={() => setEditLinks(null)} className="text-xs text-zinc-500 hover:text-zinc-300">Cancelar</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => navigate('/biblioteca')} className={pill}><BookOpen className="h-3 w-3" />Biblioteca</button>
            {(doc?.links || []).map((l) => <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className={pill}>{l.nombre} <ExternalLink className="h-3 w-3" /></a>)}
            {doc && doc.links.length === 0 && <span className="text-xs text-zinc-500">Tocá Editar y pegá los links de Drive, Tally, ChatGPT y GitHub.</span>}
          </div>
        )}
      </section>

      {/* Por cliente */}
      <section className="space-y-2" aria-label="Clientes">
        <h2 className="text-sm font-semibold text-zinc-200">Clientes</h2>
        {clientes.length === 0 && <p className="text-sm text-zinc-500">No hay clientes activos.</p>}
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {clientes.map((p) => {
            const accesos = accesosDeCliente(p, origin);
            const hito = p.pafPortal?.hito;
            const sugeridos = p.serviceType === 'paf' && hito ? recursosParaHito(recursos, hito).slice(0, 3) : [];
            // Semáforo: verde al día, ámbar para mirar, rojo para atender hoy
            const salud = saludCliente(p, { meetings, visita: p.pafClienteId ? visitas.get(p.pafClienteId) : undefined, today });
            const luz = SEMAFORO[salud.nivel];
            const paso = p.serviceType === 'paf' ? pasoAhora(p) : undefined;
            const despues = paso ? pasosSiguientes(p, 1)[0] : undefined;
            return (
              <li key={p.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3.5 space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${luz.punto}`} title={salud.motivos.map((m) => m.texto).join(' · ') || 'Al día'} aria-label={luz.label} />
                    <button type="button" onClick={() => navigate(`/clientes/${p.id}`)} className="text-left text-sm font-semibold text-zinc-100 hover:text-sky-300">{p.clientName}</button>
                  </span>
                  <span className="text-[11px] text-zinc-500">{p.pafClienteId || p.serviceType?.toUpperCase()}{hito ? ` · ${hitoLabel(hito)}` : ''}</span>
                </div>
                {salud.motivos[0] && <p className={`text-[11px] ${luz.texto}`}>{salud.motivos[0].texto}{salud.motivos.length > 1 ? ` (+${salud.motivos.length - 1})` : ''}</p>}
                {paso && (
                  <button type="button" onClick={() => navigate(`/clientes/${p.id}`)} className="flex w-full items-center gap-2 rounded-lg border-l-2 border-orange-400 bg-orange-400/[0.08] px-2.5 py-1.5 text-left hover:bg-orange-400/[0.12]">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-orange-300">Ahora</span>
                    <span className="flex-1 text-xs font-semibold text-zinc-100">{paso.n} · {paso.titulo}</span>
                    {despues && <span className="text-[11px] text-zinc-500">después: {despues.titulo}</span>}
                  </button>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {accesos.map((a) => (
                    <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" className={pill} title={a.interno ? 'Interno: no se comparte con el cliente' : undefined}>
                      {a.interno && <Lock className="h-3 w-3 text-amber-300" />}{a.nombre}
                    </a>
                  ))}
                  {accesos.length === 0 && <span className="text-xs text-zinc-500">Sin links cargados (Drive, WhatsApp…): cargalos en su ficha.</span>}
                </div>
                {editCliente?.id === p.id ? (
                  <div className="space-y-1.5 rounded-lg border border-zinc-700 p-2">
                    <input className={input} value={editCliente.asana} placeholder="Link de su proyecto en Asana (https://app.asana.com/…)" onChange={(e) => setEditCliente({ ...editCliente, asana: e.target.value })} />
                    <input className={input} value={editCliente.chat} placeholder={`Chat de Claude (ej. 06_CLIENTES/${p.clientName.split(' ')[0]})`} onChange={(e) => setEditCliente({ ...editCliente, chat: e.target.value })} />
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={guardarCliente} className="btn-solid-primary px-3 py-1 text-xs">Guardar</button>
                      <button type="button" onClick={() => setEditCliente(null)} className="text-xs text-zinc-500 hover:text-zinc-300">Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <p className="flex items-center gap-1 text-[11px] text-zinc-500">
                    <MessageSquare className="h-3 w-3" />Chat de Claude: <code className="text-zinc-400">{chatDeCliente(p)}</code>
                    {onUpdateProject && <button type="button" onClick={() => setEditCliente({ id: p.id, asana: p.asanaUrl || '', chat: p.chatClaude || '' })} className="ml-auto inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-200"><Pencil className="h-3 w-3" />{p.asanaUrl ? 'Asana y chat' : 'Sumar Asana y chat'}</button>}
                  </p>
                )}
                {sugeridos.length > 0 && (
                  <div className="border-t border-zinc-800 pt-2">
                    <p className="text-[11px] text-zinc-500">De la Biblioteca para esta etapa:</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {sugeridos.map((r) => <a key={r.id} href={r.url} target="_blank" rel="noopener noreferrer" className={pill}><BookOpen className="h-3 w-3" />{r.titulo}</a>)}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};

const SEMAFORO = {
  ok: { punto: 'bg-emerald-400', texto: 'text-emerald-300', label: 'Al día' },
  atencion: { punto: 'bg-amber-400', texto: 'text-amber-300', label: 'Para mirar' },
  riesgo: { punto: 'bg-rose-500', texto: 'text-rose-300', label: 'Para atender' },
} as const;
