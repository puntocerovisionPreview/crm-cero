import { textoVence } from '../utils/fechas';
import React, { useState, useMemo } from 'react';
import { taskBelongsToProject } from '../utils/taskProject';
import { ProjectDriveCard } from '../components/ProjectDriveCard';
import { 
  Project, 
  AgendaTask, 
  AgendaMeeting, 
  IncomeRecord, 
  ExpenseRecord, 
  PAF_STAGES, 
  PafStage, 
  TimeLog,
  ProjectVisualStatus,
  esClientePaf, esClienteWeb,
} from '../types';
import { 
  ArrowLeft, 
  CheckCircle2, 
  Circle, 
  Clock, 
  Calendar, 
  DollarSign, 
  MessageCircle, 
  Phone, 
  Globe, 
  Instagram, 
  Plus, 
  Trash2, 
  Archive, 
  Save, 
  AlertTriangle, 
  FileText, 
  Award, 
  Sparkles, 
  User, 
  RotateCcw,
  SlidersHorizontal,
  Wallet,
  CreditCard,
  ArrowRight,
  ChevronUp,
  ChevronDown,
  Edit2,
  Compass
} from 'lucide-react';
import { deriveHorizonProject } from '../utils/horizon';
import { getProjectStatusConfig, VISUAL_STATUS_CONFIGS } from '../utils/projectStatus';
import { formatWhatsAppUrl, formatTelUrl } from '../utils/contact';
import { hapticFeedback } from '../utils/haptics';
import { getTodayString } from '../utils/storage';
import { playTaskDone } from '../utils/sound';
import { ProjectKeyLinks } from '../components/ProjectKeyLinks';
import { PafAdminPanel } from '../components/PafAdminPanel';
import { ProximaAccionCard } from '../components/ProximaAccionCard';
import { ClienteSaludCard } from '../components/ClienteSalud';
import { comoViene, saludCliente, textoVisita } from '../portal/salud';
import { colorDe, iniciales } from '../utils/clientLook';
import { itemsClientesHoy } from '../automation/clientes';
import { ETAPAS, ETAPA_HITOS } from '../portal/presencia';
import { inicioPrograma, semanaDelPrograma } from '../portal/presenciaAuto';
import { useVisitas } from '../portal/useVisitas';
import { ClientAdminStrip } from '../components/ClientAdminStrip';
import { TimeTrackerSection } from '../components/TimeTrackerSection';
import { 
  resolveProjectCurrency, 
  calculateProjectBilling, 
  getProjectPayments, 
  buildSmartWhatsAppPaymentMessage,
  formatCurrencyAmount
} from '../utils/paymentPlans';
import { LinkedText } from '../components/LinkedText';
import { BacklinksPanel } from '../components/BacklinksPanel';
import { LocalGraphWidget } from '../components/LocalGraphWidget';
import { buildLinkCatalog, extractAllAppRelations } from '../lib/links';
import { 
  SecondBrainNote, 
  PersonalTransaction, 
  Payment, 
  StudioPaymentSettings, 
  PersonalAccount, 
  FlexiblePaymentCommitment, 
  RecurringIncomePlan,
  BillingAgreement,
} from '../types';
import { ProjectPaymentProgressBar } from '../components/ProjectPaymentProgressBar';
import { RegisterPaymentModal } from '../components/RegisterPaymentModal';
import { SuggestRetainerModal } from '../components/SuggestRetainerModal';
import { StudioPaymentSettingsModal } from '../components/StudioPaymentSettingsModal';
import { ClientInstallmentTimeline } from '../components/ClientInstallmentTimeline';
import { ClientPaymentHabitsCard } from '../components/ClientPaymentHabitsCard';
import { CuotaDetailView } from './CuotaDetailView';
import { AgreementEditorView } from './AgreementEditorView';
import { resolveProjectAgreement } from '../utils/paymentPlans';
import { cambiarArranque, correrCuotas, cuotasSinCobrar, diasEntre, espejoCuotas, sumarDias } from '../portal/fechas';
import { conHistorial } from '../portal/historial';
import { DEFAULT_USD_RATE } from '../utils/currency';
import { ClientTimeline } from '../components/ClientTimeline';
import { PafCamino } from '../components/PafCamino';
import { republishIfPublished as republicarPortal } from '../portal/store';
import { OnboardingTemplateCard } from '../components/OnboardingTemplateCard';
import { rutaCobroDeCuota } from '../utils/cobrosFicha';
import { avancePaf, ultimoContacto } from '../utils/fichaCliente';
import { EVENTO_CRONOMETRO, formatoCronometro, leerCronometro, segundosDesde } from '../utils/cronometro';
import { History, CalendarDays as IconReunion, ChevronDown as IconPlegar, ListChecks as IconTareas } from 'lucide-react';

interface Props {
  project: Project;
  tasks: AgendaTask[];
  meetings: AgendaMeeting[];
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  timeLogs?: TimeLog[];
  notes?: SecondBrainNote[];
  onNavigate?: (path: string) => void;
  onBack: () => void;
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  onToggleArchive: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onAddTask: (task: Omit<AgendaTask, 'id' | 'createdAt'>) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => void;
  onAddSubtask?: (taskId: string, title: string) => void;
  onDeleteSubtask?: (taskId: string, subtaskId: string) => void;
  onAddMeeting: (meeting: Omit<AgendaMeeting, 'id' | 'createdAt'>) => void;
  onToggleMeeting: (meetingId: string) => void;
  onDeleteMeeting: (meetingId: string) => void;
  onUpdateMeeting?: (meetingId: string, updates: Partial<AgendaMeeting>) => void;
  onAddIncome: (income: Omit<IncomeRecord, 'id' | 'createdAt'>) => void;
  onOpenQuickIncome?: () => void;
  onAddTimeLog?: (log: Omit<TimeLog, 'id' | 'createdAt'>) => void;
  onDeleteTimeLog?: (id: string) => void;
  personalTransactions?: PersonalTransaction[];
  personalAccounts?: PersonalAccount[];
  studioSettings?: StudioPaymentSettings;
  usdRate?: number;
  privacyMode?: boolean;
  onSavePayment?: (projectId: string, payment: Payment, options?: any) => void;
  onDeletePayment?: (projectId: string, paymentId: string) => void;
  onOpenStudioPaymentSettings?: () => void;
  onNewDocument?: (prefill: import('../components/DocumentEditorModal').DocumentPrefill) => void;
}

