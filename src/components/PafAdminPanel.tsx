import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { conPlazo } from '../portal/fechas';
import { ArrowDown, ArrowUp, BookOpen, ChevronDown, Plus, Route, CalendarDays, FileText, Star, CalendarPlus, Check, CircleAlert, Copy, ExternalLink, Eye, FolderOpen, Home, ImagePlus, LayoutPanelTop, Link2, ListChecks, Loader2, Megaphone, MessageCircle, NotebookPen, Package, Palette, Radio, Settings2, Smartphone, Target, Trash2, Undo2 } from 'lucide-react';
import { shrinkLogo } from '../utils/logoImage';
import { AgendaMeeting, AgendaTask, Project } from '../types';
import { newItemId } from '../panels/model';
import {
  CLIENTE_ID_RE, PAF_PORTAL_LINK_KEYS, PAF_PORTAL_LINK_LABEL, PRESENCIA_HITOS,
  accessHost, accessIssue, buildPedidoAlta, accesosDelAlta, approveTask, deshacerAprobacion, hitosDe, PAF_DELIVERY_STATE_LABEL, PAF_RESPONSABLE_LABEL, defaultAccessName, normalizeLinkInput, draftAccesos, emptyPortalDraft, nextMeeting, normalizeEmails, portalDirty, portalFromProject, portalGoals, reopenTask, safeHttpsUrl, whatsappDigits,
  missingTemplateTasks, PAF_STAGE_TEMPLATES, suggestedChannel, type PafDelivery, type PafDeliveryState, type PafPedidoAlta, type PafResponsable, type PafPortalDoc, type PafPortalDraft, type PafTask, type PafTaskState,
} from '../portal/model';
import { createPedidoAlta, publishPafPortal, publishPortalExtras, republishIfPublished, savePafConfig, subscribePafConfig, subscribePafPortal, subscribePedidoDeProyecto, suggestNextClienteId, suggestNextWebClienteId, unpublishPafPortal } from '../portal/store';
import { AccessIcon } from './AccessIcon';
import { MENSAJES, avisoEntrega, hoyAcordamos, mensaje, recordatorioPendientes, type MensajeId } from '../portal/mensajes';
import { getTodayString } from '../utils/storage';
import { subscribePanelOfProject } from '../panels/store';
import type { ClientPanel } from '../panels/model';
import { SegmentedControl } from '../ui';
import { hapticFeedback } from '../utils/haptics';
import { PafAltaCard } from './PafAltaCard';
import { PafAltaNueva } from './PafAltaNueva';
import { actualizarTareasViejas, habilitarConCarpetas } from '../portal/tareasArranque';
import { aplicarAlta } from '../portal/altaLinks';
import { PafMeetingsSection } from './PafMeetingsSection';
import { PafWeekGoals } from './PafWeekGoals';
import { PafAnnouncements } from './PafAnnouncements';
import { PafBloques } from './PafBloques';
import { PafCamino } from './PafCamino';
import { PafMesa, type MensajeListo, type PresetMesa } from './PafMesa';
import { PafSigue, WebEtapas } from './PafSigue';
import { loQueSigue } from '../portal/sigue';
import { nombreContacto } from '../portal/mesa';
import { mandarPedido, pedidosDelPaso } from '../portal/pedidos';
import { rondasWeb } from '../portal/webRondas';
import { PafCarriles, type Sugerido } from './PafCarriles';
import { PafBibliotecaPanel } from './PafBibliotecaPanel';
import { PafHitosCard, confirmarHito } from './PafHitosCard';
import { PafPlanSection } from './PafPlanSection';
import { conHistorial } from '../portal/historial';
import { avisoPedido } from '../portal/pedidos';
import { PafPedidos } from './PafPedidos';
import { loadBiblioteca } from '../biblioteca/store';
import type { Recurso } from '../biblioteca/model';
import { pasoAhora } from '../portal/camino';
import { saveRecurso } from '../biblioteca/store';
import { formatWhatsAppUrl } from '../utils/contact';
import { ETAPAS, temaPorId, type TemaPlantilla } from '../portal/presencia';
import { CARTA_SOLA, cartaDe, cartasEnUso } from '../portal/pasos';
import { PafReportes } from './PafReportes';
import { ControlEntrega } from './ControlEntrega';
import { crearGuardadoDiferido, esCampoDeTexto } from '../portal/guardadoDiferido';
import { NumerosEditor, PortalLinksEditor, PortalSectionsToggles } from './PafPortalSettings';

// El portal tal cual lo ve el cliente (se carga solo al abrir la vista previa)
const PortalPreviewScreen = lazy(() => import('../views/PafPortalView').then((m) => ({ default: m.PortalPreviewScreen })));

const input = 'w-full rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--border-strong)] focus:outline-none';

type Props = {
  project: Project;
  meetings: AgendaMeeting[];
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  onAddMeeting: (meeting: Omit<AgendaMeeting, 'id' | 'createdAt'>) => void;
  onUpdateMeeting?: (id: string, updates: Partial<AgendaMeeting>) => void;
  onToggleMeeting?: (id: string) => void;
  onDeleteMeeting?: (id: string) => void;
  /** Lo tuyo de cada tema del plan va a tu agenda */
  onAddTask?: (task: Omit<AgendaTask, 'id' | 'createdAt'>) => void;
  /** Alta con Tally (solo PAF) */
  showAlta?: boolean;
  /** Abrir una sección desde afuera (ej. "Próxima reunión" de la ficha → Reuniones) */
  seccionPedida?: { s: 'reuniones' | 'ahora'; n: number } | null;
  /** Lo de la ficha en chico (por cobrar, próxima reunión), debajo de "Ahora" */
  resumen?: React.ReactNode;
};

type Section = 'ahora' | 'plan' | 'reuniones' | 'entregas' | 'portal' | 'ajustes';
/** Las secciones de antes (guardadas en este navegador) → las de ahora */
const SECCION_VIEJA: Record<string, Section> = { inicio: 'portal', tareas: 'ahora', archivos: 'portal' };
type Adding = null | 'biblioteca' | 'bloque' | 'anuncio' | 'tarea' | 'acceso' | 'entrega' | 'reunion' | 'acuerdo' | 'semana' | 'reporte';

/** Las 6 acciones de todos los días, en una fila (diseño dic 2026). Cada una abre su formulario. */
const ACCIONES: { id: Exclude<Adding, null>; label: string; icon: React.ElementType; color: string; section?: Section }[] = [
  { id: 'tarea', label: 'Pedirle algo', icon: ListChecks, color: '#5AA9FF', section: 'ahora' },
  { id: 'entrega', label: 'Entregarle', icon: Package, color: '#3DD68C', section: 'entregas' },
  { id: 'reunion', label: 'Reunión', icon: CalendarPlus, color: '#A99CFF', section: 'reuniones' },
  { id: 'acuerdo', label: 'Pegar WhatsApp', icon: MessageCircle, color: '#7BE3B0', section: 'reuniones' },
  { id: 'biblioteca', label: 'De la Biblioteca', icon: BookOpen, color: '#FF8A3D' },
  { id: 'bloque', label: 'Al portal', icon: LayoutPanelTop, color: '#F2D48A', section: 'portal' },
];
/** Lo que es solo del método PAF: a un cliente web no le aparece */
const SOLO_PAF: string[] = ['biblioteca', 'semana', 'reporte'];
/** Lo de menos uso, en una fila chica */
const MAS: { id: Exclude<Adding, null>; label: string; icon: React.ElementType; section: Section }[] = [
  { id: 'anuncio', label: 'Aviso fijado', icon: Megaphone, section: 'portal' },
  { id: 'acceso', label: 'Acceso', icon: Link2, section: 'portal' },
  { id: 'semana', label: 'Foco semanal', icon: Target, section: 'portal' },
  { id: 'reporte', label: 'Reporte del viernes', icon: FileText, section: 'portal' },
];

const SECTION_INFO: Record<Section, { label: string; icon: React.ElementType; hint: string }> = {
  ahora: { label: 'Lo que le pedí', icon: ListChecks, hint: 'Todo lo que le pediste, por cómo está: revisar lo que terminó, aprobar o pedir ajustes.' },
  plan: { label: 'Plan', icon: Route, hint: 'Los temas del método, con su checklist y sus hitos.' },
  reuniones: { label: 'Reuniones', icon: CalendarDays, hint: 'Agendar, mover y anotar lo que acordaron.' },
  entregas: { label: 'Entregas', icon: Package, hint: 'Lo que le mandás. Visible = lo ve en su portal.' },
  portal: { label: 'Su portal', icon: Home, hint: 'Lo que ve al entrar: aviso, semana, números, reporte y accesos.' },
  ajustes: { label: 'Ajustes', icon: Settings2, hint: 'Pausa, qué ve, marca, quién entra y el alta.' },
};

/**
 * "LO QUE VE EL CLIENTE", ordenado en secciones: arriba el estado del portal y las acciones
 * rápidas; abajo una sección por vez (Inicio, Tareas, Reuniones, Entregas, Archivos, Ajustes).
 * Todo se guarda solo y, si el portal está publicado, le llega al cliente en segundos.
 */
