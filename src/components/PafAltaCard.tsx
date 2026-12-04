import React, { useEffect, useState } from 'react';
import { Copy, ExternalLink, FolderOpen, Loader2, MessageCircle, UserPlus } from 'lucide-react';
import { Project } from '../types';
import { buildPedidoAlta, clienteIdNumber, safeHttpsUrl, type PafDriveLinks, type PafPedidoAlta } from '../portal/model';
import { crearPedidoAltaSeguro, subscribePedidoDeProyecto, suggestNextClienteId } from '../portal/store';
import { AltaInvalida, motivoError } from '../portal/altaSegura';
import { hapticFeedback } from '../utils/haptics';

const input = 'w-full rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]';
const ESTADO_LABEL: Record<PafPedidoAlta['estado'], string> = {
  pendiente: 'Link listo. La Sheet lo registra en los próximos minutos.',
  registrado: 'Registrado en la Sheet.',
  error: 'La Sheet no pudo registrarlo.',
};
const DRIVE_FIELDS: { key: 'carpetaCompartida' | 'carpetaInterna' | 'ficha'; label: string; hint: string }[] = [
  { key: 'carpetaCompartida', label: 'Carpeta del estudio', hint: 'compartida' },
  { key: 'carpetaInterna', label: 'Carpeta interna', hint: 'solo vos' },
  { key: 'ficha', label: 'Ficha', hint: 'solo vos' },
];

/**
 * En la ficha PAF: el alta del estudio.
 * 1. "Crear link de Tally": el CRM asigna el ID (PAF-002…) y te da el link al instante.
 * 2. Lo mandás vos (copiar o WhatsApp). El CRM no le manda nada solo.
 * 3. Las carpetas de Drive: las trae el script cuando el estudio responde, o las pegás a mano.
 */