export const ClientDetailView: React.FC<Props> = ({
  project,
  tasks,
  meetings,
  incomes,
  expenses,
  timeLogs = [],
  personalTransactions = [],
  onBack,
  onUpdateProject,
  onToggleArchive,
  onDeleteProject,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onToggleSubtask,
  onAddSubtask,
  onDeleteSubtask,
  onAddMeeting,
  onToggleMeeting,
  onDeleteMeeting,
  onUpdateMeeting,
  onAddIncome,
  onOpenQuickIncome,
  onAddTimeLog,
  onDeleteTimeLog,
  notes = [],
  onNavigate,
  personalAccounts = [],
  studioSettings,
  usdRate = DEFAULT_USD_RATE,
  privacyMode = false,
  onSavePayment,
  onDeletePayment,
  onOpenStudioPaymentSettings,
  onNewDocument,
}) => {
  const isPaf = esClientePaf(project);
  const isWebClient = !isPaf && esClienteWeb(project);

  // Dynamic Billing Calculation from Real Payments
  const billing = calculateProjectBilling(project, incomes);
  const realPayments = getProjectPayments(project, incomes);
  const visitas = useVisitas();
  const todayStr = getTodayString();
  const visita = project.pafClienteId ? visitas.get(project.pafClienteId) : undefined;
  const salud = useMemo(() => saludCliente(project, { meetings, visita, today: todayStr }), [project, meetings, visita, todayStr]);
  const [masOpciones, setMasOpciones] = useState(false);
  // En el celular, el estado y la carpeta quedan plegados para llegar rápido a Portal / Cobros / Cliente
  const [masInfo, setMasInfo] = useState(false);
  const fraseComoViene = useMemo(() => {
    const paf = project.serviceType === 'paf' || (project.projectType || '').startsWith('paf');
    const etapa = project.pafEtapa || 'presencia';
    const inicio = inicioPrograma(project);
    return comoViene(project, salud, {
      meetings, today: todayStr,
      semana: paf && inicio ? semanaDelPrograma(inicio, todayStr) : null,
      etapa: paf ? ETAPAS.find((e) => e.id === etapa)!.label : undefined,
      hitoTitulo: paf ? ETAPA_HITOS[etapa][(project.pafPortal?.hito || 1) - 1]?.titulo : undefined,
    });
  }, [project, salud, meetings, todayStr]);
  const contacto = useMemo(() => ultimoContacto(project, meetings, todayStr), [project, meetings, todayStr]);
  // "+ Reunión" (no PAF): pide fecha y hora antes de crearla (antes la creaba hoy a las 11 en un toque)
  const [nuevaReunion, setNuevaReunion] = useState<{ fecha: string; hora: string; titulo: string } | null>(null);
  // Para abrir una parte del panel (Reuniones, Lo que le pedí) desde arriba de la ficha
  const [pedidoPanel, setPedidoPanel] = useState<{ s: 'reuniones' | 'ahora'; n: number } | null>(null);
  const cronometro = useCronometroActivo(project.id);
  const paraHoy = useMemo(() => itemsClientesHoy([project], meetings, todayStr).filter((i) => i.tipo !== 'vencidas'), [project, meetings, todayStr]);

  // Cuota detail & Agreement editor sub-screens (Dedicated screens, zero popups)
  const [selectedCuotaId, setSelectedCuotaId] = useState<string | null>(null);
  const [isEditingAgreement, setIsEditingAgreement] = useState<boolean>(false);

  // Payment Modals State
  const [showRegisterPaymentModal, setShowRegisterPaymentModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [showAcordarPagoModal, setShowAcordarPagoModal] = useState(false);
  const [showSuggestRetainer, setShowSuggestRetainer] = useState(false);
  const [showStudioSettings, setShowStudioSettings] = useState(false);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);

  // Quick commitment inputs
  const [commitmentTitle, setCommitmentTitle] = useState('');
  const [commitmentAmount, setCommitmentAmount] = useState<string>(
    billing.saldoPendiente > 0 ? String(billing.saldoPendiente) : ''
  );
  const [commitmentDate, setCommitmentDate] = useState<string>(getTodayString());

  // Link catalog & relations for [[Links]] and Backlinks
  const catalog = useMemo(() => {
    return buildLinkCatalog({
      notes,
      tasks,
      projects: [project],
      meetings,
      incomes,
    });
  }, [notes, tasks, project, meetings, incomes]);

  const relations = useMemo(() => {
    return extractAllAppRelations({
      notes,
      tasks,
      projects: [project],
      meetings,
      incomes,
      catalog,
    });
  }, [notes, tasks, project, meetings, incomes, catalog]);

  // 5 Unified Tabs per Stage 3 spec: Resumen · Cobros · Trabajo · Notas · Horas
  type ClientTab = 'resumen' | 'historial' | 'cobros' | 'trabajo' | 'notas' | 'horas';
  const [activeTab, setActiveTab] = useState<ClientTab>('resumen');
  // Ficha en tres partes: Portal (lo que ve el cliente), Cobros y Cliente (contacto, trabajo y notas)
  type FichaSection = 'portal' | 'cobros' | 'cliente';
  const [fichaSection, setFichaSectionState] = useState<FichaSection>(() => {
    try { return (localStorage.getItem('ficha_seccion') as FichaSection) || 'portal'; } catch { return 'portal'; }
  });
  const setFichaSection = (s: FichaSection) => {
    setFichaSectionState(s);
    try { localStorage.setItem('ficha_seccion', s); } catch { /* sin almacenamiento */ }
  };

  // Collapsible sections inside Trabajo
  const [trabajoTareasOpen, setTrabajoTareasOpen] = useState(true);
  const [trabajoReunionesOpen, setTrabajoReunionesOpen] = useState(true);

  // Confirmation modals
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [showStatusPicker, setShowStatusPicker] = useState(false);

  // Editing notes
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesText, setNotesText] = useState(project.notes || '');

  // Quick Inline Task creation
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showNewTaskInput, setShowNewTaskInput] = useState(false);

  // Filter tasks & meetings for this project
  const clientTasks = tasks.filter(t => taskBelongsToProject(t, project));
  const clientMeetings = meetings.filter(
    m => m.projectId === project.id || (m.projectName && m.projectName.toLowerCase() === project.clientName.toLowerCase())
  );

  // Derived Horizon Project Data & Overrides
  const derivedHorizon = useMemo(() => deriveHorizonProject(project, usdRate), [project, usdRate]);

  // Status configuration
  const statusConfig = getProjectStatusConfig(project, clientTasks);
  const StatusIcon = statusConfig.icon;

  // Handle Save Notes
  const handleSaveNotes = () => {
    hapticFeedback.light();
    onUpdateProject(project.id, { notes: notesText });
    setEditingNotes(false);
  };

  // Quick Task Add
  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    hapticFeedback.light();
    onAddTask({
      title: newTaskTitle.trim(),
      date: getTodayString(),
      completed: false,
      projectId: project.id,
      projectName: project.clientName,
    });
    setNewTaskTitle('');
    setShowNewTaskInput(false);
  };

  // Status override selector
  const handleSetStatusOverride = (statusId: ProjectVisualStatus) => {
    hapticFeedback.selection();
    onUpdateProject(project.id, { statusOverride: statusId });
    setShowStatusPicker(false);
    if ((statusId === 'completed' || project.status === 'Entregado') && (project.serviceType === 'web' || project.projectType === 'web')) {
      setShowSuggestRetainer(true);
    }
  };

  const handleClearStatusOverride = () => {
    hapticFeedback.selection();
    onUpdateProject(project.id, { statusOverride: undefined });
    setShowStatusPicker(false);
  };

  // Smart WhatsApp message sender
  const handleSendSmartWhatsApp = (commitment?: FlexiblePaymentCommitment) => {
    if (!project.clientPhone) {
      alert(`El cliente ${project.clientName} no tiene teléfono registrado.`);
      return;
    }
    hapticFeedback.medium();
    const message = buildSmartWhatsAppPaymentMessage({
      project,
      studioSettings,
      commitment,
      incomes,
    });
    const url = formatWhatsAppUrl(project.clientPhone, message);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Internal Payment Handlers
  const handleSavePaymentInternal = (
    payment: Payment,
    options?: {
      destinationAccountId?: string;
      followUpCommitment?: { amount: number; dueDate: string; title?: string };
    }
  ) => {
    if (onSavePayment) {
      onSavePayment(project.id, payment, options);
    } else {
      const currentPayments = project.payments || [];
      const isEditing = currentPayments.some(p => p.id === payment.id);
      const nextPayments = isEditing
        ? currentPayments.map(p => p.id === payment.id ? payment : p)
        : [payment, ...currentPayments];

      let nextCommitments = project.paymentCommitments || [];
      if (options?.followUpCommitment) {
        nextCommitments = [
          ...nextCommitments,
          {
            id: `cmt_${Date.now()}`,
            title: options.followUpCommitment.title || 'Saldo pendiente',
            amount: options.followUpCommitment.amount,
            dueDate: options.followUpCommitment.dueDate,
            currency: payment.currency,
            status: 'pendiente',
            projectId: project.id,
            clientName: project.clientName,
          }
        ];
      }

      onUpdateProject(project.id, {
        payments: nextPayments,
        paymentCommitments: nextCommitments.length > 0 ? nextCommitments : undefined,
      });

      onAddIncome({
        title: payment.note ? `${payment.note} (${project.clientName})` : `Pago de ${project.clientName}`,
        amount: payment.amount,
        currency: payment.currency,
        date: payment.date,
        month: payment.date.slice(0, 7),
        status: 'cobrado',
        projectId: project.id,
        projectName: project.clientName,
      });
    }
  };

  const handleDeletePaymentInternal = (paymentId: string) => {
    if (onDeletePayment) {
      onDeletePayment(project.id, paymentId);
    } else {
      const nextPayments = (project.payments || []).filter(p => p.id !== paymentId);
      onUpdateProject(project.id, { payments: nextPayments });
    }
  };

  // Commitment creation
  const handleSaveCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitmentAmount || Number(commitmentAmount) <= 0) return;
    hapticFeedback.success();
    const newCommitment: FlexiblePaymentCommitment = {
      id: `cmt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: commitmentTitle.trim() || 'Próximo pago acordado',
      amount: Number(commitmentAmount),
      currency: billing.currency,
      dueDate: commitmentDate || getTodayString(),
      status: 'pendiente',
      projectId: project.id,
      clientName: project.clientName,
    };
    const updatedCommitments = [...(project.paymentCommitments || []), newCommitment];
    onUpdateProject(project.id, {
      paymentCommitments: updatedCommitments,
    });
    setShowAcordarPagoModal(false);
    setCommitmentTitle('');
  };

  // Retainer saving
  const handleSaveRecurringPlan = (plan: Omit<RecurringIncomePlan, 'id' | 'createdAt'>) => {
    const newPlan: RecurringIncomePlan = {
      ...plan,
      id: `rec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    const updatedPlans = [...(project.recurringPlans || []), newPlan];
    onUpdateProject(project.id, { recurringPlans: updatedPlans });
  };

  const renderPaymentsSection = () => (
    <section className="cd-card p-4 sm:p-5 space-y-3.5" aria-label="Pagos que entraron">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[var(--semantic-green)]" />
          <h4 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
            Pagos que entraron ({realPayments.length})
          </h4>
        </div>
        <span className="text-xs tabular-nums font-semibold text-[var(--text-secondary)]">
          Total: {privacyMode ? '$ ••••••' : formatCurrencyAmount(billing.totalCobrado, billing.currency, true)}
        </span>
      </div>

      {realPayments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-tertiary)]">
          Todavía no entró ningún pago. Cuando te paguen, tocá «Registrar pago» arriba.
        </p>
      ) : (
        <div className="space-y-2">
          {realPayments.map((p) => {
            const usdEquiv = p.currency === 'ARS' && p.dolarRef && p.dolarRef > 0
              ? `≈ US$ ${Math.round(p.amount / p.dolarRef).toLocaleString('es-AR')}`
              : null;

            return (
              <div
                key={p.id}
                className="p-3 sm:p-3.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 hover:border-[var(--border-strong)] transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                      {privacyMode ? '$ ••••••' : formatCurrencyAmount(p.amount, p.currency, true)}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                      {p.method}
                    </span>
                    {p.invoiced && (
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-400 border border-purple-500/30 font-medium">
                        Facturado
                      </span>
                    )}
                    {usdEquiv && (
                      <span className="text-[10.5px] tabular-nums text-[var(--text-tertiary)]">
                        ({usdEquiv})
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="tabular-nums text-[11px] text-[var(--text-tertiary)]">{p.date.split('-').reverse().join('/')}</span>
                    {p.note && (
                      <>
                        <span>•</span>
                        <span className="text-[var(--text-secondary)] truncate">{p.note}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPayment(p);
                      setShowRegisterPaymentModal(true);
                    }}
                    className="min-h-[36px] px-3 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium transition cursor-pointer"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (deletingPaymentId === p.id) {
                        hapticFeedback.medium();
                        handleDeletePaymentInternal(p.id);
                        setDeletingPaymentId(null);
                      } else {
                        hapticFeedback.light();
                        setDeletingPaymentId(p.id);
                        setTimeout(() => setDeletingPaymentId(null), 4000);
                      }
                    }}
                    className={`p-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1 active:scale-95 ${
                      deletingPaymentId === p.id
                        ? 'bg-red-600 text-white shadow-md shadow-red-600/30 animate-pulse'
                        : 'text-[var(--text-tertiary)] hover:text-red-400 hover:bg-red-500/10'
                    }`}
                    title={deletingPaymentId === p.id ? 'Hacé clic de nuevo para confirmar eliminación' : 'Eliminar pago'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deletingPaymentId === p.id && <span className="text-[10px] font-bold">¿Borrar?</span>}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  if (isEditingAgreement) {
    return (
      <AgreementEditorView
        project={project}
        incomes={incomes}
        privacyMode={privacyMode}
        onBack={() => setIsEditingAgreement(false)}
        onSaveAgreement={(updatedAgreement) => {
          onUpdateProject(project.id, {
            billingAgreement: updatedAgreement,
            montoAcordado: updatedAgreement.totalAmount,
            estimatedPrice: updatedAgreement.totalAmount,
            estimatedCurrency: updatedAgreement.currency,
            installments: updatedAgreement.installments.map(u => ({
              id: u.id,
              number: u.number,
              totalInstallments: u.totalInstallments,
              dueDate: u.dueDate,
              amount: u.expectedAmount,
              currency: u.currency,
              status: u.status === 'pagado_a_tiempo' || u.status === 'pagado_tarde' ? 'cobrado' : (u.status === 'vencido' ? 'atrasado' : 'pendiente'),
              paid: u.actualPaidAmount >= u.expectedAmount,
              paidAt: u.paidAt,
              note: u.title,
              incomeRecordId: u.incomeRecordId,
            })),
          });
          setIsEditingAgreement(false);
        }}
      />
    );
  }

  if (selectedCuotaId) {
    return (
      <CuotaDetailView
        project={project}
        cuotaId={selectedCuotaId}
        incomes={incomes}
        personalAccounts={personalAccounts}
        studioSettings={studioSettings}
        privacyMode={privacyMode}
        usdRate={usdRate}
        onBack={() => setSelectedCuotaId(null)}
        onOpenRegisterPayment={(cuota) => {
          setSelectedCuotaId(null);
          if (onNavigate) {
            // Lleva la cuota: así el pago queda atado a ella y con lo que falta de monto
            onNavigate(rutaCobroDeCuota(project.id, cuota));
          } else {
            setEditingPayment(null);
            setShowRegisterPaymentModal(true);
          }
        }}
        onUpdateCuota={(updatedCuota) => {
          const agreement = resolveProjectAgreement(project, incomes);
          const updatedInstallments = agreement.installments.map(i => i.id === updatedCuota.id ? updatedCuota : i);
          const updatedAgreement: BillingAgreement = {
            ...agreement,
            installments: updatedInstallments,
          };
          onUpdateProject(project.id, {
            billingAgreement: updatedAgreement,
            installments: espejoCuotas(updatedInstallments),
          });
        }}
        onDeletePayment={(paymentId) => {
          handleDeletePaymentInternal(paymentId);
        }}
      />
    );
  }

  const currentSection: FichaSection = fichaSection === 'portal' && !(isPaf || isWebClient) ? 'cliente' : fichaSection;
  const anchoPortal = (isPaf || isWebClient) && currentSection === 'portal';
  // En PAF no hay Resumen (lo viejo de las 5 etapas): arranca en Tus tareas
  const shownTab: ClientTab = currentSection === 'cobros' ? 'cobros' : activeTab === 'cobros' || (isPaf && activeTab === 'resumen') ? (isPaf ? 'trabajo' : 'resumen') : activeTab;

  // De un vistazo: cuatro números que además te llevan a su parte de la ficha
  const tareasAbiertas = clientTasks.filter((t) => !t.completed);
  const tareasAtrasadas = tareasAbiertas.filter((t) => t.date && t.date < todayStr).length;
  // PAF y web: cuenta lo mismo que el tablero de la ficha (lo que tiene el estudio y lo que nos toca)
  const conPortal = isPaf || isWebClient;
  const suyas = (project.pafTareas || []).filter((t) => t.estado === 'habilitada' && (t.responsable || 'estudio') === 'estudio');
  const nuestras = (project.pafTareas || []).filter((t) => t.estado === 'enviada' || (t.estado === 'habilitada' && t.responsable && t.responsable !== 'estudio')).length + (project.pafEntregas || []).filter((d) => !d.estado).length;
  const suyasVencidas = suyas.filter((t) => t.fecha && t.fecha < todayStr).length;
  const proximaReunion = clientMeetings.filter((m) => !m.completed && m.date >= todayStr).sort((a, b) => `${a.date}${a.time || ''}`.localeCompare(`${b.date}${b.time || ''}`))[0];
  const fechaCorta = (d: string) => (d === todayStr ? 'Hoy' : d.slice(5).split('-').reverse().join('/'));
  const irATrabajo = () => { setFichaSection('cliente'); setActiveTab('trabajo'); };
  // PAF y web: las reuniones y lo que le pediste viven en el panel (Trabajo)
  const abrirPanel = (s: 'reuniones' | 'ahora') => {
    try { localStorage.setItem('paf_panel_seccion', s); } catch { /* sin almacenamiento */ }
    setPedidoPanel({ s, n: Date.now() });
    setFichaSection('portal');
  };
  const visitaTexto = textoVisita(project, visita, todayStr);
  const vistazo: { key: string; label: string; value: string; hint: string; icon: React.ElementType; tone?: 'warn' | 'good'; on: boolean; go: () => void }[] = [
    ...(isPaf || isWebClient ? [{
      key: 'portal', label: 'Su portal', icon: Globe,
      value: !project.pafPortal?.publishedAt ? 'Sin publicar' : visita ? 'Lo usa' : 'No entró',
      hint: visitaTexto || 'Todavía no lo ve el cliente',
      tone: (!project.pafPortal?.publishedAt || !visita ? 'warn' : 'good') as 'warn' | 'good',
      on: currentSection === 'portal', go: () => setFichaSection('portal'),
    }] : []),
    {
      key: 'cobros', label: 'Por cobrar', icon: DollarSign,
      value: privacyMode ? '$ ••••' : billing.saldoPendiente > 0 ? formatCurrencyAmount(billing.saldoPendiente, billing.currency, true) : 'Al día',
      hint: billing.saldoPendiente > 0 ? 'Saldo pendiente' : 'No debe nada',
      tone: billing.saldoPendiente > 0 ? undefined : 'good',
      on: currentSection === 'cobros', go: () => setFichaSection('cobros'),
    },
    {
      key: 'tareas', label: 'Tareas', icon: IconTareas,
      value: conPortal ? (suyas.length || nuestras ? `${suyas.length} suyas · ${nuestras} nuestras` : 'Ninguna') : tareasAbiertas.length ? `${tareasAbiertas.length} ${tareasAbiertas.length === 1 ? 'abierta' : 'abiertas'}` : 'Ninguna',
      hint: conPortal ? (suyasVencidas ? `${suyasVencidas} ${suyasVencidas === 1 ? 'vencida' : 'vencidas'} de su lado` : 'Nada vencido') : tareasAtrasadas ? `${tareasAtrasadas} ${tareasAtrasadas === 1 ? 'atrasada' : 'atrasadas'}` : 'Nada atrasado',
      tone: (conPortal ? suyasVencidas : tareasAtrasadas) ? 'warn' : undefined,
      on: conPortal ? false : currentSection === 'cliente' && shownTab === 'trabajo', go: conPortal ? () => setFichaSection('portal') : irATrabajo,
    },
    {
      key: 'reunion', label: 'Próxima reunión', icon: IconReunion,
      value: proximaReunion ? `${fechaCorta(proximaReunion.date)}${proximaReunion.time ? ` · ${proximaReunion.time}` : ''}` : 'Sin reunión',
      hint: proximaReunion ? proximaReunion.title : 'Agendar',
      on: false, go: conPortal ? () => abrirPanel('reuniones') : irATrabajo,
    },
  ];

  // De un vistazo, en una fila de chips (antes 4 tarjetas grandes que repetían lo de abajo)
  const chipsVistazo = (
    <div className="flex flex-wrap gap-2" aria-label="De un vistazo">
      {vistazo.filter((t) => !(conPortal && (t.key === 'portal' || t.key === 'tareas'))).map((t) => {
        const Icon = t.icon;
        return (
          <button key={t.key} type="button" onClick={() => { hapticFeedback.light(); t.go(); }} aria-pressed={t.on} title={t.hint}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-3.5 text-xs transition ${t.on ? 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'}`}>
            <Icon className="h-3.5 w-3.5 text-[var(--text-tertiary)]" aria-hidden />
            <span className="text-[var(--text-secondary)]">{t.label}</span>
            <span className={`font-semibold tabular-nums ${t.tone === 'warn' ? 'text-orange-500' : t.tone === 'good' ? 'text-[var(--semantic-green)]' : 'text-[var(--text-primary)]'}`}>{t.value}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-zinc-950 text-zinc-100 animate-in slide-in-from-right-4 duration-150">
      {/* Top Mobile Bar / Desktop Breadcrumb Bar */}
      <div 
        style={{ paddingTop: 'max(0.75rem, calc(env(safe-area-inset-top, 0px) + 0.65rem))' }}
        className={`sticky top-0 z-20 bg-zinc-950/95 backdrop-blur-md border-b border-zinc-800/80 px-4 py-3 flex items-center justify-between touch-manipulation ${isPaf || isWebClient ? 'lg:hidden' : ''}`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              hapticFeedback.light();
              onBack();
            }}
            className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition active:scale-95 cursor-pointer flex items-center gap-1.5 text-xs font-semibold touch-manipulation"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Volver a Clientes</span>
          </button>
          <div className="h-4 w-[1px] bg-zinc-800 hidden sm:block" />
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-500 font-medium hidden sm:inline">
              {isPaf ? 'Programa PAF' : 'Desarrollo Web'}
            </span>
            <span className="text-xs text-zinc-600 hidden sm:inline">/</span>
            <span className="text-xs font-bold text-zinc-200 truncate max-w-[200px] sm:max-w-xs">
              {project.clientName}
            </span>
          </div>
        </div>

        {/* Estado manual: solo para clientes que no son PAF ni Web (esos tienen su semáforo) */}
        <div className={`relative ${isPaf || isWebClient ? 'hidden' : ''}`}>
          <button
            type="button"
            onClick={() => setShowStatusPicker(prev => !prev)}
            className={`px-3 py-1 rounded-full text-xs flex items-center gap-1.5 transition cursor-pointer ${statusConfig.badgeClass}`}
            title="Cambiar estado de cliente"
          >
            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="font-bold">{statusConfig.label}</span>
            <SlidersHorizontal className="w-3 h-3 opacity-60 ml-0.5" />
          </button>

          {showStatusPicker && (
            <>
              <div 
                className="fixed inset-0 z-40" 
                onClick={() => setShowStatusPicker(false)} 
              />
              <div className="absolute right-0 mt-2 w-64 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl z-50 p-2 space-y-1 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-2 py-1 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                  Cambiar estado visual
                </div>
                {(Object.keys(VISUAL_STATUS_CONFIGS) as ProjectVisualStatus[]).map(statusKey => {
                  const cfg = VISUAL_STATUS_CONFIGS[statusKey];
                  const isCurrent = project.statusOverride === statusKey || (!project.statusOverride && statusConfig.id === statusKey);
                  return (
                    <button
                      key={statusKey}
                      type="button"
                      onClick={() => handleSetStatusOverride(statusKey)}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs transition text-left cursor-pointer ${
                        isCurrent ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-300 hover:bg-zinc-800/60 hover:text-white'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${cfg.dotColor}`} />
                      <div className="flex flex-col truncate">
                        <span>{cfg.label}</span>
                        <span className="text-[10px] text-zinc-500 font-normal truncate">{cfg.description}</span>
                      </div>
                    </button>
                  );
                })}

                {project.statusOverride && (
                  <button
                    type="button"
                    onClick={handleClearStatusOverride}
                    className="w-full mt-1 pt-1.5 border-t border-zinc-800 text-[11px] text-zinc-400 hover:text-white flex items-center justify-center gap-1 py-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restablecer cálculo automático</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* En pantalla grande: quién es y cómo viene a la izquierda (fijo), el trabajo a la derecha. En el celular, uno debajo del otro. */}
      {/* En "Portal" (PAF y web) el panel usa todo el ancho, como el diseño de dic 2026: arriba quién es, abajo el trabajo */}
      <div className={anchoPortal ? 'max-w-[1400px] w-full mx-auto p-4 sm:p-6 space-y-5' : 'max-w-3xl lg:max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-4 lg:space-y-0 lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-6 lg:items-start'}>

        {/* Quién es, cómo contactarlo y cómo viene */}
        <aside className={anchoPortal ? 'w-full' : `w-full space-y-4 lg:sticky lg:overflow-y-auto lg:pr-1 ${isPaf || isWebClient ? 'lg:top-4 lg:max-h-[calc(100vh-6rem)]' : 'lg:top-[4.5rem] lg:max-h-[calc(100vh-9rem)]'}`}>
          <header className={anchoPortal ? 'flex flex-wrap items-center gap-x-6 gap-y-3' : 'space-y-4 pt-2 lg:pt-0'}>
            <div className={`flex items-start gap-3 ${anchoPortal ? 'min-w-[16rem] flex-1' : ''}`}>
              <span className="flex w-12 h-12 shrink-0 items-center justify-center rounded-full text-base font-semibold" style={{ background: colorDe(project), color: '#fff' }} aria-hidden>{iniciales(project.clientName)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className={`${anchoPortal ? 'font-display text-[30px]' : 'text-2xl'} font-semibold tracking-tight leading-tight text-zinc-100 break-words`}>{project.clientName}</h1>
                  {anchoPortal && !project.archived && !project.isLead && (() => {
                    const n = salud.motivos.some((m) => m.nivel === 'riesgo') ? { c: '#F43F5E', t: 'Para atender' } : salud.motivos.some((m) => m.texto !== 'Sin próxima acción definida') ? { c: '#D9A02F', t: 'Para mirar' } : { c: '#2FB878', t: 'Al día' };
                    return <span className="cd-chip gap-1.5" style={{ background: `${n.c}24`, color: n.c }} title={salud.motivos.map((m) => m.texto).join(' · ') || 'Al día'}><span className="h-2 w-2 rounded-full" style={{ background: n.c }} />{n.t}</span>;
                  })()}
                </div>
                {cronometro !== null && (
                  <button type="button" onClick={() => { setFichaSection('cliente'); setActiveTab('horas'); }} className="cd-chip mt-1 gap-1.5 bg-[var(--bg-surface-muted)] text-[var(--text-primary)]" title="El cronómetro de Horas sigue andando">
                    <Clock className="h-3.5 w-3.5" aria-hidden />{formatoCronometro(cronometro)} con {project.clientName}
                  </button>
                )}
                <p className="mt-1 text-sm text-zinc-400">
                  {[project.ownerName, isPaf ? 'Programa PAF' : isWebClient ? 'Web' : null, project.isLead ? 'Posible cliente' : null, (project.startDate || project.createdAt) ? `desde el ${(project.startDate || project.createdAt)!.slice(0, 10).split('-').reverse().slice(0, 2).join('/')}` : null].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="relative shrink-0">
                <button type="button" onClick={() => setMasOpciones((v) => !v)} aria-label="Más opciones: archivar o eliminar" aria-expanded={masOpciones} className="flex w-10 h-10 items-center justify-center rounded-full border border-zinc-700 text-zinc-300 hover:bg-zinc-800">⋯</button>
                {masOpciones && (
                  <>
                    <span className="fixed inset-0 z-30" onClick={() => setMasOpciones(false)} aria-hidden />
                    <span className="absolute right-0 top-full z-40 mt-1 w-48 rounded-xl border border-zinc-700 bg-zinc-900 p-1 shadow-2xl">
                      <button type="button" onClick={() => { setMasOpciones(false); setConfirmArchive(true); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-zinc-200 hover:bg-zinc-800"><Archive className="w-3.5 h-3.5" />{project.archived ? 'Desarchivar' : 'Archivar'}</button>
                      <button type="button" onClick={() => { setMasOpciones(false); setConfirmDelete(true); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-rose-300 hover:bg-rose-500/10"><Trash2 className="w-3.5 h-3.5" />Eliminar cliente</button>
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {project.clientPhone ? <>
                <a href={formatWhatsAppUrl(project.clientPhone, `Hola ${project.ownerName || project.clientName}, te escribo desde .Cero…`)} target="_blank" rel="noreferrer" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-zinc-100 px-4 text-sm font-medium text-zinc-950"><MessageCircle className="w-4 h-4" />WhatsApp</a>
                <a href={formatTelUrl(project.clientPhone)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-zinc-700 px-4 text-sm text-zinc-200 hover:bg-zinc-800"><Phone className="w-4 h-4" />Llamar</a>
              </> : <span className="inline-flex min-h-[40px] items-center text-xs text-zinc-500">Sin teléfono cargado</span>}
              {project.websiteUrl && <a href={project.websiteUrl.startsWith('http') ? project.websiteUrl : `https://${project.websiteUrl}`} target="_blank" rel="noreferrer" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-zinc-700 px-4 text-sm text-zinc-200 hover:bg-zinc-800"><Globe className="w-4 h-4" />Su web</a>}
              {project.instagramUrl && <a href={project.instagramUrl.startsWith('http') ? project.instagramUrl : `https://instagram.com/${project.instagramUrl.replace('@', '')}`} target="_blank" rel="noreferrer" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-zinc-700 px-4 text-sm text-zinc-200 hover:bg-zinc-800"><Instagram className="w-4 h-4" />Instagram</a>}
            </div>

            {!project.archived && !project.isLead && !anchoPortal && (
              <section aria-label="Cómo viene" className="space-y-1">
                <p className="text-xs text-zinc-500">Cómo viene</p>
                <p className="text-lg font-normal leading-snug tracking-tight text-zinc-100">{fraseComoViene}</p>
                {isPaf && <ArranqueEditor project={project} incomes={incomes} onUpdateProject={onUpdateProject} />}
              </section>
            )}
          </header>

          {project.ejemplo && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/[0.06] p-4">
              <p className="flex-1 min-w-[12rem] text-xs text-zinc-200"><span className="font-bold">Cliente de ejemplo.</span> Datos inventados para ver todo armado. Su portal lo ves solo vos (entrá a /portal con tu cuenta) y sus reuniones no van a tu Calendar.</p>
              <button type="button" onClick={() => {
                if (!window.confirm('¿Borrar el cliente de ejemplo, sus reuniones y su portal?')) return;
                meetings.filter((m) => m.projectId === project.id).forEach((m) => onDeleteMeeting(m.id));
                onDeleteProject(project.id);
              }} className="shrink-0 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-rose-500/15 hover:text-rose-300">Borrar el ejemplo</button>
            </div>
          )}

          {!anchoPortal && <>
          {/* Una sola próxima acción: lo primero que ves */}
          {!project.archived && !isPaf && <ProximaAccionCard project={project} onUpdateProject={onUpdateProject} />}
          {/* En el celular esto se abre a pedido, así el scroll es corto */}
          <button type="button" onClick={() => setMasInfo((v) => !v)} aria-expanded={masInfo} className="lg:hidden flex w-full min-h-[44px] items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 px-4 text-left text-sm text-zinc-200">
            <span>Cómo está y su carpeta{salud.motivos.some((m) => m.nivel === 'riesgo') && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-rose-400 align-middle" aria-label="Hay algo en riesgo" />}</span>
            <IconPlegar className={`h-4 w-4 text-zinc-500 transition-transform ${masInfo ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          <div className={`space-y-4 ${masInfo ? '' : 'hidden lg:block'}`}>
          {/* Cómo está: lo que pide atención y si entra a su portal */}
          {!project.archived && !project.isLead && <ClienteSaludCard salud={{ ...salud, motivos: salud.motivos.filter((m) => m.texto !== 'Sin próxima acción definida'), nivel: salud.motivos.some((m) => m.nivel === 'riesgo') ? 'riesgo' : salud.motivos.some((m) => m.texto !== 'Sin próxima acción definida') ? 'atencion' : 'ok' }} visita={textoVisita(project, visita, todayStr)} />}
            <ProjectDriveCard project={project} />
          </div>
          {/* Lo de hoy con este cliente: cada cosa lleva a donde se resuelve */}
          {paraHoy.length > 0 && (
            <section aria-label="Para hoy" className="space-y-1">
              <p className="text-xs text-zinc-500">Para hoy con {project.clientName}</p>
              <ul className="divide-y divide-zinc-800 border-y border-zinc-800">
                {paraHoy.map((it, i) => (
                  <li key={`${it.tipo}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                    <p className="min-w-[14rem] flex-1 text-sm text-zinc-100">{(() => { const t = it.texto.replace(`${project.clientName}: `, ''); return t.charAt(0).toUpperCase() + t.slice(1); })()}{it.nota && <span className="text-orange-400"> · {it.nota}</span>}</p>
                    <button type="button" onClick={() => (it.tipo === 'revisar' ? abrirPanel('ahora') : it.tipo === 'reunion' ? abrirPanel('reuniones') : conPortal ? setFichaSection('portal') : irATrabajo())} className="shrink-0 min-h-[36px] rounded-full border border-[var(--border-strong)] px-3.5 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]">
                      {it.tipo === 'revisar' ? 'Revisarla' : it.tipo === 'reunion' ? 'Prepararla' : it.tipo === 'acuerdos' ? 'Anotar' : it.tipo === 'plan' ? 'Ir al plan' : it.tipo === 'accesos' ? 'Ver accesos' : 'Abrir'}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          </>}
        </aside>

        {/* El trabajo: de un vistazo arriba, y las tres partes de la ficha */}
        <div className="min-w-0 space-y-4">
          {/* De un vistazo, en chico. En PAF y web va dentro del panel, debajo de "Ahora" */}
          {!(conPortal && currentSection === 'portal') && chipsVistazo}

          {/* PAF fuera de Trabajo: el mismo avance (el paso del Camino), en una línea que lleva al paso */}
          {isPaf && currentSection !== 'portal' && (
            <button type="button" onClick={() => setFichaSection('portal')} className="cd-card flex min-h-[44px] w-full items-center gap-3 px-4 text-left">
              <span className="flex-1 text-sm text-[var(--text-primary)]">{avancePaf(project).label}</span>
              <span className="text-xs text-[var(--text-secondary)]">Ver el paso</span>
              <ArrowRight className="h-4 w-4 text-[var(--text-tertiary)]" aria-hidden />
            </button>
          )}

          {/* Las tres partes de la ficha */}
          <nav className={`sticky top-[calc(env(safe-area-inset-top,0px)+3.75rem)] z-10 grid grid-cols-3 gap-1 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-1 backdrop-blur-md ${isPaf || isWebClient ? 'lg:top-2' : ''}`} aria-label="Partes de la ficha">
            {([
              { id: 'portal' as FichaSection, label: 'Trabajo', icon: Globe, hidden: !(isPaf || isWebClient) },
              { id: 'cobros' as FichaSection, label: 'Cobros', icon: DollarSign },
              { id: 'cliente' as FichaSection, label: 'Cliente', icon: User },
            ]).filter((t) => !t.hidden).map((t) => {
              const Icon = t.icon;
              const on = currentSection === t.id;
              return (
                <button key={t.id} type="button" aria-current={on ? 'page' : undefined} onClick={() => { hapticFeedback.light(); setFichaSection(t.id); }}
                  className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition ${on ? 'bg-[var(--solid-contrast-bg)] text-[var(--solid-contrast-text)]' : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'}`}>
                  <Icon className="w-3.5 h-3.5" />{t.label}
                </button>
              );
            })}
          </nav>

          {currentSection === 'cobros' && <ClientAdminStrip project={project} billing={billing} meetings={meetings} privacyMode={privacyMode} onRegisterPayment={() => { hapticFeedback.medium(); setEditingPayment(null); setShowRegisterPaymentModal(true); }} onWhatsappCobro={() => handleSendSmartWhatsApp()} />}

          {currentSection === 'portal' && <div>
            <PafAdminPanel
              key={project.id}
              project={project}
              meetings={meetings}
              onUpdateProject={onUpdateProject}
              onAddMeeting={onAddMeeting}
              onUpdateMeeting={onUpdateMeeting}
              onToggleMeeting={onToggleMeeting}
              onDeleteMeeting={onDeleteMeeting}
              onAddTask={onAddTask}
              showAlta={isPaf}
              seccionPedida={pedidoPanel}
              resumen={chipsVistazo}
            />
          </div>}

        {currentSection !== 'portal' && (
        <main className="min-w-0 space-y-4">
          {/* El portal anterior por link (/alumno y /panel) quedó obsoleto el 09/12: el estudio usa solo /portal */}
          {/* Universal Timeline de Cuotas con Chips & Barra de Progreso */}
          {currentSection === 'cobros' && (
          <ClientInstallmentTimeline
            project={project}
            incomes={incomes}
            privacyMode={privacyMode}
            onSelectCuota={(id) => setSelectedCuotaId(id)}
            onOpenAgreementEditor={() => setIsEditingAgreement(true)}
          />
          )}

          {/* Horizontal Tabs: 5 Unified Tabs per Stage 3 spec: Resumen · Cobros · Trabajo · Notas · Horas */}
          {currentSection === 'cliente' && <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-2xl p-1.5">
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-0.5">
              {(isPaf ? [
                { id: 'trabajo' as ClientTab, label: `Lo mío con ${project.clientName} (${clientTasks.filter((t) => !t.completed).length})`, icon: CheckCircle2 },
                { id: 'historial' as ClientTab, label: 'Historial', icon: History },
              ] : [
                { id: 'resumen' as ClientTab, label: 'Resumen', icon: Sparkles },
                { id: 'historial' as ClientTab, label: 'Historial', icon: History },
                { id: 'trabajo' as ClientTab, label: `Trabajo (${clientTasks.length + clientMeetings.length})`, icon: CheckCircle2 },
              ]).concat([
                { id: 'notas' as ClientTab, label: 'Notas & Links', icon: FileText },
                { id: 'horas' as ClientTab, label: `Horas (${timeLogs.filter(t => t.projectId === project.id).length})`, icon: Clock },
              ]).map(tab => {
                const Icon = tab.icon;
                const isActive = shownTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      hapticFeedback.light();
                      setActiveTab(tab.id);
                    }}
                    className={`min-h-[44px] sm:min-h-[34px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                      isActive
                        ? 'bg-[var(--solid-contrast-bg)] text-[var(--solid-contrast-text)] shadow-xs'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>}

          {/* TAB CONTENTS (FADE-IN NO RELOAD) */}
          <div className="space-y-4">
            {/* 1. RESUMEN: 5-Second Executive Dashboard */}
            {/* Cliente nuevo sin tareas: tareas de arranque con un toque */}
            {shownTab === 'resumen' && !project.isLead && !project.onboardingApplied && clientTasks.length === 0 && (
              <OnboardingTemplateCard project={project} onAddTask={onAddTask} onUpdateProject={onUpdateProject} />
            )}

            {shownTab === 'resumen' && (
              <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-2xl p-5 space-y-5 animate-in fade-in duration-150">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-zinc-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                      <span>Resumen Ejecutivo</span>
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Estado, contacto y cobros. Lo que sigue está arriba, en «Próxima acción».
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFichaSection('cobros')}
                    className="text-xs text-emerald-400 hover:underline font-semibold flex items-center gap-1"
                  >
                    <span>Ver detalle de cobros</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 5-Second 3-Grid Metrics */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Metric 1: Estado del Proyecto */}
                  <div className="p-3.5 rounded-xl bg-zinc-950/60 border border-zinc-800 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Estado</span>
                    <div className="flex items-center gap-2">
                      <StatusIcon className="w-4 h-4 text-[var(--accent)]" />
                      <span className="text-xs font-bold text-zinc-100">{statusConfig.label}</span>
                    </div>
                    <span className="text-[10px] text-zinc-400 block truncate">{statusConfig.description}</span>
                  </div>

                  {/* Metric 3: Último Contacto / Semáforo */}
                  <div className="p-3.5 rounded-xl bg-zinc-950/60 border border-zinc-800 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Contacto</span>
                    {/* Calculado (última reunión o contacto anotado), no fijo */}
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${contacto.tono === 'ok' ? 'bg-emerald-500' : contacto.tono === 'atencion' ? 'bg-amber-400' : contacto.tono === 'riesgo' ? 'bg-rose-500' : 'bg-zinc-500'}`} />
                      <span className="text-xs font-bold text-zinc-100">{contacto.texto}</span>
                    </div>
                    <div className="flex items-center gap-2 pt-0.5">
                      {project.clientPhone && (
                        <a
                          href={formatWhatsAppUrl(project.clientPhone, `Hola ${project.ownerName || project.clientName}, ¿cómo estás?`)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-emerald-400 font-semibold hover:underline flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      {project.clientPhone && (
                        <a
                          href={formatTelUrl(project.clientPhone)}
                          className="text-[11px] text-zinc-300 font-semibold hover:underline flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" />
                          <span>Llamar</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Progress bar inside Resumen */}
                <div className="space-y-1.5 pt-2">
                  <span className="text-xs font-semibold text-zinc-300 block">Progreso financiero</span>
                  <ProjectPaymentProgressBar
                    project={project}
                    incomes={incomes}
                    usdRate={usdRate}
                    privacyMode={privacyMode}
                    onOpenRegisterPayment={() => {
                      setEditingPayment(null);
                      setShowRegisterPaymentModal(true);
                    }}
                  />
                </div>

                {/* Puntualidad y Hábitos de Pago */}
                <ClientPaymentHabitsCard
                  project={project}
                  incomes={incomes}
                  privacyMode={privacyMode}
                />

                {/* Sección Horizonte (Largo Plazo, Fechas, Frente & Capacidad) */}
                <div className="p-4 sm:p-5 rounded-2xl bg-zinc-950/70 border border-zinc-800 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
                        <Compass className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-zinc-100 font-heading">
                            Planificación en Horizonte
                          </h4>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
                            {derivedHorizon.frente} · {derivedHorizon.estado}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Parámetros para la línea de tiempo de largo plazo, cálculo de ocupación y reparto de frentes.
                        </p>
                      </div>
                    </div>

                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => {
                          hapticFeedback.light();
                          onNavigate('/horizonte');
                        }}
                        className="text-xs text-sky-400 hover:text-sky-300 font-semibold flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                      >
                        <span>Ver en Horizonte</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Configuración de campos de Horizonte */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    {/* 1. Fecha Inicio */}
                    <div className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                          Fecha Inicio
                        </label>
                        {project.horizonStart && (
                          <button
                            type="button"
                            onClick={() => onUpdateProject(project.id, { horizonStart: undefined })}
                            className="text-[10px] text-zinc-500 hover:text-zinc-300 underline cursor-pointer"
                            title="Volver a fecha derivada automáticamente"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                      <input
                        type="date"
                        value={project.horizonStart || ''}
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          onUpdateProject(project.id, { horizonStart: val || undefined });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-zinc-950 border border-zinc-700 text-zinc-200 focus:outline-none focus:border-sky-500 font-mono"
                      />
                      <span className="text-[10px] text-zinc-500 block truncate font-mono">
                        {project.horizonStart ? 'Manual (override)' : `Auto: ${derivedHorizon.inicio || 'Sin fechas'}`}
                      </span>
                    </div>

                    {/* 2. Fecha Fin */}
                    <div className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                          Fecha Fin
                        </label>
                        {project.horizonEnd && (
                          <button
                            type="button"
                            onClick={() => onUpdateProject(project.id, { horizonEnd: undefined })}
                            className="text-[10px] text-zinc-500 hover:text-zinc-300 underline cursor-pointer"
                            title="Volver a fecha derivada automáticamente"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                      <input
                        type="date"
                        value={project.horizonEnd || ''}
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          onUpdateProject(project.id, { horizonEnd: val || undefined });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-zinc-950 border border-zinc-700 text-zinc-200 focus:outline-none focus:border-sky-500 font-mono"
                      />
                      <span className="text-[10px] text-zinc-500 block truncate font-mono">
                        {project.horizonEnd ? 'Manual (override)' : `Auto: ${derivedHorizon.fin || 'Sin fechas'}`}
                      </span>
                    </div>

                    {/* 3. Frente (Override) */}
                    <div className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                          Frente de Trabajo
                        </label>
                        {project.frente && (
                          <button
                            type="button"
                            onClick={() => onUpdateProject(project.id, { frente: undefined })}
                            className="text-[10px] text-zinc-500 hover:text-zinc-300 underline cursor-pointer"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                      <select
                        value={project.frente || ''}
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          onUpdateProject(project.id, { frente: val || undefined });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-zinc-950 border border-zinc-700 text-zinc-200 focus:outline-none focus:border-sky-500 font-medium cursor-pointer"
                      >
                        <option value="">Automático ({derivedHorizon.frente})</option>
                        <option value="PAF">Método PAF</option>
                        <option value="Webs">Proyectos Web</option>
                        <option value="Otros">Otros Servicios</option>
                      </select>
                      <span className="text-[10px] text-zinc-500 block truncate font-mono">
                        {project.frente ? 'Manual (override)' : `Auto por tipo: ${derivedHorizon.frente}`}
                      </span>
                    </div>

                    {/* 4. Cupos Simultáneos */}
                    <div className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                          Cupos Simultáneos
                        </label>
                        <span className="text-[10px] text-zinc-500 font-mono">Def: 1</span>
                      </div>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={project.cupos ?? 1}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          onUpdateProject(project.id, { cupos: isNaN(val) || val < 1 ? 1 : val });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-zinc-950 border border-zinc-700 text-zinc-200 focus:outline-none focus:border-sky-500 font-mono font-bold"
                      />
                      <span className="text-[10px] text-zinc-500 block truncate">
                        Pesa como {derivedHorizon.cupos} {derivedHorizon.cupos === 1 ? 'lugar' : 'lugares'} en la ocupación mensual
                      </span>
                    </div>
                  </div>
                </div>

                {/* Project notes or quick description */}
                {project.notes && (
                  <div className="p-3 rounded-xl bg-zinc-950/40 border border-zinc-800 text-xs text-zinc-300">
                    <span className="font-semibold text-zinc-400 block mb-1">Notas / Objetivo:</span>
                    <p>{project.notes}</p>
                  </div>
                )}
              </div>
            )}

            {/* 2. COBROS (dic 2026): orden fijo. Arriba la franja con el único "Registrar pago", después las cuotas,
                los pagos que entraron y lo demás plegado. */}
            {shownTab === 'cobros' && (
              <div className="space-y-4 animate-in fade-in duration-150">
                <CorrerCuotasCard project={project} incomes={incomes} onUpdateProject={onUpdateProject} />

                {renderPaymentsSection()}

                <details className="cd-card group p-4">
                  <summary className="flex min-h-[40px] cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-[var(--text-primary)]">
                    <span>Más: promesas de pago, cómo paga y datos de cobro{billing.commitments.length > 0 && <span className="ml-1.5 text-[var(--text-tertiary)]">({billing.commitments.length})</span>}</span>
                    <ChevronDown className="h-4 w-4 text-[var(--text-tertiary)] transition group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="mt-3 space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          hapticFeedback.light();
                          setCommitmentAmount(billing.saldoPendiente > 0 ? String(billing.saldoPendiente) : '');
                          setShowAcordarPagoModal(true);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Anotar una promesa de pago</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => (onOpenStudioPaymentSettings ? onOpenStudioPaymentSettings() : setShowStudioSettings(true))}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Tus datos de cobro (CBU, alias)</span>
                      </button>
                    </div>

                    {/* Promesas de pago sueltas (para clientes sin acuerdo o algo fuera de las cuotas) */}
                    <section className="space-y-2" aria-label="Promesas de pago">
                      <h4 className="text-xs font-semibold text-[var(--text-secondary)]">Promesas de pago sueltas ({billing.commitments.length})</h4>
                      {billing.commitments.length === 0 ? (
                        <p className="text-xs text-[var(--text-tertiary)]">Ninguna. Si te dice "te pago el viernes", anotalo acá.</p>
                      ) : (
                        <ul className="space-y-2">
                          {billing.commitments.map((c) => (
                            <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold text-[var(--text-primary)]">{c.title}</span>
                                <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                                  {c.dueDate ? textoVence(c.dueDate, todayStr) : 'Sin fecha'} · {privacyMode ? '••••' : formatCurrencyAmount(c.amount, billing.currency, true)}
                                </span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    {/* Cómo paga: puntualidad y hábitos */}
                    <ClientPaymentHabitsCard
                      project={project}
                      incomes={incomes}
                      privacyMode={privacyMode}
                    />
                  </div>
                </details>
              </div>
            )}

            {/* 3. TRABAJO: 12 Semanas PAF o Entregables Web + Tareas & Reuniones vinculadas */}
            {shownTab === 'trabajo' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                {/* Seccion Colapsable 1: Tareas del Cliente */}
                <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-2xl overflow-hidden">
                  <div
                    onClick={() => setTrabajoTareasOpen(prev => !prev)}
                    className="p-4 flex items-center justify-between cursor-pointer select-none hover:bg-zinc-800/40 transition"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
                      <h4 className="text-sm font-bold text-zinc-100">
                        Tareas Vinculadas ({clientTasks.length})
                      </h4>
                      <span className="text-[11px] font-mono text-zinc-400">
                        ({clientTasks.filter(t => t.completed).length} hechas)
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowNewTaskInput(true);
                          setTrabajoTareasOpen(true);
                        }}
                        className="px-2.5 py-1 rounded-lg btn-solid-primary text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Tarea</span>
                      </button>
                      {trabajoTareasOpen ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                    </div>
                  </div>

                  {trabajoTareasOpen && (
                    <div className="p-4 border-t border-zinc-800/80 space-y-3">
                      {/* Inline new task form */}
                      {showNewTaskInput && (
                        <form onSubmit={handleQuickAddTask} className="flex gap-2 p-3 bg-zinc-950/70 border border-zinc-800 rounded-xl">
                          <input
                            type="text"
                            placeholder="Nombre de la tarea…"
                            value={newTaskTitle}
                            onChange={e => setNewTaskTitle(e.target.value)}
                            className="flex-1 bg-zinc-900 border border-zinc-700/80 rounded-lg px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[var(--accent)]"
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded-lg btn-solid-primary text-xs font-bold"
                          >
                            Agregar
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowNewTaskInput(false)}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-800 text-zinc-400 text-xs hover:text-white"
                          >
                            Cancelar
                          </button>
                        </form>
                      )}

                      {/* Task List */}
                      <div className="space-y-1.5">
                        {clientTasks.length === 0 ? (
                          <div className="p-4 text-center bg-zinc-950/40 rounded-xl border border-zinc-800/60 text-xs text-zinc-400">
                            Sin tareas pendientes
                          </div>
                        ) : (
                          clientTasks.map(t => (
                            <div
                              key={t.id}
                              className={`p-3 rounded-xl border flex items-start justify-between gap-3 transition ${
                                t.completed ? 'bg-zinc-950/40 border-zinc-800/50 opacity-65' : 'bg-zinc-950/80 border-zinc-800/80 hover:border-zinc-700'
                              }`}
                            >
                              <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticFeedback.medium();
                                    playTaskDone();
                                    onToggleTask(t.id);
                                  }}
                                  className="mt-0.5 text-zinc-400 hover:text-[var(--accent)] cursor-pointer"
                                >
                                  {t.completed ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                  ) : (
                                    <Circle className="w-4 h-4" />
                                  )}
                                </button>
                                <div className="flex-1 min-w-0">
                                  <p className={`text-xs ${t.completed ? 'line-through text-zinc-500' : 'text-zinc-200'}`}>
                                    {t.title}
                                  </p>
                                  <span className="text-[10px] text-zinc-500 font-mono">
                                    {t.date}
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  hapticFeedback.light();
                                  onDeleteTask(t.id);
                                }}
                                className="text-zinc-600 hover:text-red-400 p-1 rounded transition"
                                title="Eliminar tarea"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Seccion Colapsable 2: Sesiones / Reuniones (en PAF viven en Portal › Reuniones) */}
                {!isPaf && <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-2xl overflow-hidden">
                  <div
                    onClick={() => setTrabajoReunionesOpen(prev => !prev)}
                    className="p-4 flex items-center justify-between cursor-pointer select-none hover:bg-zinc-800/40 transition"
                  >
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-emerald-400" />
                      <h4 className="text-sm font-bold text-zinc-100">
                        Sesiones & Reuniones ({clientMeetings.length})
                      </h4>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setNuevaReunion({ fecha: getTodayString(), hora: '', titulo: `Reunión con ${project.clientName}` });
                          setTrabajoReunionesOpen(true);
                        }}
                        className="px-2.5 py-1 rounded-lg btn-solid-primary text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Agendar reunión</span>
                      </button>
                      {trabajoReunionesOpen ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                    </div>
                  </div>

                  {trabajoReunionesOpen && (
                    <div className="p-4 border-t border-zinc-800/80 space-y-2">
                      {nuevaReunion && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!nuevaReunion.fecha || !nuevaReunion.hora) return;
                            hapticFeedback.success();
                            onAddMeeting({
                              title: nuevaReunion.titulo.trim() || `Reunión con ${project.clientName}`,
                              date: nuevaReunion.fecha,
                              time: nuevaReunion.hora,
                              completed: false,
                              projectId: project.id,
                              projectName: project.clientName,
                            });
                            setNuevaReunion(null);
                          }}
                          className="cd-card space-y-2 p-3"
                          aria-label="Agendar reunión"
                        >
                          <input value={nuevaReunion.titulo} onChange={(e) => setNuevaReunion({ ...nuevaReunion, titulo: e.target.value })} aria-label="Título"
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 text-sm text-[var(--text-primary)]" />
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">Día
                              <input type="date" required value={nuevaReunion.fecha} onChange={(e) => setNuevaReunion({ ...nuevaReunion, fecha: e.target.value })}
                                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs text-[var(--text-primary)]" />
                            </label>
                            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">Hora
                              <input type="time" required value={nuevaReunion.hora} onChange={(e) => setNuevaReunion({ ...nuevaReunion, hora: e.target.value })}
                                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs text-[var(--text-primary)]" />
                            </label>
                            <span className="flex-1" />
                            <button type="button" onClick={() => setNuevaReunion(null)} className="h-9 rounded-xl px-3 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Cancelar</button>
                            <button type="submit" disabled={!nuevaReunion.fecha || !nuevaReunion.hora} className="btn-solid-primary h-9 px-3.5 text-xs disabled:opacity-40">Agendar</button>
                          </div>
                          <p className="text-[11px] text-[var(--text-tertiary)]">Va a tu agenda y a Google Calendar.</p>
                        </form>
                      )}
                      {clientMeetings.length === 0 ? (
                        <div className="p-4 text-center bg-zinc-950/40 rounded-xl border border-zinc-800/60 text-xs text-zinc-400">
                          Sin reuniones programadas
                        </div>
                      ) : (
                        clientMeetings.map(m => (
                          <div
                            key={m.id}
                            className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${
                              m.completed ? 'bg-zinc-950/40 border-zinc-800/50 opacity-65' : 'bg-zinc-950/80 border-zinc-800/80'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 flex-1 min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  hapticFeedback.medium();
                                  onToggleMeeting(m.id);
                                }}
                                className="mt-0.5 text-zinc-400 hover:text-emerald-400 cursor-pointer"
                              >
                                {m.completed ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                ) : (
                                  <Circle className="w-4 h-4" />
                                )}
                              </button>
                              <div className="flex-1 min-w-0">
                                <p className={`text-xs font-semibold ${m.completed ? 'line-through text-zinc-500' : 'text-zinc-200'}`}>
                                  {m.title}
                                </p>
                                <span className="text-[10px] text-zinc-500 font-mono">
                                  {m.date} {m.time ? `• ${m.time}` : ''}
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                hapticFeedback.light();
                                onDeleteMeeting(m.id);
                              }}
                              className="text-zinc-600 hover:text-red-400 p-1 rounded transition"
                              title="Eliminar reunión"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>}
              </div>
            )}

            {/* HISTORIAL: todo lo que pasó con el cliente */}
            {shownTab === 'historial' && (
              <ClientTimeline project={project} tasks={tasks} meetings={meetings} privacyMode={privacyMode} onUpdateProject={onUpdateProject} onNewDocument={onNewDocument} />
            )}

            {/* 4. NOTAS & LINKS */}
            {shownTab === 'notas' && (
            <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-2xl p-4"><ProjectKeyLinks
              links={project.keyLinks}
              onUpdateLinks={(links) => onUpdateProject(project.id, { keyLinks: links })}
              clientName={project.clientName}
            />
            </div>
          )}
          {shownTab === 'notas' && (
              <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-2xl p-5 space-y-4 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[var(--accent)]" />
                      <span>Bitácora, Requerimientos & Notas</span>
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Podés vincular notas con otras usando [[Nombre de Nota]].
                    </p>
                  </div>

                  {!editingNotes ? (
                    <button
                      type="button"
                      onClick={() => setEditingNotes(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Editar notas</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveNotes}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Guardar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotesText(project.notes || '');
                          setEditingNotes(false);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white text-xs"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>

                {editingNotes ? (
                  <textarea
                    rows={8}
                    value={notesText}
                    onChange={e => setNotesText(e.target.value)}
                    placeholder="Escribí notas libres, requerimientos técnicos, links a Figma o Drive…"
                    className="w-full bg-zinc-950 border border-zinc-700/80 rounded-xl p-3 text-xs text-zinc-200 focus:outline-none focus:border-[var(--accent)] font-mono leading-relaxed resize-y"
                  />
                ) : (
                  <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 min-h-[140px] text-xs text-zinc-300 font-mono whitespace-pre-wrap leading-relaxed">
                    {project.notes ? (
                      <LinkedText text={project.notes} catalog={catalog} onNavigate={onNavigate} />
                    ) : (
                      <span className="text-zinc-600 italic">Sin notas registradas. Hacé clic en "Editar" para escribir. Puedes usar [[Nombre]] para conectar.</span>
                    )}
                  </div>
                )}

                {/* Backlinks & Mini-grafo local de este cliente */}
                <div className="pt-4 border-t border-zinc-800/80 space-y-4">
                  <BacklinksPanel
                    entityId={project.id}
                    relations={relations}
                    catalog={catalog}
                    onNavigate={onNavigate}
                  />

                  <LocalGraphWidget
                    entityId={project.id}
                    catalog={catalog}
                    relations={relations}
                    onNavigate={onNavigate}
                    privacyMode={privacyMode}
                  />
                </div>
              </div>
            )}

            {/* 5. HORAS & TIME TRACKING */}
            {shownTab === 'horas' && (
              <div className="bg-zinc-900/90 border border-zinc-800/80 rounded-2xl p-5 space-y-4 animate-in fade-in duration-150">
                <div>
                  <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[var(--accent)]" />
                    <span>Control de Horas & Dedicación ({project.clientName})</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Registro de tiempo trabajado, cálculo de tarifa horaria y rentabilidad real.
                  </p>
                </div>

                <TimeTrackerSection
                  project={project}
                  timeLogs={timeLogs}
                  onAddTimeLog={onAddTimeLog}
                  onDeleteTimeLog={onDeleteTimeLog}
                  incomeCobrado={incomes.filter(i => i.projectId === project.id && i.status === 'cobrado').reduce((acc, c) => acc + c.amount, 0)}
                  incomeCurrency={resolveProjectCurrency(project.estimatedCurrency, project.estimatedPrice)}
                  privacyMode={privacyMode}
                />
              </div>
            )}
          </div>
        </main>
        )}
        </div>
      </div>

      {/* Confirmation Modal: Delete Project */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-zinc-100">¿Eliminar {project.clientName}?</h4>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Esta acción no se puede deshacer. Se desvincularán sus tareas asociadas.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-1.5 rounded-xl bg-zinc-800 text-xs text-zinc-300 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticFeedback.heavy();
                  onDeleteProject(project.id);
                  onBack();
                }}
                className="px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow-lg shadow-red-600/25"
              >
                Eliminar definitivamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Archive Project */}
      {confirmArchive && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
                <Archive className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-zinc-100">
                  {project.archived ? '¿Desarchivar cliente?' : '¿Archivar cliente?'}
                </h4>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {project.archived
                    ? 'El cliente volverá a aparecer en el listado activo de proyectos.'
                    : 'El cliente se moverá al archivo histórico y no aparecerá en el día a día.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setConfirmArchive(false)}
                className="px-3 py-1.5 rounded-xl bg-zinc-800 text-xs text-zinc-300 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticFeedback.medium();
                  onToggleArchive(project.id);
                  setConfirmArchive(false);
                }}
                className="px-4 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-strong)] text-white text-xs font-bold"
              >
                {project.archived ? 'Desarchivar' : 'Confirmar archivo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. Register / Edit Payment Modal */}
      <RegisterPaymentModal
        isOpen={showRegisterPaymentModal}
        onClose={() => {
          setShowRegisterPaymentModal(false);
          setEditingPayment(null);
        }}
        project={project}
        incomes={incomes}
        personalAccounts={personalAccounts}
        usdRate={usdRate}
        initialPayment={editingPayment}
        onSavePayment={handleSavePaymentInternal}
        onDeletePayment={handleDeletePaymentInternal}
      />

      {/* 2. Suggest Retainer Modal (Web projects) */}
      <SuggestRetainerModal
        isOpen={showSuggestRetainer}
        onClose={() => setShowSuggestRetainer(false)}
        project={project}
        onSaveRecurring={handleSaveRecurringPlan}
      />

      {/* 3. Datos de cobro (CBU/Alias): si App da su modal (que guarda), se usa ese; este queda solo de respaldo */}
      {!onOpenStudioPaymentSettings && (
        <StudioPaymentSettingsModal
          isOpen={showStudioSettings}
          onClose={() => setShowStudioSettings(false)}
          settings={studioSettings || {}}
          onSave={() => setShowStudioSettings(false)}
        />
      )}

      {/* 4. Acordar Próximo Pago Modal */}
      {showAcordarPagoModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div 
            className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-bold">
                  Compromiso de Cobro
                </span>
                <h4 className="text-base font-bold text-zinc-100">
                  Acordar Próximo Pago
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowAcordarPagoModal(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCommitment} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-300">
                  Concepto / Hito acordado
                </label>
                <input
                  type="text"
                  placeholder="Ej. Anticipo 50%, Entrega Web, Cuota 2"
                  value={commitmentTitle}
                  onChange={(e) => setCommitmentTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-zinc-300">
                    Monto estimado ({billing.currency}) *
                  </label>
                  {billing.saldoPendiente > 0 && (
                    <button
                      type="button"
                      onClick={() => setCommitmentAmount(String(billing.saldoPendiente))}
                      className="text-[10.5px] font-mono text-amber-400 hover:underline cursor-pointer"
                    >
                      Saldo total ({formatCurrencyAmount(billing.saldoPendiente, billing.currency)})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={commitmentAmount}
                  onChange={(e) => setCommitmentAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 font-mono text-sm font-bold text-zinc-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-300">
                  Fecha límite pactada *
                </label>
                <input
                  type="date"
                  required
                  value={commitmentDate}
                  onChange={(e) => setCommitmentDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 font-mono text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowAcordarPagoModal(false)}
                  className="px-3 py-2 rounded-xl text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold transition shadow-md shadow-amber-500/20 active:scale-95 cursor-pointer"
                >
                  Guardar compromiso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/** "Empezamos el …": cambia la semana del programa y, si querés, corre las cuotas sin cobrar */
function ArranqueEditor({ project, incomes, onUpdateProject }: { project: Project; incomes: IncomeRecord[]; onUpdateProject: (id: string, updates: Partial<Project>) => void }) {
  const actual = inicioPrograma(project)?.slice(0, 10);
  const [abierto, setAbierto] = useState(false);
  const [fecha, setFecha] = useState(actual || getTodayString());
  const agreement = useMemo(() => (abierto ? resolveProjectAgreement(project, incomes) : null), [abierto, project, incomes]);
  const sinCobrar = cuotasSinCobrar(agreement);
  const [correr, setCorrer] = useState(false);
  const ddmmaa = (d: string) => d.split('-').reverse().join('/');
  const dias = actual ? diasEntre(actual, fecha) : 0;
  const guardar = () => {
    const updates = cambiarArranque(project, actual, fecha, { agreement, correrCuotas: correr });
    if (!updates.pafStartDate) return;
    const nota = `Arranque del programa: ${ddmmaa(fecha)}${correr && sinCobrar.length && dias ? ` (cuotas sin cobrar corridas ${dias > 0 ? '+' : ''}${dias} días)` : ''}`;
    onUpdateProject(project.id, { ...updates, ...conHistorial(project, nota) });
    hapticFeedback.success();
    setAbierto(false);
  };
  if (!abierto) {
    return (
      <button type="button" onClick={() => { setFecha(actual || getTodayString()); setCorrer(false); setAbierto(true); }}
        className="text-xs text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline">
        {actual ? `Empezamos el ${ddmmaa(actual)} · cambiar` : 'Poner el día en que empezamos'}
      </button>
    );
  }
  return (
    <div className="mt-1 space-y-2 rounded-2xl border border-zinc-700 bg-zinc-900 p-3">
      <label className="flex flex-wrap items-center gap-2 text-sm text-zinc-200">
        Empezamos a trabajar el
        <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-sm text-zinc-100" />
      </label>
      <p className="text-xs text-zinc-500">Desde acá se cuentan las semanas (acá, en tu panel y en su portal).</p>
      {sinCobrar.length > 0 && dias !== 0 && (
        <label className="flex items-start gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={correr} onChange={(e) => setCorrer(e.target.checked)} className="mt-0.5" />
          <span>Correr también {sinCobrar.length === 1 ? 'la cuota sin cobrar' : `las ${sinCobrar.length} cuotas sin cobrar`} {Math.abs(dias)} días {dias > 0 ? 'para adelante' : 'para atrás'}{' '}
            <span className="text-zinc-500">({sinCobrar.map((c) => ddmmaa(c.dueDate.slice(0, 10)) + ' → ' + ddmmaa(sumarDias(c.dueDate, dias))).join(', ')})</span>
          </span>
        </label>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={guardar} disabled={!/^\d{4}-\d{2}-\d{2}$/.test(fecha)} className="rounded-full bg-zinc-100 px-4 py-1.5 text-xs font-medium text-zinc-950 disabled:opacity-40">Guardar</button>
        <button type="button" onClick={() => setAbierto(false)} className="rounded-full px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200">Cancelar</button>
      </div>
    </div>
  );
}

/** Mover las fechas de cobro sin entrar cuota por cuota: la próxima y, si querés, las que siguen */
function CorrerCuotasCard({ project, incomes, onUpdateProject }: { project: Project; incomes: IncomeRecord[]; onUpdateProject: (id: string, updates: Partial<Project>) => void }) {
  const agreement = useMemo(() => resolveProjectAgreement(project, incomes), [project, incomes]);
  const sinCobrar = cuotasSinCobrar(agreement);
  const proxima = sinCobrar[0];
  const [abierto, setAbierto] = useState(false);
  const [fecha, setFecha] = useState(proxima?.dueDate.slice(0, 10) || '');
  const [siguientes, setSiguientes] = useState(true);
  if (!proxima) return null;
  const ddmm = (d: string) => d.slice(0, 10).split('-').reverse().join('/');
  const dias = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? diasEntre(proxima.dueDate, fecha) : 0;
  const guardar = () => {
    if (!dias) { setAbierto(false); return; }
    const { billingAgreement, installments } = correrCuotas(agreement, dias, siguientes ? undefined : proxima.id);
    const cuantas = siguientes ? sinCobrar.length : 1;
    onUpdateProject(project.id, {
      billingAgreement, installments,
      ...conHistorial(project, `Cobros: ${cuantas === 1 ? `cuota ${proxima.number} pasa al ${ddmm(fecha)}` : `${cuantas} cuotas sin cobrar corridas ${dias > 0 ? '+' : ''}${dias} días (la próxima, al ${ddmm(fecha)})`}`),
    });
    hapticFeedback.success();
    setAbierto(false);
  };
  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 min-w-[12rem] text-sm text-zinc-200">
          Próxima cuota: <span className="font-medium">{proxima.title || `Cuota ${proxima.number}`}</span>, vence el {ddmm(proxima.dueDate)}
          {sinCobrar.length > 1 && <span className="text-zinc-500"> · faltan {sinCobrar.length}</span>}
        </p>
        {!abierto && <button type="button" onClick={() => { setFecha(proxima.dueDate.slice(0, 10)); setSiguientes(true); setAbierto(true); }} className="rounded-full border border-zinc-600 px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800">Cambiar fechas</button>}
      </div>
      {abierto && (
        <div className="space-y-2">
          <label className="flex flex-wrap items-center gap-2 text-sm text-zinc-200">
            La paso al
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-sm text-zinc-100" />
          </label>
          {sinCobrar.length > 1 && (
            <label className="flex items-start gap-2 text-xs text-zinc-300">
              <input type="checkbox" checked={siguientes} onChange={(e) => setSiguientes(e.target.checked)} className="mt-0.5" />
              <span>Correr las {sinCobrar.length - 1} siguientes los mismos días{dias ? ` (${sinCobrar.slice(1).map((c) => `${ddmm(c.dueDate)} → ${ddmm(sumarDias(c.dueDate, dias))}`).join(', ')})` : ''}</span>
            </label>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={guardar} className="rounded-full bg-zinc-100 px-4 py-1.5 text-xs font-medium text-zinc-950">Guardar</button>
            <button type="button" onClick={() => setAbierto(false)} className="rounded-full px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200">Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Si hay un cronómetro de Horas andando con este cliente: cuánto lleva (se ve en la ficha) */
function useCronometroActivo(projectId: string): number | null {
  const [inicio, setInicio] = useState<number | null>(() => leerCronometro(projectId)?.inicio ?? null);
  const [, setTick] = useState(0);
  React.useEffect(() => {
    const leer = () => setInicio(leerCronometro(projectId)?.inicio ?? null);
    leer();
    window.addEventListener(EVENTO_CRONOMETRO, leer);
    window.addEventListener('storage', leer);
    return () => { window.removeEventListener(EVENTO_CRONOMETRO, leer); window.removeEventListener('storage', leer); };
  }, [projectId]);
  React.useEffect(() => {
    if (inicio === null) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [inicio]);
  return inicio === null ? null : segundosDesde(inicio);
}