export const PafAdminPanel: React.FC<Props> = ({ project, meetings, onUpdateProject, onAddMeeting, onUpdateMeeting, onToggleMeeting, onDeleteMeeting, onAddTask, showAlta = true, seccionPedida, resumen }) => {
  const [section, setSectionState] = useState<Section>(() => {
    try {
      const guardada = localStorage.getItem('paf_panel_seccion') || 'ahora';
      const s = SECCION_VIEJA[guardada] || (guardada in SECTION_INFO ? guardada as Section : 'ahora');
      return s === 'plan' && !showAlta ? 'ahora' : s;
    } catch { return 'ahora'; }
  });
  const setSection = (s: Section) => { setSectionState(s); try { localStorage.setItem('paf_panel_seccion', s); } catch { /* sin almacenamiento */ } };
  const [adding, setAdding] = useState<Adding>(null);
  // Lo de todos los días es la caja de novedad; el resto queda a un toque, sin ocupar lugar
  // Los atajos se ven siempre, salvo que Juan los oculte (antes nacían ocultos y no se encontraban)
  // Tareas con textos viejos (ej. "Marcar tus 3 proyectos favoritos"): se pasan a la versión actual
  useEffect(() => {
    const pafTareas = actualizarTareasViejas(project.pafTareas);
    if (pafTareas) onUpdateProject(project.id, { pafTareas });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);
  // Lo que ve el estudio: en pantalla ancha, el celular al costado (prendido salvo que lo apagues); en la angosta, arriba a pedido
  const ancho = useAncho();
  const [showPreview, setShowPreview] = useState(false);
  const [celuAlLado, setCeluAlLado] = useState(() => { try { return localStorage.getItem('paf_panel_celu') !== '0'; } catch { return true; } });
  const verPreview = ancho ? celuAlLado : showPreview;
  const togglePreview = () => {
    if (!ancho) { setShowPreview((v) => !v); return; }
    setCeluAlLado((v) => { try { localStorage.setItem('paf_panel_celu', v ? '0' : '1'); } catch { /* sin almacenamiento */ } return !v; });
  };
  // Reunión que propone un tema del plan (título, objetivo y duración ya cargados)
  const [sugerida, setSugerida] = useState<TemaPlantilla | null>(null);
  const sectionRef = useRef<HTMLDivElement>(null);
  const portal = usePortalDraft(project, meetings, onUpdateProject, !showAlta);
  const work = usePafWork(project, meetings, onUpdateProject);
  const toReview = work.tasks.filter((t) => t.estado === 'enviada');
  const accesos = draftAccesos(portal.draft);
  const today = new Date().toLocaleDateString('en-CA');
  const upcoming = meetings.filter((m) => m.projectId === project.id && !m.completed && m.date >= today).length;
  const hasWeek = !!portal.draft.resumen.trim();
  const done = () => setAdding(null);
  // Mesa, "Lo que sigue" y lo del paso a un toque (dic 2026)
  const [preset, setPreset] = useState<PresetMesa | null>(null);
  const nombre = nombreContacto(project);
  const portalUrl = `${window.location.origin}/portal`;
  const sigue = loQueSigue(project, meetings, today);
  const [biblio, setBiblio] = useState<Recurso[] | null>(null);
  useEffect(() => { if (showAlta) loadBiblioteca().then(setBiblio).catch(() => setBiblio([])); }, [showAlta]);
  const paso = showAlta ? pasoAhora(project) : null;
  const sugeridos: Sugerido[] = paso && biblio ? pedidosDelPaso(project, paso, biblio, today, true).filter((x) => x.estado === 'sin_mandar').slice(0, 4).map((x) => ({
    id: x.key, titulo: x.titulo, detalle: x.origen === 'biblioteca' ? (x.modo === 'ver' ? 'De la Biblioteca · para mirar' : 'De la Biblioteca') : 'Del método',
    onMandar: () => {
      try {
        hapticFeedback.light();
        const antes = new Set((project.pafTareas || []).filter((t) => t.estado === 'habilitada').map((t) => t.id));
        const cambios = mandarPedido(project, x, paso, { ahora: new Date().toISOString(), hoy: today, newId: newItemId });
        // Lo que recién le mandaste toma plazo solo (7 días)
        if (cambios.pafTareas) cambios.pafTareas = cambios.pafTareas.map((t) => (t.estado === 'habilitada' && !antes.has(t.id) ? conPlazo(t, today) : t));
        const updates = { ...cambios, ...conHistorial(project, `Le mandó «${x.titulo}»`) } as Partial<Project>;
        onUpdateProject(project.id, updates);
        republishIfPublished({ ...project, ...updates }, meetings).catch(() => undefined);
      } catch { /* el pedido ya no está */ }
    },
  })) : [];
  const recordar = (lista: { titulo: string; fecha?: string }[]) => {
    const texto = recordatorioPendientes(nombre, lista, portalUrl, today);
    if (project.clientPhone && texto) window.open(formatWhatsAppUrl(project.clientPhone, texto), '_blank', 'noopener');
    else navigator.clipboard?.writeText(texto).catch(() => undefined);
  };
  const hacerSigue = () => {
    hapticFeedback.light();
    if (sigue.accion === 'revisar') ir('ahora');
    else if (sigue.accion === 'reporte') quick({ id: 'reporte', section: 'portal' });
    else if (sigue.accion === 'reunion') quick({ id: 'reunion', section: 'reuniones' });
    else if (sigue.accion === 'entregar' && sigue.id) setPreset({ modo: 'entregar', entregaId: sigue.id, titulo: (project.pafEntregas || []).find((d) => d.id === sigue.id)?.titulo, n: Date.now() });
    else if (sigue.accion === 'recordar') recordar((project.pafTareas || []).filter((t) => t.estado === 'habilitada' && (t.responsable || 'estudio') === 'estudio' && t.fecha && t.fecha < today).map((t) => ({ titulo: t.titulo, fecha: t.fecha })));
  };

  const quick = (q: { id: Exclude<Adding, null>; section?: Section }) => {
    hapticFeedback.light();
    if (adding === q.id) { setAdding(null); return; }
    setAdding(q.id);
    if (!q.section) return;
    setSection(q.section);
    // Directo al formulario (si no tiene tarjeta propia, al principio de la sección)
    const destino: Partial<Record<Exclude<Adding, null>, string>> = { bloque: 'paf-portal', anuncio: 'paf-portal', semana: 'paf-semana', reporte: 'paf-reporte', tarea: 'paf-tareas', entrega: 'paf-entregas', acceso: 'paf-accesos' };
    setTimeout(() => {
      const el = (destino[q.id] && document.getElementById(destino[q.id]!)) || sectionRef.current;
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };
  const ir = (s: Section) => { setSection(s); setAdding(null); requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };

  const counts: Partial<Record<Section, number>> = {
    ahora: toReview.length || undefined,
    reuniones: upcoming || undefined,
    entregas: work.deliveries.length || undefined,
  };
  const info = SECTION_INFO[section];
  const Icon = info.icon;

  // Desde arriba de la ficha (ej. "Próxima reunión"): abre esa sección
  useEffect(() => {
    if (seccionPedida) ir(seccionPedida.s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seccionPedida?.n]);

  // En el celular, el tablero y la mesa arrancan plegados: así las tareas quedan más arriba
  const celu = useCelu();
  const [verCarriles, setVerCarriles] = useState(false);
  const [verMesa, setVerMesa] = useState(false);
  useEffect(() => { if (preset) setVerMesa(true); }, [preset]);
  const suyasAbiertas = (project.pafTareas || []).filter((t) => t.estado === 'habilitada' && (t.responsable || 'estudio') === 'estudio').length;
  const nuestrasAbiertas = (project.pafTareas || []).filter((t) => t.estado === 'enviada' || (t.estado === 'habilitada' && t.responsable && t.responsable !== 'estudio')).length + (project.pafEntregas || []).filter((d) => !d.estado).length;
  // "Está trabado": queda en la próxima acción, que es lo que filtra la lista de clientes
  const trabado = {
    on: !!project.proximaAccion?.bloqueado,
    onToggle: (on: boolean) => {
      hapticFeedback.light();
      onUpdateProject(project.id, on
        ? { proximaAccion: { texto: `Trabado: ${sigue.texto}`, responsable: 'yo', bloqueado: true, actualizada: new Date().toISOString() }, ...conHistorial(project, 'Lo marcó como trabado') }
        // null (no undefined) para que se borre también en la nube
        : { proximaAccion: null as unknown as undefined, ...conHistorial(project, 'Ya no está trabado') });
    },
  };

  return (
    <div className="space-y-4">
      {/* AHORA (un solo bloque, dic 2026): en PAF el paso del Camino con lo que sigue adentro; en una web, sus 5 etapas y lo que sigue */}
      {showAlta
        ? <PafCamino project={project} meetings={meetings} onUpdateProject={onUpdateProject} hitoPortal={portal.draft.hito} onHito={(h) => portal.set({ hito: h })}
            sigue={{ texto: sigue.texto, detalle: sigue.detalle, boton: sigue.boton, onAccion: sigue.accion ? hacerSigue : undefined }} trabado={trabado} />
        : <>
            <WebEtapas hito={portal.draft.hito} rondas={rondasWeb(project)} rondasIncluidas={project.webRondas ?? 2} onHito={(h) => portal.set({ hito: h })} />
            <PafSigue sigue={sigue} onAccion={hacerSigue} />
          </>}
      {resumen}

      <PanelHeader portal={portal} project={project} studio={project.clientName} phone={project.clientPhone} preview={verPreview} onTogglePreview={togglePreview} />
      {!ancho && showPreview && portal.published && <PortalPreview portal={portal.published} />}

      {/* Quién mueve: le toca al estudio (con lo del paso a un toque), nos toca, listo. En el celular, plegado en una línea */}
      {celu && (
        <button type="button" onClick={() => setVerCarriles((v) => !v)} aria-expanded={verCarriles}
          className="cd-card flex min-h-[48px] w-full items-center gap-3 px-4 text-left text-sm text-[var(--text-primary)]">
          <span className="flex-1">Le toca a {nombre || 'el estudio'} · <b className="tabular-nums">{suyasAbiertas}</b> <span className="text-[var(--text-tertiary)]">·</span> Nos toca · <b className="tabular-nums">{nuestrasAbiertas}</b></span>
          <ChevronDown className={`h-4 w-4 text-[var(--text-tertiary)] transition ${verCarriles ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      )}
      {(!celu || verCarriles) && <div className="carriles-compactos">
      <PafCarriles project={project} onIr={(d) => ir(SECCION_VIEJA[d] || (d as Section))} sugeridos={sugeridos} quien={nombre || undefined}
        onRecordar={(titulo, fecha) => recordar([{ titulo, fecha }])}
        onEntregar={(id, titulo) => setPreset({ modo: 'entregar', entregaId: id, titulo, n: Date.now() })} />
      </div>}

      {/* La mesa: entregarle, pedirle o contarle algo, con el WhatsApp listo. En el celular, cerrada en un botón */}
      {celu && !verMesa && (
        <button type="button" onClick={() => setVerMesa(true)} aria-expanded={false}
          className="cd-card flex min-h-[48px] w-full items-center gap-2 px-4 text-left text-sm font-semibold text-[var(--text-primary)]">
          <Package className="h-4 w-4 text-[#3DD68C]" aria-hidden /><span className="flex-1">Entregar · Pedir · Contar</span><ChevronDown className="h-4 w-4 text-[var(--text-tertiary)]" aria-hidden />
        </button>
      )}
      {(!celu || verMesa) && <div className="space-y-2.5">
        {celu && <button type="button" onClick={() => setVerMesa(false)} className="text-xs text-[var(--text-secondary)] underline-offset-2 hover:underline">Cerrar la mesa</button>}
        <PafMesa project={project} meetings={meetings} onUpdateProject={onUpdateProject} preset={preset}
          mensajes={armarMensajes(project, portal.published)}
          onCompleto={(m) => quick(m === 'entregar' ? { id: 'entrega', section: 'entregas' } : m === 'pedir' ? { id: 'tarea', section: 'ahora' } : { id: 'anuncio', section: 'portal' })}
          extras={[
            { id: 'acuerdo', label: 'Pegar charla', icon: MessageCircle, on: adding === 'acuerdo', onClick: () => quick({ id: 'acuerdo', section: 'reuniones' }) },
            { id: 'reunion', label: 'Reunión', icon: CalendarPlus, on: adding === 'reunion', onClick: () => quick({ id: 'reunion', section: 'reuniones' }) },
          ]}
          mas={[...ACCIONES, ...MAS].filter((q) => !['tarea', 'entrega', 'reunion', 'acuerdo'].includes(q.id) && (showAlta || !SOLO_PAF.includes(q.id)))
            .map((q) => ({ id: q.id, label: q.label, icon: q.icon, onClick: () => quick(q) }))} />
      </div>}
      {adding === 'biblioteca' && <PafBibliotecaPanel project={project} meetings={meetings} onUpdateProject={onUpdateProject} onClose={done} />}

      <div className={`grid items-start gap-4 ${ancho && celuAlLado ? 'grid-cols-[minmax(0,1fr)_380px]' : ''}`}>
      {/* Secciones del portal */}
      <div ref={sectionRef} className="cd-card scroll-mt-24 overflow-hidden">
        <nav className="flex gap-1.5 overflow-x-auto no-scrollbar border-b border-[var(--border-subtle)] p-2" aria-label="Secciones">
          {(Object.keys(SECTION_INFO) as Section[]).filter((s) => s !== 'plan' || showAlta).map((s) => {
            const SIcon = SECTION_INFO[s].icon;
            const on = section === s;
            return (
              <button key={s} type="button" onClick={() => { setSection(s); setAdding(null); }} aria-current={on ? 'page' : undefined}
                className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${on ? 'bg-[var(--text-primary)] text-[var(--bg-surface)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'}`}>
                <SIcon className="h-4 w-4" />{SECTION_INFO[s].label}
                {counts[s] ? <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${s === 'ahora' ? 'bg-amber-400 text-zinc-900' : on ? 'bg-[var(--bg-surface)]/20' : 'bg-[var(--bg-surface-muted)]'}`}>{counts[s]}</span> : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 sm:p-5 space-y-4">
          <p className="flex items-center gap-2 text-xs text-[var(--text-tertiary)]"><Icon className="w-3.5 h-3.5 shrink-0" />{info.hint}</p>

          {section === 'plan' && (
            <PafPlanSection project={project} meetings={meetings} onUpdateProject={onUpdateProject} onAddTask={onAddTask}
              onAgendar={(t) => { setSugerida(t); setSection('reuniones'); setAdding('reunion'); requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }}
              onVer={(s) => setSection(s === 'tareas' ? 'ahora' : s)}
              onConfirmarHito={(n, evidencia, etapa) => {
                const titulos = hitosDe('presencia', etapa);
                const pafHitos = confirmarHito(project.pafHitos || [], n, evidencia, etapa);
                const updates = { pafHitos, ...conHistorial(project, `Hito confirmado: ${titulos[n - 1]} — ${evidencia}`) };
                onUpdateProject(project.id, updates);
                if (etapa === (project.pafEtapa || 'presencia') && portal.draft.hito <= n && n < titulos.length) portal.set({ hito: n + 1 });
                republishIfPublished({ ...project, ...updates }, meetings).catch(() => undefined);
                hapticFeedback.success();
              }}
              onActivarEtapa={(etapa) => {
                // La etapa empieza porque vos la activás: hito 1 de esa etapa
                const updates = { pafEtapa: etapa, pafEtapasInicio: { ...project.pafEtapasInicio, [etapa]: new Date().toLocaleDateString('en-CA') }, ...conHistorial(project, `Empezó la etapa ${ETAPAS.find((x) => x.id === etapa)!.label}`) };
                onUpdateProject(project.id, updates);
                portal.set({ hito: 1 });
                republishIfPublished({ ...project, ...updates, pafPortal: { ...portal.draft, hito: 1 } }, meetings).catch(() => undefined);
                hapticFeedback.success();
              }} />
          )}

          {section === 'portal' && (
            <>

              <Card id="paf-portal" title="Su portal" hint="Un aviso va arriba de todo. Abajo, links, videos, archivos, textos y lo que le habilitás de la Biblioteca. El ojo muestra u oculta; las flechas ordenan." action={adding !== 'bloque' && <SmallButton onClick={() => setAdding('bloque')}>+ Al portal</SmallButton>}>
                <div className="space-y-1.5 rounded-lg border border-amber-400/20 bg-amber-400/[0.03] p-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-[var(--semantic-amber)]">Aviso fijado arriba</p>
                    {adding !== 'anuncio' && <SmallButton onClick={() => setAdding('anuncio')}>+ Aviso</SmallButton>}
                  </div>
                {(project.pafAnuncios || []).length > 0 || adding === 'anuncio'
                  ? <PafAnnouncements project={project} meetings={meetings} onUpdateProject={onUpdateProject} showForm={adding === 'anuncio'} onDone={done} bare />
                  : <p className="text-[11px] text-[var(--text-tertiary)]">Sin aviso. Sirve para lo importante de la semana.</p>}
                </div>
                <PafBloques project={project} meetings={meetings} onUpdateProject={onUpdateProject} open={adding === 'bloque'} onDone={done} />
              </Card>

              {showAlta && <>
              <Card id="paf-semana" title="Esta semana" action={adding !== 'semana' && <SmallButton onClick={() => setAdding('semana')}>{hasWeek ? 'Editar' : '+ Foco y objetivos'}</SmallButton>}>
                {adding === 'semana' ? (
                  <div className="space-y-2">
                    <textarea className={input} rows={2} value={portal.draft.resumen} placeholder="Foco de la semana (lo lee arriba de todo)" onChange={(e) => portal.set({ resumen: e.target.value })} />
                    <PafWeekGoals project={project} publishedId={portal.published?.clienteId} />
                    <SmallButton onClick={done}>Listo</SmallButton>
                  </div>
                ) : hasWeek ? <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line line-clamp-3">{portal.draft.resumen}</p> : <Empty>Sin foco cargado: no se muestra.</Empty>}
              </Card>

              </>}
              <Card title="Mientras tanto, nosotros" hint="Opcional. Lo que querés contarle que estás haciendo, una línea por cosa. Si lo dejás vacío no aparece en su portal.">
                <textarea className={input} rows={2} value={portal.draft.nosotros || ''} placeholder="Ej: Estamos armando tu kit de presencia: te lo mostramos la semana que viene." onChange={(e) => portal.set({ nosotros: e.target.value })} />
              </Card>

              {showAlta && <>
              <Card title="Tus números" hint="Solo los reales, con fuente y período. El cliente los ve si prendés “Tus números” en Ajustes.">
                <NumerosEditor draft={portal.draft} onChange={portal.set} />
              </Card>

              <Card id="paf-reporte" title="Reporte del viernes" hint="Se arma con lo que cargaste en la semana. Los números los ponés vos." action={adding !== 'reporte' && <SmallButton onClick={() => setAdding('reporte')}>Armar reporte</SmallButton>}>
                <PafReportes project={project} meetings={meetings} onUpdateProject={onUpdateProject} open={adding === 'reporte'} onOpen={(o) => setAdding(o ? 'reporte' : null)} />
              </Card>
              </>}

              <PafHitosCard project={project} meetings={meetings} hito={portal.draft.hito} mostrarAvance={portal.draft.mostrarAvance !== false}
                onSetHito={(n) => portal.set({ hito: n })} onToggleAvance={(v) => portal.set({ mostrarAvance: v })} onUpdateProject={onUpdateProject} recorrido={showAlta ? 'presencia' : 'web'} etapa={project.pafEtapa || 'presencia'} />
            </>
          )}

          {section === 'ahora' && (
            <>
              {showAlta && <AltaStatus pedido={portal.pedido} carpeta={project.pafDrive?.carpetaCompartida} />}
              <TareasAhora metodo={showAlta} work={work} meetings={meetings} onUpdateProject={onUpdateProject} adding={adding === 'tarea'} onAdding={(o) => setAdding(o ? 'tarea' : null)} />
            </>
          )}

          {section === 'reuniones' && (
            <PafMeetingsSection project={project} meetings={meetings} onAddMeeting={onAddMeeting} onUpdateMeeting={onUpdateMeeting} onToggleMeeting={onToggleMeeting} onDeleteMeeting={onDeleteMeeting} onUpdateProject={onUpdateProject}
              linkReunion={portal.draft.linkReunion || ''} onLinkReunion={(v) => portal.set({ linkReunion: v })}
              reunionesAcordadas={portal.draft.reunionesAcordadas} onReunionesAcordadas={(n) => portal.set({ reunionesAcordadas: n })}
              scheduling={adding === 'reunion'} onScheduling={(o) => { setAdding(o ? 'reunion' : null); if (!o) setSugerida(null); }} sugerida={sugerida}
              writingSummary={adding === 'acuerdo'} onWritingSummary={(o) => setAdding(o ? 'acuerdo' : null)} />
          )}

          {section === 'entregas' && (
            <Card id="paf-entregas" title="Entregas" action={adding !== 'entrega' && <SmallButton onClick={() => setAdding('entrega')}>+ Entrega</SmallButton>}>
              {work.deliveries.length || adding === 'entrega' ? <Deliveries work={work} showForm={adding === 'entrega'} onDone={done} /> : <Empty>Sin entregas todavía.</Empty>}
            </Card>
          )}

          {section === 'portal' && (
            <Card id="paf-accesos" title="Accesos" hint="Pegá el link: el https, el nombre y el ícono se completan solos. La carpeta interna y la ficha nunca se publican.">
              <AccessEditor items={accesos} privados={portal.privados} startAdding={adding === 'acceso'} onChange={(list) => { portal.set({ accesos: list }); }} />
            </Card>
          )}
          {section === 'portal' && (
            <Card title="Bienvenida, contenido y materiales" hint="Botones directos: el cliente no tiene que buscar en Drive.">
              <PortalLinksEditor draft={portal.draft} onChange={portal.set} />
            </Card>
          )}

          {section === 'ajustes' && (
            <>
              <PausaCard pausa={portal.draft.pausa} onChange={(pausa) => {
                portal.set({ pausa });
                onUpdateProject(project.id, conHistorial(project, pausa ? `En pausa desde ${pausa.desde}${pausa.hasta ? ` hasta ${pausa.hasta}` : ''}` : 'Sale de la pausa'));
              }} />
              <Card title="Qué ve tu cliente" hint="Prendé solo lo que quieras mostrar. Lo apagado no se manda a su portal.">
                <PortalSectionsToggles draft={portal.draft} onChange={portal.set} />
              </Card>
              <BrandBlock portal={portal} studio={project.clientName} />
              <Card title="Quién puede entrar" hint="Solo estos correos, con su cuenta de Google. El del alta se agrega solo.">
                <label className="block text-[11px] text-[var(--text-secondary)]">ID del cliente
                  <input className={`${input} font-mono`} value={portal.clienteId} disabled={!!portal.published} placeholder={showAlta ? 'PAF-002' : 'Se asigna solo al publicar (WEB-001)'} onChange={(e) => portal.setClienteId(e.target.value.toUpperCase())} />
                </label>
                <label className="block text-[11px] text-[var(--text-secondary)] mt-2">Correos autorizados
                  <input className={input} value={portal.emailsText} placeholder="estudio@gmail.com, socia@gmail.com" onChange={(e) => portal.setEmailsText(e.target.value)} />
                </label>
              </Card>
              <Card title="Tu WhatsApp" hint="Para el botón «Hablar con Juan». Es uno solo para todos los clientes.">
                <WhatsappField value={portal.whatsapp} onSave={portal.saveWhatsapp} />
              </Card>
              {showAlta && (
                <Card title="Alta del estudio">
                  <PafAltaNueva project={project} meetings={meetings} onUpdateProject={onUpdateProject} />
                  {/* El alta con Tally y la planilla, para los clientes sin el alta nueva */}
                  {!project.pafAltaNueva && <PafAltaCard project={project} onUpdateProject={onUpdateProject} />}
                </Card>
              )}
              {portal.published && (
                <div className="rounded-xl border border-rose-500/20 p-3 flex items-center gap-3">
                  <p className="flex-1 text-[11px] text-[var(--text-secondary)]">Despublicar: el cliente deja de ver su portal.</p>
                  <button type="button" onClick={portal.unpublish} disabled={portal.busy} className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold text-[var(--semantic-red)] hover:bg-rose-500/10">Despublicar</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {/* Así lo ve el estudio, en vivo (pantallas grandes) */}
      {portal.published && (
        <aside aria-label={`Así lo ve ${project.clientName}`} className={ancho && celuAlLado ? 'sticky top-4' : 'hidden'}>
          <div className="mb-3 flex items-center justify-between">
            <span className="font-display text-lg font-bold text-[var(--text-primary)]">Así lo ve {project.clientName}</span>
            <span className="flex items-center gap-1.5 text-xs text-[#2FB878]"><span className="h-2 w-2 rounded-full bg-[#3DD68C]" />en vivo</span>
          </div>
          <PortalPreview portal={portal.published} />
        </aside>
      )}
      </div>

      <SaveBar portal={portal} />
    </div>
  );
};

/** Bloque de una sección: título, ayuda corta y la acción a la derecha */
function Card({ id, title, hint, action, tone, children }: { id?: string; title: string; hint?: string; action?: React.ReactNode; tone?: 'amber'; children: React.ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-24 rounded-[20px] border p-4 sm:p-5 space-y-3 ${tone === 'amber' ? 'border-amber-400/30 bg-amber-400/[0.04]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'}`}>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-display text-[17px] font-bold leading-tight text-[var(--text-primary)]">{title}</h3>
          {hint && <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-tertiary)]" title={hint}>{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function SmallButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className="inline-flex h-9 shrink-0 items-center rounded-xl border border-[var(--border-strong)] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]">{children}</button>;
}

/** Pausa acordada: su portal dice "en pausa" y no le muestra pendientes. Nada se borra. */
function PausaCard({ pausa, onChange }: { pausa?: PafPortalDraft['pausa']; onChange: (p: PafPortalDraft['pausa']) => void }) {
  const hoy = new Date().toLocaleDateString('en-CA');
  const [hasta, setHasta] = useState(pausa?.hasta || '');
  return (
    <Card title={pausa ? 'En pausa' : 'Pausa'} hint={pausa ? `Desde el ${pausa.desde}${pausa.hasta ? ` hasta el ${pausa.hasta}` : ', sin fecha de vuelta'}. Su portal dice que frenamos, como acordaron, y no le muestra pendientes.` : 'Si frena por un tiempo (vacaciones, obra, plata): su portal dice "en pausa" y no le pide nada. Lo hecho sigue ahí.'} tone={pausa ? 'amber' : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        {!pausa && <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">Hasta (opcional)
          <input type="date" className={`${input} w-40`} value={hasta} min={hoy} onChange={(e) => setHasta(e.target.value)} />
        </label>}
        {pausa
          ? <SmallButton onClick={() => onChange(null)}>Sacar la pausa</SmallButton>
          : <SmallButton onClick={() => onChange({ desde: hoy, ...(hasta ? { hasta } : {}) })}>Pausar</SmallButton>}
      </div>
    </Card>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] text-[var(--text-tertiary)]">{children}</p>;
}

// ---------- Guardar y publicar ----------

/** Barra fija abajo: si el cliente ya ve lo último, o qué falta. El botón publica en el momento. */
function SaveBar({ portal }: { portal: ReturnType<typeof usePortalDraft> }) {
  const { published, pending, dirty, busy, errors, savedAt } = portal;
  if (published === undefined) return null;
  const hora = (d: Date) => d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  const last = savedAt || (published ? new Date(published.actualizadoEn) : null);
  const state = errors.length ? { icon: <CircleAlert className="w-4 h-4 text-[var(--semantic-red)]" />, text: `No se publicó: ${errors[0]}` }
    : busy || pending ? { icon: <Loader2 className="w-4 h-4 animate-spin text-[var(--text-secondary)]" />, text: 'Guardando…' }
    : !published ? { icon: <Radio className="w-4 h-4 text-[var(--semantic-amber)]" />, text: 'Tu cliente todavía no ve nada' }
    : dirty ? { icon: <CircleAlert className="w-4 h-4 text-[var(--semantic-amber)]" />, text: 'Guardado. Le llega cuando salís del campo' }
    : { icon: <Check className="w-4 h-4 text-[var(--semantic-green)]" />, text: `Guardado · tu cliente lo ve desde las ${last ? hora(last) : ''}` };
  // El botón aparece solo si hay algo para publicar (o un error para reintentar)
  const conBoton = !published || dirty || errors.length > 0;
  return (
    <div className="sticky bottom-24 lg:bottom-4 z-10 flex items-center gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3 py-2.5 shadow-lg shadow-black/40 backdrop-blur" role="status">
      {state.icon}
      <span className="flex-1 min-w-0 text-xs text-[var(--text-primary)]">{state.text}</span>
      {conBoton && <button type="button" onClick={portal.publish} disabled={busy} className="btn-solid-primary shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs">
        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{published ? 'Publicar cambios' : 'Publicar portal'}
      </button>}
    </div>
  );
}

// ---------- Marca del cliente ----------

function BrandBlock({ portal, studio }: { portal: ReturnType<typeof usePortalDraft>; studio: string }) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { logo, marca } = portal.draft;
  const upload = async (file?: File) => {
    if (!file) return;
    setError(''); setLoading(true);
    try {
      const r = await shrinkLogo(file);
      portal.set({ logo: r.dataUrl, ...(r.color && !marca ? { marca: r.color } : {}) });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] p-3">
      <button type="button" onClick={() => fileRef.current?.click()} className="relative flex w-14 h-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--border-strong)] bg-white/[0.03] hover:border-[var(--border-strong)]" aria-label="Subir logo">
        {loading ? <Loader2 className="w-4 h-4 animate-spin text-[var(--text-secondary)]" /> : logo ? <img src={logo} alt={`Logo de ${studio}`} className="max-w-full max-h-full object-contain p-1.5" /> : <ImagePlus className="w-5 h-5 text-[var(--text-tertiary)]" />}
      </button>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-[var(--text-primary)]">Marca del cliente</p>
        <p className="text-[11px] text-[var(--text-tertiary)]">{logo ? 'Aparece arriba en su portal y en la pestaña.' : 'Subí su logo: se achica solo y le da su identidad al portal.'}</p>
        {error && <p role="alert" className="text-[11px] text-[var(--semantic-red)]">{error}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
          <button type="button" onClick={() => fileRef.current?.click()} className="font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">{logo ? 'Cambiar logo' : 'Subir logo'}</button>
          {logo && <button type="button" onClick={() => portal.set({ logo: undefined })} className="text-[var(--text-tertiary)] hover:text-[var(--semantic-red)]">Quitar</button>}
          <label className="ml-auto inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            Color
            <input type="color" value={marca || '#a1a1aa'} onChange={(e) => portal.set({ marca: e.target.value })} className="w-6 h-6 cursor-pointer rounded border border-[var(--border-strong)] bg-transparent p-0" aria-label="Color de su marca" />
          </label>
          {marca && <button type="button" onClick={() => portal.set({ marca: undefined })} className="text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]">Sin color</button>}
        </div>
      </div>
    </div>
  );
}

/**
 * El portal tal como lo ve el cliente, en vivo, dentro de la ficha. Se dibuja acá mismo con lo
 * publicado (sin marco aparte: así no pide login). El transform hace que el botón fijo de
 * WhatsApp quede dentro del celular y no flotando sobre el CRM.
 */
function PortalPreview({ portal }: { portal: PafPortalDoc }) {
  return (
    <figure className="mx-auto w-full max-w-[400px]">
      <div className="h-[640px] overflow-y-auto overscroll-contain rounded-[28px] border-[6px] border-[var(--border-subtle)] bg-[var(--bg-app)] shadow-2xl [transform:translateZ(0)]">
        <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="w-4 h-4 animate-spin text-[var(--text-tertiary)]" /></div>}>
          <PortalPreviewScreen portal={portal} />
        </Suspense>
      </div>
      <figcaption className="mt-2 text-center text-[11px] text-[var(--text-tertiary)]">Así lo ve ahora. Se actualiza solo; los botones no hacen nada acá.</figcaption>
    </figure>
  );
}

/** Celular (menos de 768 px): ahí lo del medio se pliega */
function useCelu() {
  const q = '(max-width: 767px)';
  const [ok, setOk] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setOk(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return ok;
}

/** Pantalla ancha (desde 1280 px): ahí el celular va al costado */
function useAncho() {
  const q = '(min-width: 1280px)';
  const [ok, setOk] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setOk(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return ok;
}

// ---------- Encabezado ----------

function PanelHeader({ portal, project, studio, phone, preview, onTogglePreview }: { portal: ReturnType<typeof usePortalDraft>; project: Project; studio: string; phone?: string; preview: boolean; onTogglePreview: () => void }) {
  const { published } = portal;
  const viewUrl = published ? `/portal?ver=${encodeURIComponent(published.clienteId)}` : '';
  const updated = published ? new Date(published.actualizadoEn) : null;
  const when = updated ? (Date.now() - updated.getTime() < 60000 ? 'recién' : updated.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) : '';

  if (published === undefined) return <div className="h-16 rounded-xl border border-[var(--border-subtle)] animate-pulse" aria-hidden />;

  return (
    <div className={`rounded-xl border p-3 space-y-3 ${published ? 'border-emerald-500/25 bg-emerald-500/[0.04]' : 'border-amber-400/40 bg-amber-400/[0.06]'}`}>
      {published ? (
        <div className="flex items-start gap-2.5">
          <span className="relative mt-1 flex w-2 h-2" aria-hidden>
            <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping" />
            <span className="relative inline-flex w-2 h-2 rounded-full bg-emerald-500" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)]">En vivo: lo que cargues acá le llega solo</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Última actualización {when} · {published.emailsAutorizados.length} {published.emailsAutorizados.length === 1 ? 'correo puede' : 'correos pueden'} entrar</p>
          </div>
          <span className="text-[10px] font-mono text-[var(--text-tertiary)]">{published.clienteId}</span>
        </div>
      ) : (
        <div className="flex items-start gap-2.5">
          <Radio className="mt-0.5 w-4 h-4 shrink-0 text-[var(--semantic-amber)]" aria-hidden />
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">{studio} todavía no ve nada de esto</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Publicá el portal una vez. Desde ahí, cada anuncio, tarea, acceso, entrega o reunión que cargues le aparece solo.</p>
            </div>
            <label className="block text-[11px] text-[var(--text-secondary)]">Correos que pueden entrar (cuenta de Google)
              <input className={input} value={portal.emailsText} placeholder="estudio@gmail.com, socia@gmail.com" onChange={(e) => portal.setEmailsText(e.target.value)} />
            </label>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!published && (
          <button type="button" onClick={portal.publish} disabled={portal.busy} className="btn-solid-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs">
            {portal.busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Publicar portal ahora
          </button>
        )}
        {published && (
          <a href={viewUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] px-3 py-1.5 text-xs font-bold" title={`Así ve ${studio} su portal (solo lectura)`}>
            <Eye className="w-3.5 h-3.5" /> Ver como cliente
          </a>
        )}
        {published && (
          <button type="button" onClick={onTogglePreview} aria-pressed={preview} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${preview ? 'bg-[var(--solid-contrast-bg)] text-[var(--solid-contrast-text)]' : 'bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]'}`}>
            <Smartphone className="w-3.5 h-3.5" /> {preview ? 'Cerrar vista previa' : 'Vista previa'}
          </button>
        )}
        {published && phone && whatsappDigits(phone).length >= 10 && <AvisarleMenu project={project} published={published} phone={whatsappDigits(phone)} />}
        <button type="button" onClick={portal.copyLink} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] px-3 py-1.5 text-xs font-bold">
          <Copy className="w-3.5 h-3.5" /> Copiar enlace
        </button>
      </div>
      {portal.errors.length > 0 && <ul role="alert" className="text-[11px] text-[var(--semantic-red)] space-y-0.5">{portal.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {portal.notice && <p role="status" className="text-[11px] text-[var(--semantic-green)]">{portal.notice}</p>}
    </div>
  );
}

function Block({ title, hint, badge, children }: { title: string; hint?: string; badge?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div>
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">{title}{badge}</h3>
        {hint && <p className="text-[11px] text-[var(--text-tertiary)]">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

// ---------- Borrador del portal (se guarda solo) ----------

function usePortalDraft(project: Project, meetings: AgendaMeeting[], onUpdateProject: Props['onUpdateProject'], webId = false) {
  const [clienteId, setClienteId] = useState(project.pafClienteId || '');
  const [draft, setDraft] = useState<PafPortalDraft>(() => project.pafPortal || emptyPortalDraft(project.clientEmail));
  const [emailsText, setEmailsText] = useState((project.pafPortal?.emails || draft.emails).join(', '));
  const [published, setPublished] = useState<PafPortalDoc | null | undefined>(undefined);
  const [pedido, setPedido] = useState<PafPedidoAlta | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  // Cambios esperando el guardado automático, y la última vez que el cliente recibió algo
  const [pending, setPending] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  const savedId = project.pafClienteId && CLIENTE_ID_RE.test(project.pafClienteId) ? project.pafClienteId : '';
  useEffect(() => {
    if (!savedId) { setPublished(null); return; }
    return subscribePafPortal(savedId, setPublished);
  }, [savedId]);
  useEffect(() => subscribePedidoDeProyecto(project.id, setPedido), [project.id]);
  // Para publicar junto: objetivos de la semana (panel del estudio) y tu WhatsApp
  const [panel, setPanel] = useState<ClientPanel | null>(null);
  const [config, setConfig] = useState<{ whatsapp?: string }>({});
  useEffect(() => subscribePanelOfProject(project.id, setPanel), [project.id]);
  useEffect(() => subscribePafConfig(setConfig), []);

  // El ID que asigna el alta llega después: si todavía no se publicó, lo toma
  useEffect(() => {
    if (project.pafClienteId && !published) setClienteId(project.pafClienteId);
  }, [project.pafClienteId, published]);
  // Alta hecha pero el ID no quedó en la ficha: lo toma del pedido
  useEffect(() => {
    if (!project.pafClienteId && pedido?.clienteId) setClienteId((c) => (CLIENTE_ID_RE.test(c) ? c : pedido.clienteId!));
  }, [project.pafClienteId, pedido?.clienteId]);

  // El correo del alta entra al portal solo si todavía no hay ninguno: si lo corregiste a mano
  // (por ejemplo, lo habías cargado mal), no vuelve a aparecer cada vez que abrís la ficha.
  const altaEmail = pedido?.email;
  useEffect(() => {
    if (altaEmail) setEmailsText((t) => (normalizeEmails(t).length ? t : altaEmail));
  }, [altaEmail]);

  // La carpeta del estudio que pegás en el alta pasa a "Tu carpeta" si está vacía
  const sharedFolder = project.pafDrive?.carpetaCompartida;
  useEffect(() => {
    if (sharedFolder) setDraft((d) => (d.enlaces.carpeta ? d : { ...d, enlaces: { ...d.enlaces, carpeta: sharedFolder } }));
  }, [sharedFolder]);

  // Cuando el script devuelve las carpetas del alta: se guardan en la ficha y se reparten en el
  // portal (tu carpeta, Para completar, Materiales y sus subcarpetas, Resultados) y en las tareas
  // que abren un archivo (el Excel). Solo lo nuevo: si después sacás un acceso, no vuelve.
  const alta = pedido?.alta;
  const altaKey = JSON.stringify(alta || {});
  useEffect(() => {
    if (!alta?.carpetaCompartida) return;
    const r = aplicarAlta(project, { ...draft, accesos: draftAccesos(draft) }, alta, newItemId);
    if (!r) return;
    // La primera vez que llegan las carpetas se habilitan solas sus primeras tareas
    const primeraVez = !project.pafDrive?.carpetaCompartida;
    const base = r.pafTareas || project.pafTareas;
    const habilitadas = primeraVez ? habilitarConCarpetas(base, new Date().toISOString(), newItemId) : null;
    const pafTareas = habilitadas || r.pafTareas;
    const updates: Partial<Project> = {
      pafDrive: r.pafDrive,
      ...(pafTareas ? { pafTareas } : {}),
      ...(habilitadas ? conHistorial(project, 'Llegaron sus carpetas: se habilitaron sus primeras tareas') : {}),
    };
    onUpdateProject(project.id, updates);
    if (pafTareas) republishIfPublished({ ...project, ...updates }, meetings).catch(() => undefined);
    setDraft((d) => aplicarAlta(project, { ...d, accesos: draftAccesos(d) }, alta, newItemId)?.draft || d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [altaKey]);

  // Guardado automático en la ficha (no publica)
  const current = useMemo(() => ({ ...draft, emails: normalizeEmails(emailsText) }), [draft, emailsText]);
  // Solo guarda si algo cambió de verdad (abrir la ficha no escribe nada)
  const snapshot = (d: PafPortalDraft) => { const { publishedAt: _p, ...rest } = d; return JSON.stringify(rest); };
  const lastSaved = useRef(snapshot(current));
  // Lo último de cada render, para que el guardado diferido (que vive entre renders) use datos frescos
  const ultimo = useRef({ current, project, meetings, clienteId, published, privados: [] as (string | undefined)[] });
  ultimo.current = { current, project, meetings, clienteId, published, privados: [pedido?.alta?.carpetaInterna, pedido?.alta?.ficha] };
  const montado = useRef(true);
  // Guarda en la ficha a los 2 s sin cambios y publica al salir del campo (no a mitad de palabra)
  const diferido = useRef<ReturnType<typeof crearGuardadoDiferido> | null>(null);
  if (!diferido.current) {
    diferido.current = crearGuardadoDiferido({
      guardar: () => {
        const u = ultimo.current;
        const snap = snapshot(u.current);
        if (montado.current) setPending(false);
        if (snap === lastSaved.current) return false;
        lastSaved.current = snap;
        onUpdateProject(u.project.id, { pafPortal: { ...u.current, publishedAt: u.project.pafPortal?.publishedAt } });
        return true;
      },
      puedePublicar: () => !!ultimo.current.published,
      escribiendo: () => typeof document !== 'undefined' && esCampoDeTexto(document.activeElement),
      publicar: () => {
        // Si el portal ya está publicado, el cambio se publica solo (sin "Publicar cambios")
        const u = ultimo.current;
        const r = portalFromProject(u.project, u.meetings, u.current, u.clienteId, new Date(), u.privados);
        if ('errors' in r) { if (montado.current) setErrors(r.errors); return; }
        if (montado.current) setErrors([]);
        publishPafPortal(r.doc).then(() => { if (montado.current) setSavedAt(new Date()); }).catch(() => { if (montado.current) setErrors(['Se guardó, pero no se pudo actualizar el portal. Tocá «Publicar cambios».']); });
      },
    });
  }
  useEffect(() => {
    const snap = snapshot(current);
    if (snap === lastSaved.current) { if (!diferido.current!.pendiente()) setPending(false); return; }
    setPending(true);
    diferido.current!.cambio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);
  // Al salir de un campo de texto se publica; al cerrar la ficha, también
  useEffect(() => {
    montado.current = true;
    const onSalir = (e: FocusEvent) => { if (esCampoDeTexto(e.target)) setTimeout(() => diferido.current?.salirDelCampo(), 0); };
    document.addEventListener('focusout', onSalir);
    return () => { document.removeEventListener('focusout', onSalir); diferido.current?.cerrar(); montado.current = false; };
  }, []);

  // Si el portal cambió desde afuera (el alta que completó el estudio, Copiloto, otra pestaña),
  // el borrador lo toma: así el próximo cambio tuyo no publica una versión vieja.
  useEffect(() => {
    const ext = project.pafPortal;
    if (!ext || pending) return;
    const snap = snapshot(ext);
    if (snap === lastSaved.current) return;
    lastSaved.current = snap;
    setDraft(ext);
    setEmailsText((ext.emails || []).join(', '));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.pafPortal]);

  // Si cambia la próxima reunión en la agenda, el portal publicado se actualiza solo
  const today = new Date().toLocaleDateString('en-CA');
  // Lo que sale de la agenda (próxima reunión, la que está por confirmar y cuántas van):
  // si cambia, el portal publicado se actualiza solo
  const agendaDoc = (() => { const r = portalFromProject(project, meetings); return 'doc' in r ? r.doc : null; })();
  const agendaKey = (d: Pick<PafPortalDoc, 'proximaReunion' | 'reunionPorConfirmar' | 'reunionesAcuerdo'> | null | undefined) =>
    JSON.stringify([d?.proximaReunion ?? null, d?.reunionPorConfirmar ?? null, d?.reunionesAcuerdo ?? null]);
  const nextKey = agendaKey(agendaDoc);
  const publishedKey = agendaKey(published);
  useEffect(() => {
    if (!published || !project.pafPortal?.publishedAt || !agendaDoc || publishedKey === nextKey) return;
    publishPafPortal(agendaDoc).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextKey, publishedKey]);

  const privados = [pedido?.alta?.carpetaInterna, pedido?.alta?.ficha];
  const set = (patch: Partial<PafPortalDraft>) => { setDraft((d) => ({ ...d, ...patch })); setNotice(''); };

  const publish = async () => {
    hapticFeedback.light();
    setBusy(true); setErrors([]); setNotice('');
    try {
      // Cliente Web sin ID: se le da el próximo WEB-### (no pasa por el alta de Tally)
      let id = clienteId.trim().toUpperCase();
      let altaNueva = false;
      if (webId && !CLIENTE_ID_RE.test(id)) { id = await suggestNextWebClienteId(); setClienteId(id); }
      // PAF sin ID: se hace el alta como al crear un cliente (ID + link de Tally + registro en la Sheet)
      else if (!webId && !CLIENTE_ID_RE.test(id)) {
        if (pedido?.clienteId) id = pedido.clienteId;
        else {
          const nuevo = await suggestNextClienteId(false);
          const email = normalizeEmails(emailsText)[0] || project.clientEmail || '';
          const built = buildPedidoAlta({ projectId: project.id, clienteId: nuevo, estudio: project.clientName, contacto: project.ownerName || project.clientName, email, zonaHoraria: 'America/Argentina/Buenos_Aires', prueba: false });
          if ('errors' in built) { setErrors(built.errors.map((e) => `Para darle su ID: ${e}`)); return; }
          await createPedidoAlta(project.pafAltaNueva ? { ...built.pedido, estado: 'registrado' } : built.pedido);
          id = nuevo; altaNueva = true;
        }
        setClienteId(id);
      }
      const result = portalFromProject(project, meetings, current, id, new Date(), privados);
      if ('errors' in result) { setErrors(result.errors); return; }
      await publishPafPortal(result.doc);
      await publishPortalExtras(result.doc.clienteId, { objetivos: portalGoals(panel?.goals), contacto: { whatsapp: config.whatsapp || '' } });
      onUpdateProject(project.id, { pafClienteId: result.doc.clienteId, pafPortal: { ...current, publishedAt: result.doc.actualizadoEn } });
      lastSaved.current = snapshot(current); diferido.current?.limpiar(); setPending(false); setSavedAt(new Date());
      setNotice(altaNueva && project.pafAltaNueva
        ? `Publicado con el ID ${result.doc.clienteId}. Mandale el link del portal: lo primero que ve es "Completá tus datos" y, al mandarlos, se crean sus carpetas.`
        : altaNueva
        ? `Publicado con el ID ${result.doc.clienteId}. También quedó su link de Tally: lo mandás desde Ajustes → Alta, y al responder se crean sus carpetas.`
        : published ? '' : 'Publicado. Copiá el enlace y pasáselo por tu canal.');
    } catch {
      setErrors(['No se pudo publicar. Revisá la conexión y reintentá.']);
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async () => {
    if (!savedId || !window.confirm(`¿Despublicar el portal de ${project.clientName}? El estudio deja de verlo.`)) return;
    setBusy(true); setErrors([]); setNotice('');
    try {
      await unpublishPafPortal(savedId);
      // Sin fecha de publicación: los cambios de tareas ya no lo vuelven a publicar
      onUpdateProject(project.id, { pafPortal: { ...current, publishedAt: undefined } });
      setNotice('Portal despublicado.');
    } catch {
      setErrors(['No se pudo despublicar. Reintentá.']);
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    const url = `${window.location.origin}/portal`;
    try { await navigator.clipboard.writeText(url); setNotice('Enlace copiado. Pasáselo por tu canal.'); } catch { setNotice(url); }
  };

  return {
    draft, set, emailsText, setEmailsText, clienteId, setClienteId, published,
    pedido, privados, pending, savedAt, dirty: portalDirty(current, published, privados), busy, errors, notice, publish, unpublish, copyLink,
    whatsapp: config.whatsapp || '',
    saveWhatsapp: async (raw: string) => {
      const whatsapp = whatsappDigits(raw);
      if (raw.trim() && whatsapp.length < 10) { setErrors(['El WhatsApp tiene que tener código de área (ej. 11 2345 6789).']); return; }
      setErrors([]);
      await savePafConfig({ whatsapp });
      if (published) await publishPortalExtras(published.clienteId, { contacto: { whatsapp } });
      setNotice(whatsapp ? 'WhatsApp guardado: aparece en el portal de cada estudio cuando se publica.' : 'WhatsApp quitado.');
    },
  };
}

// ---------- Tareas y entregas ----------

function usePafWork(project: Project, meetings: AgendaMeeting[], onUpdateProject: Props['onUpdateProject']) {
  const tasks = project.pafTareas || [];
  const deliveries = project.pafEntregas || [];
  const [error, setError] = useState('');

  const save = (updates: Partial<Project>, ...historial: string[]) => {
    setError('');
    const all = { ...updates, ...(historial.length ? conHistorial(project, ...historial) : {}) };
    onUpdateProject(project.id, all);
    republishIfPublished({ ...project, ...all }, meetings).catch((e: Error) => setError(e.message));
  };
  const saveTasks = (pafTareas: PafTask[], ...historial: string[]) => save({ pafTareas }, ...historial);
  // Entregas: queda en el historial cuando se muestra o se aprueba
  const saveDeliveries = (pafEntregas: PafDelivery[]) => {
    const notas = pafEntregas.flatMap((d) => {
      const antes = deliveries.find((x) => x.id === d.id);
      const nombre = `${d.titulo}${d.version ? ` ${d.version}` : ''}`;
      return [
        ...(d.publicada && antes && !antes.publicada ? [`Entrega publicada: ${nombre}`] : []),
        ...(d.estado === 'aprobada' && antes && antes.estado !== 'aprobada' ? [`Entrega aprobada: ${nombre}`] : []),
        ...(d.estado === 'ajustes' && antes && antes.estado !== 'ajustes' ? [`Entrega con ajustes: ${nombre}`] : []),
      ];
    });
    save({ pafEntregas }, ...notas);
  };
  const update = (id: string, fn: (t: PafTask) => PafTask, nota?: (t: PafTask) => string) => {
    const t = tasks.find((x) => x.id === id);
    saveTasks(tasks.map((x) => (x.id === id ? fn(x) : x)), ...(t && nota ? [nota(t)] : []));
  };

  return {
    tasks, deliveries, error, saveDeliveries,
    /** Para el aviso de WhatsApp de cada entrega */
    contacto: (project.ownerName || project.clientName || '').split(' ')[0],
    resultados: project.pafDrive?.resultados,
    telefono: project.clientPhone,
    estudio: project.clientName,
    project,
    channel: suggestedChannel(tasks),
    enable: (id: string) => update(id, (t) => conPlazo({ ...t, estado: 'habilitada' as const, habilitadaEn: new Date().toISOString(), motivo: undefined }, new Date().toLocaleDateString('en-CA')), (t) => `Tarea habilitada: ${t.titulo}`),
    hide: (id: string) => update(id, (t) => ({ ...t, estado: 'borrador' })),
    approve: (id: string, canal: string) => update(id, (t) => approveTask(t, canal), (t) => `Tarea completada: ${t.titulo} (confirmada por ${canal})`),
    reopen: (id: string, motivo: string) => update(id, (t) => reopenTask(t, motivo), (t) => `Pidió ajustes en ${t.titulo}: ${motivo}`),
    /** La aprobó sin querer: vuelve a como estaba (sin "requiere ajustes") */
    unapprove: (id: string) => update(id, deshacerAprobacion, (t) => `Volvió a mostrarle: ${t.titulo} (la había aprobado sin querer)`),
    remove: (id: string) => saveTasks(tasks.filter((t) => t.id !== id)),
    /** Cambiar el texto o la fecha (las sugeridas se adaptan a cada cliente antes de habilitarlas) */
    edit: (id: string, patch: Pick<PafTask, 'titulo'> & Partial<Pick<PafTask, 'paraQue' | 'detalle' | 'fecha'>>) => update(id, (t) => {
      const { paraQue: _p, detalle: _d, fecha: _f, ...rest } = t;
      return { ...rest, titulo: patch.titulo, ...(patch.paraQue ? { paraQue: patch.paraQue } : {}), ...(patch.detalle ? { detalle: patch.detalle } : {}), ...(patch.fecha ? { fecha: patch.fecha } : {}) };
    }),
    /** En qué carta del portal va (vacío = la de su tema) */
    setCarta: (id: string, carta?: string) => update(id, (t) => conCarta(t, carta)),
    /** Una sola prioritaria: su carta va primero en "Ahora" */
    togglePrioritaria: (id: string) => saveTasks(tasks.map((t) => ({ ...t, prioritaria: t.id === id ? !t.prioritaria : false }))),
    add: (t: Omit<PafTask, 'id' | 'estado'>, visible = false) => saveTasks([...tasks, (visible ? conPlazo({ ...t, id: newItemId(), estado: 'habilitada' as const, habilitadaEn: new Date().toISOString() }, new Date().toLocaleDateString('en-CA')) : { ...t, id: newItemId(), estado: 'borrador' as const }) as PafTask]),
    /** Varias de una (plantilla de la etapa): ocultas o ya habilitadas */
    addMany: (list: Omit<PafTask, 'id' | 'estado'>[], enable: boolean) => {
      const now = new Date().toISOString();
      saveTasks([...tasks, ...list.map((t) => ({ ...t, id: newItemId(), estado: (enable ? 'habilitada' : 'borrador') as PafTaskState, ...(enable ? { habilitadaEn: now } : {}) }))]);
    },
  };
}
type Work = ReturnType<typeof usePafWork>;

/** Pone o saca la carta sin dejar campos vacíos (Firestore no acepta undefined) */
function conCarta<T extends { carta?: string }>(x: T, carta?: string): T {
  const { carta: _c, ...rest } = x;
  return (carta ? { ...rest, carta } : rest) as T;
}

/**
 * "Va en": la carta del portal donde el cliente ve esta tarea o entrega. Por defecto, la de su tema
 * (así la tarea y su devolución quedan juntas); se puede dejar sola, sumar a otra o inventar una.
 */
function CartaSelect({ item, tipo, work, onChange }: { item: { id: string; titulo: string; tema?: PafTask['tema']; carta?: string }; tipo: 't' | 'e'; work: Work; onChange: (carta?: string) => void }) {
  const libre = item.carta && item.carta !== CARTA_SOLA ? cartaDe(item, tipo).titulo : '';
  const value = item.carta === CARTA_SOLA ? CARTA_SOLA : libre;
  const temaTitulo = item.tema ? temaPorId(item.tema).titulo : '';
  const otras = cartasEnUso(work.tasks, work.deliveries).filter((x) => x !== temaTitulo || !!libre);
  return (
    <label className="inline-flex items-center gap-1 text-[10px] font-normal text-[var(--text-tertiary)]" title="En qué carta del portal lo ve el cliente. Lo que va en la misma carta se ve junto (la tarea y su devolución).">
      Va en
      <select aria-label="Carta del portal" value={value} onChange={(e) => {
        const v = e.target.value;
        if (v !== '__nueva') { onChange(v || undefined); return; }
        const nombre = window.prompt('Nombre de la carta (lo ve el cliente). Ej: Fotos del estudio')?.trim();
        if (nombre) onChange(nombre.slice(0, 80));
      }} className="max-w-[11rem] rounded-md bg-[var(--bg-app)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
        <option value="">{temaTitulo ? `Su tema: ${temaTitulo}` : 'Sola (carta propia)'}</option>
        {temaTitulo && <option value={CARTA_SOLA}>Sola (carta propia)</option>}
        {otras.map((x) => <option key={x} value={x}>{x}</option>)}
        <option value="__nueva">Otra carta nueva…</option>
      </select>
    </label>
  );
}

const ESTADO_TAREA: Record<PafTaskState, { label: string; dot: string }> = {
  borrador: { label: 'Sin mandar', dot: 'var(--text-tertiary)' },
  habilitada: { label: 'La tiene', dot: '#5AA9FF' },
  enviada: { label: 'Dice que terminó', dot: '#F5B942' },
  aprobada: { label: 'Lista', dot: '#3DD68C' },
};
const ddmm = (iso?: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const btnFuerte = 'inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold';
const btnSuave = 'inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 text-[13px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]';

/**
 * Las tareas del cliente, agrupadas por cómo están (diseño del 05/12/2026): lo que dice que terminó
 * arriba, después lo que tiene, lo que no le mandaste y lo listo (plegado).
 */
function TareasAhora({ metodo = true, work, meetings, onUpdateProject, adding, onAdding }: { metodo?: boolean; work: Work; meetings: AgendaMeeting[]; onUpdateProject: (id: string, updates: Partial<Project>) => void; adding: boolean; onAdding: (o: boolean) => void }) {
  const today = new Date().toLocaleDateString('en-CA');
  const paso = pasoAhora(work.project);
  const [biblio, setBiblio] = useState<Recurso[] | null>(null);
  useEffect(() => { loadBiblioteca().then(setBiblio).catch(() => setBiblio([])); }, []);
  const deAntes = (t: PafTask) => !!(t.tema && paso?.tema && t.tema !== paso.tema);
  const t = work.tasks;
  const revisar = t.filter((x) => x.estado === 'enviada');
  const laTiene = t.filter((x) => x.estado === 'habilitada').sort((a, b) => {
    const r = (x: PafTask) => (x.fecha && x.fecha < today ? 0 : x.prioritaria ? 1 : x.fecha ? 2 : 3);
    return r(a) - r(b) || (a.fecha || '').localeCompare(b.fecha || '');
  });
  const sinMandar = t.filter((x) => x.estado === 'borrador');
  const listas = t.filter((x) => x.estado === 'aprobada').sort((a, b) => (b.aprobacion?.fecha || '').localeCompare(a.aprobacion?.fecha || ''));
  const item = (x: PafTask) => <TaskItem key={x.id} t={x} work={work} deAntes={deAntes(x)} />;
  return (
    <div id="paf-tareas" className="scroll-mt-24 space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 font-display text-xl font-bold text-[var(--text-primary)]">Lo que le pediste</p>
        <button type="button" onClick={() => onAdding(!adding)} aria-expanded={adding} className={`${btnFuerte} bg-[var(--text-primary)] text-[var(--bg-surface)]`}><Plus className="h-4 w-4" />Pedirle algo</button>
      </div>
      {adding && <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3"><AddTask work={work} onDone={() => onAdding(false)} /></div>}
      {metodo && paso && biblio && <PafPedidos project={work.project} meetings={meetings} onUpdateProject={onUpdateProject} paso={paso} biblio={biblio} esAhora soloSinMandar />}
      {!t.length && !adding && <Empty>{metodo ? 'Todavía no le pediste nada. Lo del paso aparece arriba, en el tablero, a un toque; lo suelto, con «Pedirle algo».' : 'Todavía no le pediste nada. Textos, fotos o accesos: «Pedirle algo».'}</Empty>}
      <Grupo titulo="Dice que terminó" n={revisar.length} color="#F5B942">{revisar.map(item)}</Grupo>
      <Grupo titulo="La tiene" n={laTiene.length} color="#5AA9FF">{laTiene.map(item)}</Grupo>
      <Grupo titulo="Sin mandar" n={sinMandar.length} color="var(--text-tertiary)" plegado>{sinMandar.map(item)}</Grupo>
      <Grupo titulo="Listas" n={listas.length} color="#3DD68C" plegado nota="Si aprobaste una sin querer, «Volver a mostrársela».">{listas.map(item)}</Grupo>
      {work.error && <p role="alert" className="text-xs text-[var(--semantic-red)]">{work.error}</p>}
    </div>
  );
}

function Grupo({ titulo, n, color, plegado, nota, children }: { titulo: string; n: number; color: string; plegado?: boolean; nota?: string; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(!plegado);
  if (!n) return null;
  return (
    <section className="space-y-2">
      <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} className="flex w-full items-center gap-2 text-left">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden />
        <span className="text-sm font-bold text-[var(--text-primary)]">{titulo}</span>
        <span className="rounded-full bg-[var(--bg-surface-muted)] px-2 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">{n}</span>
        {nota && abierto && <span className="text-xs text-[var(--text-tertiary)]">{nota}</span>}
        <ChevronDown className={`ml-auto h-4 w-4 text-[var(--text-tertiary)] transition ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && <ul className="space-y-2">{children}</ul>}
    </section>
  );
}

/** Una tarea: qué es y cómo está en una línea, el botón que la mueve y el resto en «Más» */
function TaskItem({ t, work, deAntes }: { t: PafTask; work: Work; deAntes?: boolean }) {
  const [mas, setMas] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ titulo: t.titulo, paraQue: t.paraQue || '', detalle: t.detalle || '', fecha: t.fecha || '' });
  const today = new Date().toLocaleDateString('en-CA');
  const atrasada = t.estado === 'habilitada' && !!t.fecha && t.fecha < today;
  const e = ESTADO_TAREA[t.estado];
  const wa = work.telefono ? formatWhatsAppUrl(work.telefono, avisoPedido(work.contacto, [t], `${window.location.origin}/portal`)) : '';
  const aprobar = () => {
    if (t.estado === 'habilitada' && !window.confirm(`El estudio todavía no avisó que terminó «${t.titulo}». ¿La marcás lista igual?`)) return;
    hapticFeedback.success();
    work.approve(t.id, t.avisoEn ? 'Portal' : 'WhatsApp');
  };
  const meta = [
    atrasada ? <span key="a" className="font-semibold text-[var(--semantic-red)]">Atrasada · era para el {ddmm(t.fecha)}</span> : t.fecha && t.estado !== 'aprobada' ? `Para el ${ddmm(t.fecha)}` : null,
    t.tema ? temaPorId(t.tema).titulo : 'Suelta',
    deAntes && t.estado !== 'aprobada' ? <span key="d" className="text-[var(--semantic-amber)]">quedó de antes</span> : null,
    t.responsable && t.responsable !== 'estudio' ? `La hace ${PAF_RESPONSABLE_LABEL[t.responsable]}` : null,
    t.prioritaria && t.estado === 'habilitada' ? <span key="p" className="text-[var(--semantic-amber)]">★ va primero</span> : null,
    t.estado === 'enviada' && t.avisoEn ? `avisó el ${ddmm(t.avisoEn)}` : null,
    t.estado === 'aprobada' && t.aprobacion ? `aprobada el ${ddmm(t.aprobacion.fecha)}` : null,
  ].filter(Boolean);

  return (
    <li className={`rounded-2xl border bg-[var(--bg-surface)] p-3.5 ${t.estado === 'enviada' ? 'border-amber-400/40' : 'border-[var(--border-subtle)]'}`}>
      <div className="flex flex-wrap items-start gap-3">
        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: atrasada ? 'var(--semantic-red)' : e.dot }} title={e.label} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className={`text-[15px] font-medium leading-snug ${t.estado === 'aprobada' ? 'text-[var(--text-tertiary)]' : 'text-[var(--text-primary)]'}`}>{t.titulo}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-[var(--text-tertiary)]">
            <span className="sr-only">{e.label}</span>
            {meta.map((m, i) => <React.Fragment key={i}>{i > 0 && <span aria-hidden>·</span>}{m}</React.Fragment>)}
          </p>
          {t.motivo && t.estado === 'habilitada' && <p className="mt-1 text-xs text-[var(--semantic-indigo)]">Ajustes que le pediste: {t.motivo}</p>}
        </div>
        {!editing && !reopening && (
          <div className="flex flex-wrap items-center gap-1.5">
            {t.estado === 'borrador' && <button type="button" onClick={() => work.enable(t.id)} className={`${btnFuerte} bg-[var(--text-primary)] text-[var(--bg-surface)]`}>Mandárselo</button>}
            {t.estado === 'habilitada' && wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={btnSuave}><MessageCircle className="h-4 w-4" />Recordárselo</a>}
            {t.estado === 'enviada' && <>
              <button type="button" onClick={aprobar} className={`${btnFuerte} bg-emerald-500 text-zinc-900`}><Check className="h-4 w-4" />Aprobar</button>
              <button type="button" onClick={() => setReopening(true)} className={btnSuave}>Pedir ajustes</button>
            </>}
            {t.estado === 'aprobada' && <button type="button" onClick={() => work.unapprove(t.id)} title="La aprobaste sin querer: vuelve a su portal como estaba" className={btnSuave}><Undo2 className="h-4 w-4" />Volver a mostrársela</button>}
            <button type="button" onClick={() => setMas((v) => !v)} aria-expanded={mas} className="inline-flex h-9 items-center rounded-xl px-2.5 text-[13px] font-semibold text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]">Más<ChevronDown className={`ml-0.5 h-3.5 w-3.5 transition ${mas ? 'rotate-180' : ''}`} /></button>
          </div>
        )}
      </div>

      {editing && (
        <div className="mt-3 space-y-1.5">
          <input autoFocus className={input} value={f.titulo} placeholder="Qué tiene que hacer" onChange={(ev) => setF({ ...f, titulo: ev.target.value })} />
          <input className={input} value={f.paraQue} placeholder="Para qué sirve (lo ve el cliente)" onChange={(ev) => setF({ ...f, paraQue: ev.target.value })} />
          <textarea className={`${input} min-h-[64px]`} value={f.detalle} placeholder="Cómo hacerla (opcional)" onChange={(ev) => setF({ ...f, detalle: ev.target.value })} />
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" className={`${input} w-40`} value={f.fecha} aria-label="Para cuándo" onChange={(ev) => setF({ ...f, fecha: ev.target.value })} />
            <button type="button" disabled={!f.titulo.trim()} onClick={() => { work.edit(t.id, { titulo: f.titulo.trim(), paraQue: f.paraQue.trim(), detalle: f.detalle.trim(), fecha: f.fecha }); setEditing(false); }} className={`${btnFuerte} bg-[var(--text-primary)] text-[var(--bg-surface)] disabled:opacity-40`}>Guardar</button>
            <button type="button" onClick={() => setEditing(false)} className={btnSuave}>Cancelar</button>
          </div>
        </div>
      )}
      {reopening && (
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(ev) => { ev.preventDefault(); if (!motivo.trim()) return; work.reopen(t.id, motivo); setReopening(false); setMotivo(''); }}>
          <input autoFocus className={`${input} min-w-0 flex-1`} maxLength={140} value={motivo} placeholder="Qué ajustar (lo ve el estudio). Ej: faltan las fotos de Belgrano" onChange={(ev) => setMotivo(ev.target.value)} />
          <button type="submit" disabled={!motivo.trim()} className={`${btnFuerte} bg-[var(--text-primary)] text-[var(--bg-surface)] disabled:opacity-40`}>Pedir ajustes</button>
          <button type="button" onClick={() => setReopening(false)} className={btnSuave}>Cancelar</button>
        </form>
      )}

      {mas && !editing && !reopening && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-3">
          {(t.paraQue || t.detalle) && <p className="w-full text-xs text-[var(--text-secondary)]">{t.paraQue && <><span className="text-[var(--text-tertiary)]">Para qué: </span>{t.paraQue} </>}{t.detalle}</p>}
          {t.link && <a href={t.link} target="_blank" rel="noopener noreferrer" className={btnSuave}><ExternalLink className="h-3.5 w-3.5" />Abrir su link</a>}
          {t.estado !== 'aprobada' && <button type="button" onClick={() => { setF({ titulo: t.titulo, paraQue: t.paraQue || '', detalle: t.detalle || '', fecha: t.fecha || '' }); setEditing(true); setMas(false); }} className={btnSuave}>Editar o cambiar la fecha</button>}
          {t.estado === 'habilitada' && <button type="button" onClick={() => work.togglePrioritaria(t.id)} className={btnSuave}><Star className="h-3.5 w-3.5" />{t.prioritaria ? 'Que no vaya primero' : 'Que vaya primero'}</button>}
          {t.estado === 'habilitada' && <button type="button" onClick={aprobar} className={btnSuave}><Check className="h-3.5 w-3.5" />Ya está</button>}
          {t.estado === 'habilitada' && <button type="button" onClick={() => work.hide(t.id)} className={btnSuave}>Sacársela del portal</button>}
          {t.estado === 'aprobada' && <button type="button" onClick={() => { setReopening(true); setMas(false); }} className={btnSuave}>Pedir ajustes</button>}
          <CartaSelect item={t} tipo="t" work={work} onChange={(c) => work.setCarta(t.id, c)} />
          <button type="button" onClick={() => window.confirm(`¿Borrar la tarea "${t.titulo}"?`) && work.remove(t.id)} className="ml-auto inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-[13px] font-semibold text-[var(--text-tertiary)] hover:text-[var(--semantic-red)]"><Trash2 className="h-3.5 w-3.5" />Borrar</button>
        </div>
      )}
    </li>
  );
}

function AddTask({ work, onDone }: { work: Work; onDone?: () => void }) {
  const [f, setF] = useState({ titulo: '', link: '', detalle: '', fecha: '', paraQue: '', responsable: 'estudio' as PafResponsable });
  // Pedirle algo: lo ve ya (se puede destildar para dejarla oculta)
  const [visible, setVisible] = useState(true);
  const [error, setError] = useState('');
  const add = () => {
    if (!f.titulo.trim()) return;
    const link = f.link.trim() ? safeHttpsUrl(f.link) : null;
    if (f.link.trim() && !link) { setError('El link tiene que empezar con https://'); return; }
    setError('');
    hapticFeedback.light();
    work.add({ titulo: f.titulo.trim(), ...(link ? { link } : {}), ...(f.detalle.trim() ? { detalle: f.detalle.trim() } : {}), ...(f.fecha ? { fecha: f.fecha } : {}), ...(f.paraQue.trim() ? { paraQue: f.paraQue.trim() } : {}), ...(f.responsable !== 'estudio' ? { responsable: f.responsable } : {}) }, visible);
    setF({ titulo: '', link: '', detalle: '', fecha: '', paraQue: '', responsable: 'estudio' });
    onDone?.();
  };
  return (
    <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
      <input className={input} value={f.titulo} placeholder="Qué tiene que hacer (ej. Completar la hoja Cliente ideal)" onChange={(e) => setF({ ...f, titulo: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} />
      <input className={input} value={f.paraQue} placeholder="Para qué sirve (ej. con esto definimos a quién le hablamos)" onChange={(e) => setF({ ...f, paraQue: e.target.value })} />
      <input className={input} value={f.link} placeholder="Link al archivo exacto (opcional, https://)" onChange={(e) => setF({ ...f, link: e.target.value })} />
      <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">La hace
        <select className="rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] px-2 py-1 text-xs text-[var(--text-primary)]" value={f.responsable} onChange={(e) => setF({ ...f, responsable: e.target.value as PafResponsable })}>
          {(Object.keys(PAF_RESPONSABLE_LABEL) as PafResponsable[]).map((r) => <option key={r} value={r}>{PAF_RESPONSABLE_LABEL[r]}</option>)}
        </select>
      </label>
      <div className="flex gap-1.5">
        <input className={input} value={f.detalle} placeholder="Cómo hacerla (opcional)" onChange={(e) => setF({ ...f, detalle: e.target.value })} />
        <input className={`${input} w-36`} type="date" aria-label="Fecha (opcional)" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
      </div>
      {error && <p role="alert" className="text-[11px] text-[var(--semantic-red)]">{error}</p>}
      <button type="button" onClick={add} disabled={!f.titulo.trim()} className="btn-solid-primary px-3 py-1.5 text-xs disabled:opacity-40">{visible ? 'Pedírselo' : 'Guardar oculta'}</button>
      <label className="ml-2 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />Que la vea ya en su portal</label>
      {work.error && <p role="alert" className="text-[11px] text-[var(--semantic-red)]">{work.error}</p>}
    </div>
  );
}

function Deliveries({ work, showForm = true, onDone }: { work: Work; showForm?: boolean; onDone?: () => void }) {
  const vacio = { titulo: '', enlace: '', fecha: '', version: '', decision: '', hasta: '', canal: '' };
  const [f, setF] = useState(vacio);
  const [error, setError] = useState('');
  // Control antes de mostrarla (no bloquea: es para no olvidarse). Sale siempre: al crearla y al prender "La ve"
  const [controlando, setControlando] = useState<string | null>(null);
  const [controlNueva, setControlNueva] = useState(false);
  const [copiado, setCopiado] = useState<string | null>(null);
  const copiarWhatsapp = (d: PafDelivery) => {
    const texto = avisoEntrega({ nombre: work.contacto || '[nombre]', entrega: d, resultados: work.resultados });
    navigator.clipboard?.writeText(texto).then(() => { setCopiado(d.id); setTimeout(() => setCopiado(null), 1500); }).catch(() => window.prompt('Copiá el mensaje:', texto));
  };
  const update = (id: string, patch: Partial<PafDelivery>) => work.saveDeliveries(work.deliveries.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  // Entregar en un gesto: queda como entregada, la ve en su portal, te deja el WhatsApp y (si querés) se guarda en la Biblioteca
  const [laVe, setLaVe] = useState(true);
  const [aBiblioteca, setABiblioteca] = useState(false);
  const [recien, setRecien] = useState<PafDelivery | null>(null);
  const add = (controlada = false) => {
    if (!f.titulo.trim()) return;
    const enlace = f.enlace.trim() ? safeHttpsUrl(f.enlace) : null;
    if (f.enlace.trim() && !enlace) { setError('El enlace tiene que empezar con https://'); return; }
    setError('');
    // Si la va a ver, primero el control "Antes de mostrarla"
    if (laVe && !controlada) { setControlNueva(true); return; }
    setControlNueva(false);
    const nueva: PafDelivery = {
      id: newItemId(), titulo: f.titulo.trim(), publicada: laVe, estado: 'entregada',
      ...(enlace ? { enlace } : {}), fecha: f.fecha || getTodayString(), ...(f.version.trim() ? { version: f.version.trim() } : {}),
      ...(f.decision.trim() ? { decision: f.decision.trim() } : {}), ...(f.hasta ? { hasta: f.hasta } : {}), ...(f.canal.trim() ? { canal: f.canal.trim() } : {}),
    };
    work.saveDeliveries([...work.deliveries, nueva]);
    if (aBiblioteca && enlace) {
      const paso = pasoAhora(work.project);
      saveRecurso({
        id: newItemId(), titulo: nueva.titulo, url: enlace, area: 'Método', etapa: paso?.etapa || 'P', ...(paso?.hito ? { hito: paso.hito } : {}),
        estado: 'borrador', origen: work.estudio, creadoEn: new Date().toISOString(),
      }).catch((e: Error) => setError(`Se entregó, pero no se pudo guardar en la Biblioteca: ${e.message}`));
    }
    setRecien(nueva);
    setF(vacio);
    onDone?.();
  };
  const textoRecien = recien ? avisoEntrega({ nombre: work.contacto || '[nombre]', entrega: recien, resultados: work.resultados }) : '';
  return (
    <div className="space-y-2">
      {recien && (
        <div className="rounded-lg border border-emerald-400/30 bg-emerald-400/[0.05] p-2.5 space-y-1.5" role="status">
          <p className="text-[11px] font-bold text-[var(--semantic-green)]">✓ {recien.titulo}: entregada{recien.publicada ? ' y en su portal' : ' (oculta en su portal)'}</p>
          <p className="whitespace-pre-line rounded-md bg-[var(--bg-app)]/60 p-2 text-[11px] text-[var(--text-primary)]">{textoRecien}</p>
          <div className="flex flex-wrap items-center gap-3">
            {work.telefono && <a href={formatWhatsAppUrl(work.telefono, textoRecien)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"><MessageCircle className="h-3 w-3" />Abrir WhatsApp con el mensaje</a>}
            <button type="button" onClick={() => copiarWhatsapp(recien)} className="text-[11px] font-bold text-[var(--semantic-green)] hover:text-[var(--semantic-green)]">{copiado === recien.id ? 'Copiado ✓' : 'Copiar'}</button>
            <button type="button" onClick={() => setRecien(null)} className="text-[11px] text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]">Cerrar</button>
          </div>
        </div>
      )}
      {showForm && <div className="space-y-1.5 rounded-2xl border border-[var(--border-strong)] p-3">
        <div className="flex gap-1.5">
          <input className={input} value={f.titulo} placeholder="Nueva entrega (ej. Kit de cliente ideal)" onChange={(e) => setF({ ...f, titulo: e.target.value })} />
          <input className={`${input} w-24`} value={f.version} placeholder="v1" aria-label="Versión" onChange={(e) => setF({ ...f, version: e.target.value })} />
        </div>
        <div className="flex gap-1.5">
          <input className={input} value={f.enlace} placeholder="Enlace de Drive (https://)" onChange={(e) => setF({ ...f, enlace: e.target.value })} />
          <input className={`${input} w-36`} type="date" aria-label="Fecha de la entrega" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
        </div>
        <input className={input} value={f.decision} placeholder="(Opcional) Qué conviene que mire (ej. si este foco representa al estudio)" onChange={(e) => setF({ ...f, decision: e.target.value })} />
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--text-secondary)]">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={laVe} onChange={(e) => setLaVe(e.target.checked)} />Que la vea ya en su portal</label>
          <label className="flex items-center gap-1.5" title="Como borrador, con «nació con» este cliente. Necesita el enlace."><input type="checkbox" checked={aBiblioteca} disabled={!f.enlace.trim()} onChange={(e) => setABiblioteca(e.target.checked)} />Guardar también en la Biblioteca</label>
        </div>
        <p className="text-[10px] text-[var(--text-tertiary)]">Queda como Entregada (con la fecha de hoy si no ponés otra) y te deja el WhatsApp escrito.</p>
        {controlNueva
          ? <ControlEntrega accion="Entregar" onConfirmar={() => add(true)} onCancelar={() => setControlNueva(false)} />
          : <button type="button" onClick={() => add()} disabled={!f.titulo.trim()} className="btn-solid-primary px-3 py-1.5 text-xs disabled:opacity-40">{laVe ? 'Entregar' : 'Guardar oculta'}</button>}
      </div>}
      {work.deliveries.length > 0 && (
        <ul className="space-y-1.5">
          {work.deliveries.map((d) => (
            <li key={d.id} className="rounded-lg border border-[var(--border-subtle)] p-2.5 text-xs space-y-1.5">
              <div className="flex items-start gap-2">
                <Package className="mt-0.5 w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block truncate">{d.enlace ? <a href={d.enlace} target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-1">{d.titulo}<ExternalLink className="w-3 h-3" /></a> : d.titulo}
                    {d.version && <span className="text-[var(--text-tertiary)]"> · {d.version}</span>}{d.fecha && <span className="text-[var(--text-tertiary)]"> · {d.fecha}</span>}</span>
                  {d.decision && <span className="block text-[11px] text-[var(--text-secondary)]">{d.estado === 'entregada' ? 'Para mirar' : 'Decide'}: {d.decision}{d.hasta && ` · hasta el ${d.hasta.split('-').reverse().slice(0, 2).join('/')}`}{d.canal && ` · por ${d.canal}`}</span>}
                  <button type="button" onClick={() => copiarWhatsapp(d)} className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--semantic-green)] hover:text-[var(--semantic-green)]">{copiado === d.id ? 'Copiado ✓' : 'Copiar WhatsApp'}</button>
                  <span className="mt-1 block"><CartaSelect item={d} tipo="e" work={work} onChange={(c) => work.saveDeliveries(work.deliveries.map((x) => (x.id === d.id ? conCarta(x, c) : x)))} /></span>
                </span>
                <select aria-label="Estado de la entrega" value={d.estado || ''} onChange={(e) => {
                  const estado = (e.target.value || undefined) as PafDeliveryState | undefined;
                  update(d.id, { estado, ...(estado === 'entregada' && !d.fecha ? { fecha: getTodayString() } : {}) });
                }} className="rounded-md bg-[var(--bg-app)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  <option value="">Por preparar</option>
                  {(Object.keys(PAF_DELIVERY_STATE_LABEL) as PafDeliveryState[]).filter((k) => k === 'entregada' || k === 'ajustes' || k === d.estado).map((k) => <option key={k} value={k}>{PAF_DELIVERY_STATE_LABEL[k]}</option>)}
                </select>
                <label className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]"><input type="checkbox" checked={d.publicada} onChange={(e) => {
                  if (!e.target.checked) { update(d.id, { publicada: false }); return; }
                  setControlando(d.id);
                }} />La ve</label>
                <button type="button" aria-label={`Borrar ${d.titulo}`} onClick={() => window.confirm(`¿Borrar la entrega "${d.titulo}"?`) && work.saveDeliveries(work.deliveries.filter((x) => x.id !== d.id))} className="text-[var(--text-tertiary)] hover:text-[var(--semantic-red)]"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
              {controlando === d.id && (
                <ControlEntrega onConfirmar={() => { update(d.id, { publicada: true }); setControlando(null); }} onCancelar={() => setControlando(null)} />
              )}
            </li>
          ))}
        </ul>
      )}
      {(error || work.error) && <p role="alert" className="text-[11px] text-[var(--semantic-red)]">{error || work.error}</p>}
    </div>
  );
}

function WhatsappField({ value, onSave }: { value: string; onSave: (raw: string) => Promise<void> }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <div className="flex gap-1.5">
      <input className={input} inputMode="tel" value={v} placeholder="11 2345 6789" onChange={(e) => setV(e.target.value)} />
      <button type="button" onClick={() => onSave(v).catch(() => undefined)} disabled={v === value} className="shrink-0 rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] px-2.5 text-[11px] font-bold disabled:opacity-50">Guardar</button>
    </div>
  );
}
/**
 * Plantilla de la etapa: tareas sugeridas que todavía no están (por título).
 * En Hoy aparece al cambiar de etapa; "Ahora no" la oculta para esa etapa en este dispositivo.
 */
