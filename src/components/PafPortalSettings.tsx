import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { MATERIALES, PORTAL_SECCIONES, safeHttpsUrl, normalizeLinkInput, seccionesVisibles, type PafPortalDraft, type PortalSeccion } from '../portal/model';

const input = 'w-full rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]';
const linkOk = (v?: string) => !v?.trim() || !!safeHttpsUrl(normalizeLinkInput(v));

/**
 * QUÉ VE TU CLIENTE: cada sección del portal se prende o apaga. Lo que apagás no se manda al
 * portal (no queda escondido: directamente no viaja). Las que pueden comprometerte vienen apagadas.
 */
export const PortalSectionsToggles: React.FC<{ draft: PafPortalDraft; onChange: (patch: Partial<PafPortalDraft>) => void }> = ({ draft, onChange }) => {
  const ver = seccionesVisibles(draft.secciones);
  const set = (id: PortalSeccion, v: boolean) => onChange({ secciones: { ...draft.secciones, [id]: v } });
  return (
    <ul className="grid gap-1.5 sm:grid-cols-2">
      {PORTAL_SECCIONES.map((s) => (
        <li key={s.id}>
          <button type="button" onClick={() => set(s.id, !ver[s.id])} aria-pressed={ver[s.id]}
            className={`w-full flex items-start gap-2 rounded-lg border p-2 text-left transition ${ver[s.id] ? 'border-[var(--border-strong)] bg-white/[0.03]' : 'border-[var(--border-subtle)] opacity-70'}`}>
            {ver[s.id] ? <Eye className="mt-0.5 w-3.5 h-3.5 shrink-0 text-[var(--semantic-green)]" /> : <EyeOff className="mt-0.5 w-3.5 h-3.5 shrink-0 text-[var(--text-tertiary)]" />}
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-[var(--text-primary)]">{s.label}</span>
              <span className="block text-[10px] text-[var(--text-tertiary)]">{s.hint}{!s.porDefecto && ' · apagada de entrada'}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};

/** Bienvenida (escrita y PDF), Gestión de contenido (app de la CM) y las 4 subcarpetas de Materiales */
export const PortalLinksEditor: React.FC<{ draft: PafPortalDraft; onChange: (patch: Partial<PafPortalDraft>) => void }> = ({ draft, onChange }) => (
  <div className="space-y-3">
    <label className="block text-[11px] text-[var(--text-secondary)]">Bienvenida escrita (la lee dentro de su portal, sin abrir nada)
      <textarea className={`${input} min-h-[8rem]`} value={draft.bienvenidaTexto || ''} maxLength={6000}
        placeholder={'Qué bueno tenerte acá.\n\nCómo trabajamos\n\nNos vemos cada dos semanas…\n\n(Una línea sola y corta, sin punto, se ve como título.)'}
        onChange={(e) => onChange({ bienvenidaTexto: e.target.value })} />
    </label>
    <label className="block text-[11px] text-[var(--text-secondary)]">Bienvenida en PDF (opcional: el 00_BIENVENIDA de su carpeta)
      <input className={input} value={draft.bienvenida || ''} placeholder="https://drive.google.com/file/d/…" onChange={(e) => onChange({ bienvenida: e.target.value })} />
      {!linkOk(draft.bienvenida) && <span className="text-[var(--semantic-amber)]">Ese link no se puede abrir.</span>}
    </label>
    <label className="block text-[11px] text-[var(--text-secondary)]">Gestión de contenido (su espacio en la app de la CM)
      <input className={input} value={draft.gestionContenido || ''} placeholder="Sin link, el botón dice «Aún no disponible»" onChange={(e) => onChange({ gestionContenido: e.target.value })} />
      {!linkOk(draft.gestionContenido) && <span className="text-[var(--semantic-amber)]">Ese link no se puede abrir.</span>}
    </label>
    <div className="space-y-1.5">
      <p className="text-[11px] text-[var(--text-secondary)]">Materiales: las subcarpetas de 02_Materiales (cada tarjeta le explica qué subir)</p>
      {MATERIALES.map((m) => (
        <label key={m.id} className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
          <span className="w-28 shrink-0">{m.label}</span>
          <input className={input} value={draft.materiales?.[m.id] || ''} placeholder="https://drive.google.com/drive/folders/…" onChange={(e) => onChange({ materiales: { ...draft.materiales, [m.id]: e.target.value } })} />
        </label>
      ))}
    </div>
  </div>
);

/** Tus números: los cargás vos, con su fuente. El cliente los ve si “Tus números” está prendido. */
export const NumerosEditor: React.FC<{ draft: PafPortalDraft; onChange: (patch: Partial<PafPortalDraft>) => void }> = ({ draft, onChange }) => {
  const items = draft.numeros || [];
  const set = (id: string, patch: Partial<{ label: string; valor: string; fuente: string }>) => onChange({ numeros: items.map((n) => (n.id === id ? { ...n, ...patch } : n)) });
  return (
    <div className="space-y-1.5">
      {items.map((n) => (
        <div key={n.id} className="flex flex-wrap items-center gap-1.5">
          <input className={`${input} w-24`} value={n.valor} placeholder="1.240" aria-label="Valor" onChange={(e) => set(n.id, { valor: e.target.value })} />
          <input className={`${input} flex-1 min-w-[8rem]`} value={n.label} placeholder="Qué es (ej. Consultas del mes)" aria-label="Qué es" onChange={(e) => set(n.id, { label: e.target.value })} />
          <input className={`${input} flex-1 min-w-[8rem]`} value={n.fuente} placeholder="Fuente y período (ej. Registro, octubre)" aria-label="Fuente" onChange={(e) => set(n.id, { fuente: e.target.value })} />
          <button type="button" aria-label="Borrar" onClick={() => onChange({ numeros: items.filter((x) => x.id !== n.id) })} className="text-xs text-[var(--text-tertiary)] hover:text-[var(--semantic-red)]">✕</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange({ numeros: [...items, { id: `${Date.now().toString(36)}`, label: '', valor: '', fuente: '' }] })} className="rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)]">+ Número</button>
    </div>
  );
};