export const PafAltaCard: React.FC<{ project: Project; onUpdateProject: (id: string, updates: Partial<Project>) => void }> = ({ project, onUpdateProject }) => {
  const [pedido, setPedido] = useState<PafPedidoAlta | null | undefined>(undefined);
  const [form, setForm] = useState({
    clienteId: '',
    estudio: project.clientName,
    contacto: project.ownerName || '',
    email: project.clientEmail || '',
    zonaHoraria: 'America/Argentina/Buenos_Aires',
    prueba: false,
  });
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [drive, setDrive] = useState<PafDriveLinks>(project.pafDrive || {});

  useEffect(() => subscribePedidoDeProyecto(project.id, setPedido), [project.id]);

  // El ID del alta queda en la ficha (lo usa el portal)
  useEffect(() => {
    if (pedido?.clienteId && !project.pafClienteId) onUpdateProject(project.id, { pafClienteId: pedido.clienteId });
  }, [pedido?.clienteId, project.id, project.pafClienteId, onUpdateProject]);

  // Propone el próximo ID libre (se puede cambiar a mano)
  // Un pedido viejo sin ID (de antes del link al instante) se completa con el formulario
  const legacy = pedido && !pedido.clienteId ? pedido : null;
  const formOpen = pedido === null || !!legacy || showForm;
  useEffect(() => {
    if (legacy) setForm((f) => ({ ...f, estudio: legacy.estudio, contacto: legacy.contacto, email: legacy.email, zonaHoraria: legacy.zonaHoraria, prueba: legacy.prueba }));
  }, [legacy?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // El ID que propuso el CRM: si Juan no lo cambia, se puede pasar al siguiente libre solo
  const [sugerido, setSugerido] = useState('');
  useEffect(() => {
    if (!formOpen) return;
    let alive = true;
    suggestNextClienteId(form.prueba).then((id) => { if (alive) { setSugerido(id); setForm((f) => ({ ...f, clienteId: id })); } }).catch(() => undefined);
    return () => { alive = false; };
  }, [formOpen, form.prueba]);

  const create = async () => {
    hapticFeedback.light();
    const escrito = form.clienteId.trim().toUpperCase();
    const fijo = !!escrito && escrito !== sugerido;
    // El ID escrito a mano tiene que tener el formato; el resto de los datos se revisan igual que antes
    if (fijo && clienteIdNumber(escrito, form.prueba) === null) {
      const r = buildPedidoAlta({ projectId: project.id, ...form });
      if ('errors' in r) { setErrors(r.errors); return; }
    }
    setBusy(true); setErrors([]); setNotice('');
    try {
      const pedido = await crearPedidoAltaSeguro((id) => buildPedidoAlta({ projectId: project.id, ...form, clienteId: id }), { prueba: form.prueba, clienteId: escrito, fijo, replacesId: legacy?.id });
      onUpdateProject(project.id, { pafClienteId: pedido.clienteId, ...(project.clientEmail ? {} : { clientEmail: pedido.email }) });
      setShowForm(false);
    } catch (err) {
      setErrors(err instanceof AltaInvalida ? err.errores
        : [(err as Error)?.message?.includes('ya se usó') ? (err as Error).message : `No se pudo crear (${motivoError(err)}). Probá de nuevo: se reintenta solo.`]);
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setNotice('Link copiado. Mandáselo por tu canal.'); } catch { setNotice(text); }
  };

  const saveDrive = () => {
    const clean: PafDriveLinks = {};
    for (const { key, label } of DRIVE_FIELDS) {
      const raw = drive[key]?.trim();
      if (!raw) continue;
      const url = safeHttpsUrl(raw);
      if (!url) { setErrors([`"${label}" tiene que ser un link https://`]); return; }
      clean[key] = url;
    }
    setErrors([]);
    // Solo cambia las tres que se editan acá: las partes que trajo el alta se conservan
    const { carpetaCompartida: _c, carpetaInterna: _i, ficha: _f, ...resto } = project.pafDrive || {};
    onUpdateProject(project.id, { pafDrive: { ...resto, ...clean } });
    setNotice('Carpetas guardadas. "Carpeta del estudio" se usa en su portal.');
  };

  if (pedido === undefined) return null;
  const alta = pedido?.alta;
  const phone = (project.clientPhone || '').replace(/\D/g, '');
  const waText = pedido?.enlaceFormulario
    ? `Hola${form.contacto ? ` ${form.contacto.split(' ')[0]}` : ''}! Para arrancar con el Método PAF, completá este formulario así nos organizamos: ${pedido.enlaceFormulario}`
    : '';
  const scriptLinks = alta && (alta.carpetaCompartida || alta.carpetaInterna || alta.ficha);

  return (
    <div className="space-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
      <div className="flex items-center gap-2">
        <UserPlus className="w-3.5 h-3.5 text-[var(--semantic-amber)]" />
        <h3 className="text-xs font-bold text-[var(--text-primary)] flex-1">Alta del estudio</h3>
        {pedido?.clienteId && <span className="text-[10px] font-mono text-[var(--text-secondary)]">{pedido.clienteId}{pedido.prueba ? ' · prueba' : ''}</span>}
      </div>

      {pedido && !formOpen && (
        <div className="space-y-2">
          {pedido.enlaceFormulario && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-2 space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--semantic-amber)]">Link del formulario de Tally</p>
              <p className="text-[11px] font-mono text-[var(--text-primary)] break-all">{pedido.enlaceFormulario}</p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => copy(pedido.enlaceFormulario!)} className="inline-flex items-center gap-1 rounded-lg bg-amber-400 text-zinc-900 px-2.5 py-1 text-[11px] font-bold"><Copy className="w-3 h-3" />Copiar link</button>
                {phone && <a href={`https://wa.me/${phone}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/20 text-[var(--semantic-green)] px-2.5 py-1 text-[11px] font-bold"><MessageCircle className="w-3 h-3" />Abrir WhatsApp</a>}
                <a href={pedido.enlaceFormulario} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] px-2.5 py-1 text-[11px] font-bold"><ExternalLink className="w-3 h-3" />Ver formulario</a>
              </div>
            </div>
          )}
          <p className={`text-[11px] ${pedido.estado === 'error' ? 'text-[var(--semantic-red)]' : 'text-[var(--text-secondary)]'}`}>{ESTADO_LABEL[pedido.estado] || ''}{alta?.estado ? ` · ${alta.estado}` : ''}</p>
          {(pedido.error || alta?.error) && <p role="alert" className="text-[11px] text-[var(--semantic-red)]">{pedido.error || alta?.error}</p>}
          {alta?.fechaRespuesta && <p className="text-[11px] text-[var(--semantic-green)]">Respondió el formulario el {alta.fechaRespuesta.slice(0, 10)}</p>}
          {pedido.estado === 'error' && <button type="button" onClick={() => setShowForm(true)} className="text-[11px] font-bold text-[var(--semantic-amber)]">Corregir y crear de nuevo</button>}
        </div>
      )}

      {formOpen && (
        <div className="space-y-1.5">
          <p className="text-[11px] text-[var(--text-secondary)]">Te da el link de Tally para mandarle al estudio. Cuando responda, se crean sus carpetas de Drive.</p>
          <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]"><input type="checkbox" checked={form.prueba} onChange={(e) => setForm({ ...form, prueba: e.target.checked })} /> Es una prueba</label>
          <label className="block text-[11px] text-[var(--text-secondary)]">ID del cliente (no se reutiliza nunca). Si ya lo registraste en la planilla con el menú PAF, escribí ese mismo ID: se conecta con sus carpetas.<input className={`${input} font-mono`} value={form.clienteId} placeholder={form.prueba ? 'PAF-PRUEBA-002' : 'PAF-002'} onChange={(e) => setForm({ ...form, clienteId: e.target.value.toUpperCase() })} /></label>
          <label className="block text-[11px] text-[var(--text-secondary)]">Estudio<input className={input} value={form.estudio} onChange={(e) => setForm({ ...form, estudio: e.target.value })} /></label>
          <label className="block text-[11px] text-[var(--text-secondary)]">Correo (con el que se comparte la carpeta)<input className={input} type="email" value={form.email} placeholder="estudio@gmail.com" onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="block text-[11px] text-[var(--text-secondary)]">Contacto (opcional)<input className={input} value={form.contacto} placeholder="Nombre y apellido" onChange={(e) => setForm({ ...form, contacto: e.target.value })} /></label>
          <label className="block text-[11px] text-[var(--text-secondary)]">Zona horaria<input className={input} value={form.zonaHoraria} onChange={(e) => setForm({ ...form, zonaHoraria: e.target.value })} /></label>
          <div className="flex gap-2">
            <button type="button" onClick={create} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 text-zinc-900 px-3 py-1.5 text-xs font-bold disabled:opacity-60">
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Crear link de Tally
            </button>
            {showForm && <button type="button" onClick={() => setShowForm(false)} className="text-xs text-[var(--text-secondary)]">Cancelar</button>}
          </div>
        </div>
      )}

      {pedido && !formOpen && (
        <div className="space-y-1.5 pt-1">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-primary)]"><FolderOpen className="w-3.5 h-3.5 text-[var(--semantic-indigo)]" />Carpetas de Drive</p>
          {scriptLinks ? (
            <div className="grid gap-1.5">
              {DRIVE_FIELDS.map(({ key, label, hint }) => alta?.[key] && (
                <a key={key} href={alta[key]} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                  <span>{label} <span className="font-normal text-[var(--text-tertiary)]">({hint})</span></span><ExternalLink className="w-3 h-3 text-[var(--text-tertiary)]" />
                </a>
              ))}
            </div>
          ) : (
            <>
              <p className="text-[11px] text-[var(--text-tertiary)]">Aparecen solas cuando el estudio responde el formulario. Si ya las tenés, pegalas acá.</p>
              {DRIVE_FIELDS.map(({ key, label, hint }) => (
                <label key={key} className="block text-[11px] text-[var(--text-secondary)]">{label} <span className="text-[var(--text-tertiary)]">({hint})</span>
                  <input className={input} value={drive[key] || ''} placeholder="https://drive.google.com/…" onChange={(e) => setDrive({ ...drive, [key]: e.target.value })} />
                </label>
              ))}
              <button type="button" onClick={saveDrive} className="rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] px-2.5 py-1 text-[11px] font-bold">Guardar carpetas</button>
            </>
          )}
        </div>
      )}

      {errors.length > 0 && <ul role="alert" className="text-[11px] text-[var(--semantic-red)]">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {notice && <p role="status" className="text-[11px] text-[var(--semantic-green)]">{notice}</p>}
    </div>
  );
};