function StageTemplate({ project, hito, work, onMeeting, always }: { project: Project; hito: number; work: Work; onMeeting: (title: string) => void; always?: boolean }) {
  const key = `paf_plantilla_${project.id}_${hito}`;
  const missing = missingTemplateTasks(hito, work.tasks);
  const reunion = PAF_STAGE_TEMPLATES[hito]?.reunion;
  const [picked, setPicked] = useState<Set<string>>(() => new Set(missing.map((t) => t.titulo)));
  const [hidden, setHidden] = useState(() => { try { return !always && !!localStorage.getItem(key); } catch { return false; } });
  const [open, setOpen] = useState(!always);
  useEffect(() => {
    setPicked(new Set(missingTemplateTasks(hito, work.tasks).map((t) => t.titulo)));
    try { setHidden(!always && !!localStorage.getItem(key)); } catch { /* sin almacenamiento */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hito]);

  if (hidden || (!missing.length && !reunion)) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem(key, '1'); } catch { /* sin almacenamiento */ } };
  const add = (enable: boolean) => {
    const list = missing.filter((t) => picked.has(t.titulo));
    if (!list.length) return;
    hapticFeedback.light();
    work.addMany(list, enable);
  };

  if (always && !open) {
    return missing.length ? <button type="button" onClick={() => setOpen(true)} className="text-[11px] font-bold text-[var(--semantic-indigo)]">+ Tareas sugeridas para la etapa {hito} ({missing.length})</button> : null;
  }

  return (
    <section className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 space-y-2">
      <div>
        <h3 className="text-xs font-bold text-[var(--text-primary)]">Etapa {hito} · {PRESENCIA_HITOS[hito - 1]}: sugerencias</h3>
        <p className="text-[11px] text-[var(--text-tertiary)]">Elegí cuáles sumar. Las podés editar o borrar después.</p>
      </div>
      {missing.length > 0 && (
        <ul className="space-y-1">
          {missing.map((t) => (
            <li key={t.titulo}>
              <label className="flex items-start gap-2 text-xs text-[var(--text-primary)]">
                <input type="checkbox" className="mt-0.5" checked={picked.has(t.titulo)} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(t.titulo); else n.delete(t.titulo); return n; })} />
                <span>{t.titulo}{t.pideArchivos && <span className="text-[var(--text-tertiary)]"> · pide archivos</span>}{t.detalle && <span className="block text-[11px] text-[var(--text-tertiary)]">{t.detalle}</span>}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
        {missing.length > 0 && <button type="button" onClick={() => add(true)} className="rounded-lg bg-sky-500/15 text-[var(--semantic-indigo)] px-2 py-1">Agregar y habilitar</button>}
        {missing.length > 0 && <button type="button" onClick={() => add(false)} className="rounded-lg bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] px-2 py-1">Agregar ocultas</button>}
        {reunion && <button type="button" onClick={() => onMeeting(reunion)} className="rounded-lg bg-emerald-500/15 text-[var(--semantic-green)] px-2 py-1">Agendar {reunion.toLowerCase()}</button>}
        <button type="button" onClick={always ? () => setOpen(false) : dismiss} className="ml-auto text-[var(--text-tertiary)] font-normal">{always ? 'Cerrar' : 'Ahora no'}</button>
      </div>
    </section>
  );
}
/** Editor de accesos directos: tarjeta con ícono, nombre y link; ordenar, sumar y borrar */
type AccessRow = { id: string; nombre: string; url: string };
function AccessEditor({ items, onChange, startAdding, privados }: { items: AccessRow[]; onChange: (items: AccessRow[]) => void; startAdding?: boolean; privados: (string | undefined)[] }) {
  // Al tocar "+ Acceso" arriba aparece una tarjeta vacía para completar
  useEffect(() => { if (startAdding && !items.some((a) => !a.nombre && !a.url)) onChange([...items, { id: newItemId(), nombre: '', url: '' }]); }, [startAdding]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (id: string, patch: Partial<AccessRow>) => onChange(items.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-2">
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((a, i) => {
          const issue = accessIssue(a, privados);
          const fixed = normalizeLinkInput(a.url);
          const host = accessHost(fixed);
          return (
            <li key={a.id} className={`group rounded-xl border p-2.5 transition ${issue ? 'border-amber-400/40 bg-amber-400/[0.04]' : 'border-[var(--border-subtle)] bg-[var(--bg-app)]/60 hover:border-[var(--border-strong)]'}`}>
              <div className="flex items-start gap-2.5">
                <span className={`flex w-9 h-9 shrink-0 items-center justify-center rounded-lg ${issue ? 'bg-[var(--bg-surface-muted)] text-[var(--text-tertiary)]' : 'bg-[var(--solid-contrast-bg)] text-[var(--solid-contrast-text)]'}`}>
                  <AccessIcon nombre={a.nombre} url={fixed} />
                </span>
                <div className="flex-1 min-w-0 space-y-1">
                  <input className="w-full bg-transparent text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none" value={a.nombre} placeholder="Nombre (ej. Calendario de contenido)" aria-label="Nombre del acceso" onChange={(e) => set(a.id, { nombre: e.target.value })} />
                  <input className="w-full bg-transparent text-[11px] text-[var(--text-secondary)] placeholder:text-[var(--text-tertiary)] outline-none" value={a.url} placeholder="Pegá el link https://" aria-label={`Link de ${a.nombre || 'acceso'}`} onChange={(e) => set(a.id, { url: e.target.value })} />
                  <p className={`text-[10px] ${issue ? 'text-[var(--semantic-amber)]' : 'text-[var(--text-tertiary)]'}`}>{issue || (a.url.trim() ? `${host}${a.nombre.trim() ? '' : ` · se ve como «${defaultAccessName(fixed)}»`}` : 'Pegá el link: el ícono sale solo')}</p>
                </div>
                <div className="flex flex-col items-center gap-0.5 text-[var(--text-tertiary)]">
                  <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)} className="hover:text-[var(--text-primary)] disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button type="button" aria-label="Bajar" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="hover:text-[var(--text-primary)] disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button type="button" aria-label={`Borrar ${a.nombre || 'acceso'}`} onClick={() => onChange(items.filter((x) => x.id !== a.id))} className="hover:text-[var(--semantic-red)]"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => onChange([...items, { id: newItemId(), nombre: '', url: '' }])} className="rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] px-2.5 py-1 text-[11px] font-bold">+ Agregar acceso</button>
    </div>
  );
}

/** Estado del alta en una línea: Esperando formulario → Respondió → Carpetas listas */
function AltaStatus({ pedido, carpeta }: { pedido: PafPedidoAlta | null; carpeta?: string }) {
  if (!pedido?.enlaceFormulario) {
    return <p className="text-[11px] text-[var(--text-tertiary)]">Alta: todavía sin link de Tally (Ajustes → Alta del estudio).</p>;
  }
  const fallo = pedido.estado === 'error' ? pedido.error : pedido.alta?.error;
  if (fallo) return <p role="alert" className="text-[11px] text-[var(--semantic-red)]">Alta con error: {fallo}</p>;
  const respondio = !!pedido.alta?.fechaRespuesta;
  const carpetas = !!(pedido.alta?.carpetaCompartida || carpeta);
  const steps = [
    { label: 'Esperando formulario', done: true, current: !respondio && !carpetas },
    { label: 'Respondió', done: respondio || carpetas, current: respondio && !carpetas },
    { label: 'Carpetas listas', done: carpetas, current: carpetas },
  ];
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]" aria-label="Estado del alta">
      <span className="text-[var(--text-tertiary)]">Alta</span>
      {steps.map((st, i) => (
        <li key={st.label} className={`inline-flex items-center gap-1.5 ${st.current ? 'text-[var(--text-primary)] font-semibold' : st.done ? 'text-[var(--text-secondary)]' : 'text-[var(--text-tertiary)]'}`}>
          {i > 0 && <span aria-hidden className="text-[var(--text-tertiary)]">→</span>}
          <span className={`w-1.5 h-1.5 rounded-full ${st.done ? 'bg-emerald-500' : 'bg-[var(--bg-surface-elevated)]'}`} aria-hidden />{st.label}
        </li>
      ))}
    </ol>
  );
}
/** Mensaje para avisarle por WhatsApp que tiene novedades (lo manda Juan, nunca el CRM solo) */
function novedades(p: PafPortalDoc, studio: string, origin: string): string {
  const lines: string[] = [];
  const pendientes = (p.tareas || []).filter((t) => t.estado === 'habilitada').length;
  if (p.anuncios?.[0]) lines.push(`• ${p.anuncios[0].titulo || p.anuncios[0].texto.slice(0, 80)}`);
  if (pendientes) lines.push(`• ${pendientes === 1 ? 'Una tarea' : `${pendientes} tareas`} para vos`);
  if (p.proximaReunion) lines.push(`• Nuestra próxima reunión: ${new Date(`${p.proximaReunion.fecha}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}${p.proximaReunion.hora ? ` a las ${p.proximaReunion.hora}` : ''}`);
  if (p.entregas?.length) lines.push(`• Nueva entrega: ${[...p.entregas].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0].titulo}`);
  return [`¡Hola ${studio}! Te dejé novedades en tu portal:`, ...lines, '', `Entrás acá con tu cuenta de Google: ${origin}/portal`].join('\n');
}

/** Los 7 mensajes de WhatsApp de siempre, ya armados (los usan "Avisarle" y la mesa) */
function armarMensajes(project: Project, published: PafPortalDoc | null | undefined): MensajeListo[] {
  const nombre = project.ownerName || project.clientName;
  const portalUrl = `${window.location.origin}/portal`;
  const ultimo = [...(project.pafResumenes || [])].sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
  const entrega = [...(project.pafEntregas || [])].filter((e) => e.publicada).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0];
  const today = new Date().toLocaleDateString('en-CA');
  const pendientes = (project.pafTareas || []).filter((t) => t.estado === 'habilitada' && (t.responsable || 'estudio') === 'estudio');
  const texto = (id: MensajeId): string => {
    if (id === 'recordatorio') return recordatorioPendientes(nombre, pendientes, portalUrl, today);
    if (id === 'novedades') return published ? novedades(published, project.clientName, window.location.origin) : '';
    if (id === 'hoyAcordamos') {
      const parte = (titulo: string) => (ultimo?.proximosPasos.split(/\n(?=De )/).find((x) => x.startsWith(titulo)) || '').replace(`${titulo}:`, '').trim();
      return hoyAcordamos({ nombre, decisiones: ultimo?.acuerdos || '', deTuLado: parte('De tu lado'), deNuestroLado: parte('De nuestro lado'), proxima: published?.proximaReunion });
    }
    return mensaje(id, { nombre, portal: portalUrl, materiales: published?.materiales?.proyectos || project.pafDrive?.carpetaCompartida, proxima: published?.proximaReunion, entrega });
  };
  return MENSAJES.filter((m) => (m.id !== 'hoyAcordamos' || ultimo) && (m.id !== 'recordatorio' || pendientes.length) && (m.id !== 'novedades' || published))
    .map((m) => ({ id: m.id, label: m.label, texto: texto(m.id) }));
}

/** Avisarle: elegís el mensaje (con tus plantillas), se abre WhatsApp armado y lo mandás vos */
function AvisarleMenu({ project, published, phone }: { project: Project; published: PafPortalDoc; phone: string }) {
  const [open, setOpen] = useState(false);
  const lista = armarMensajes(project, published);
  return (
    <span className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] px-3 py-1.5 text-xs font-bold">
        <MessageCircle className="w-3.5 h-3.5" /> Avisarle
      </button>
      {open && (
        <>
          <span className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden />
          <span className="absolute left-0 top-full z-40 mt-1 w-64 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-2xl">
            {lista.map((m) => (
              <a key={m.id} href={`https://wa.me/${phone}?text=${encodeURIComponent(m.texto)}`} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}
                className="block rounded-lg px-2.5 py-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]">{m.label}</a>
            ))}
            <span className="block px-2.5 py-1.5 text-[10px] text-[var(--text-tertiary)]">Se abre WhatsApp con el texto: completá lo que está entre [corchetes] y mandalo vos.</span>
          </span>
        </>
      )}
    </span>
  );
}
