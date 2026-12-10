import React, { useState } from 'react';
import { 
  Award, 
  Keyboard, 
  Clock, 
  DollarSign, 
  HelpCircle, 
  CheckCircle2, 
  Sparkles, 
  ShieldCheck, 
  Target, 
  Zap, 
  TrendingUp, 
  FileText,
  Search,
  MessageSquare,
  ArrowRight
} from 'lucide-react';
import { 
  PAF_PRO_PRICING, 
  PAF_BASE_PRICING, 
  PAF_LEAD_SCORING_INFO, 
  PAF_SALES_OBJECTIONS 
} from '../utils/pafTemplates';
import { hapticFeedback } from '../utils/haptics';
import { ShortcutsList } from '../components/ShortcutsList';

interface Props {
  privacyMode?: boolean;
}

export const AyudaView: React.FC<Props> = ({ privacyMode = false }) => {
  type HelpTab = 'paf' | 'atajos' | 'productividad' | 'finanzas';
  const [activeTab, setActiveTab] = useState<HelpTab>('paf');
  const [pafSubTab, setPafSubTab] = useState<'ofertas' | 'scoring' | 'objeciones'>('objeciones');

  const formatARS = (amount: number) => {
    if (privacyMode) return '$ ••••••';
    return `$ ${amount.toLocaleString('es-AR')}`;
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-surface)] text-[var(--text-primary)] rounded-2xl border border-[var(--border-subtle)] overflow-hidden">
      {/* Header Bar */}
      <div className="border-b border-[var(--border-subtle)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)]">
            <HelpCircle className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-[var(--text-primary)]">
              Ayuda y guías
            </h1>
            <p className="text-[10px] text-[var(--text-tertiary)]">
              Objeciones, cómo calificar prospectos, atajos y buenas prácticas
            </p>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="flex flex-wrap items-center gap-1 bg-[var(--bg-surface)] p-1 rounded-xl border border-[var(--border-subtle)]">
          {[
            { id: 'paf' as HelpTab, label: 'Vender PAF', icon: Award },
            { id: 'atajos' as HelpTab, label: 'Atajos', icon: Keyboard },
            { id: 'productividad' as HelpTab, label: 'Enfoque', icon: Clock },
            { id: 'finanzas' as HelpTab, label: 'Finanzas 50/50', icon: DollarSign },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  hapticFeedback.light();
                  setActiveTab(tab.id);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  isActive
                    ? 'btn-solid-primary shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Tab Content */}
      <div className="max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-6">
        
        {/* ================= TAB 1: METODO PAF ================= */}
        {activeTab === 'paf' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Secondary PAF Subtabs */}
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
              {[
                { id: 'ofertas' as const, label: 'Ofertas y precios', icon: Award },
                { id: 'scoring' as const, label: 'Calificar prospectos', icon: Target },
                { id: 'objeciones' as const, label: 'Objeciones', icon: MessageSquare },
              ].map(sub => {
                const Icon = sub.icon;
                const isCur = pafSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      hapticFeedback.light();
                      setPafSubTab(sub.id);
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      isCur
                        ? 'bg-[var(--bg-surface-muted)] text-[var(--accent)] border border-[var(--accent)]/40'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{sub.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Subtab: Ofertas. Los precios y lo que incluye cada oferta estaban fijos en el código
                y no coinciden con el PAF vigente (Presencia, Adquisición y Conversión). No se muestran
                hasta confirmarlos: manda el acuerdo aceptado por cada cliente. */}
            {pafSubTab === 'ofertas' && (
              <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5">
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">Precios: ver acuerdo vigente</h3>
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                  Los precios y lo que incluye cada oferta salen del acuerdo aceptado por cada cliente y de la propuesta PAF vigente,
                  no de esta ayuda. En la ficha de cada cliente está su acuerdo.
                </p>
              </div>
            )}

            {/* Subtab: Scoring */}
            {pafSubTab === 'scoring' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {Object.entries(PAF_LEAD_SCORING_INFO).map(([key, s]) => (
                    <div key={key} className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm ${
                          key === 'A' ? 'bg-[var(--accent)]/20 text-[var(--accent)]' : key === 'B' ? 'bg-amber-500/20 text-[var(--semantic-amber)]' : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                        }`}>
                          {key}
                        </span>
                        <div>
                          <h4 className="text-xs font-bold text-[var(--text-primary)]">{s.label}</h4>
                          <span className="text-[10px] text-[var(--text-tertiary)] font-mono">{s.badge}</span>
                        </div>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1 border-t border-[var(--border-subtle)]">
                        {s.criteria}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] font-medium pt-1">
                        Acción: {s.action}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Subtab: Objeciones */}
            {pafSubTab === 'objeciones' && (
              <div className="space-y-3">
                {PAF_SALES_OBJECTIONS.map((obj, i) => (
                  <div key={i} className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2">
                    <h4 className="text-xs font-black text-[var(--accent)] flex items-center gap-2">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Objeción: {obj.objection}</span>
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed bg-[var(--bg-app)] p-3 rounded-xl border border-[var(--border-subtle)] font-mono">
                      {obj.rebuttal}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: ATAJOS DE TECLADO (la lista única) ================= */}
        {activeTab === 'atajos' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            <ShortcutsList />
          </div>
        )}

        {/* ================= TAB 3: PRODUCTIVIDAD & POMODORO ================= */}
        {activeTab === 'productividad' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
              <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--accent)]" />
                <span>Bloques de Tiempo & Técnica Pomodoro para Agencias</span>
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                El CRM incorpora un temporizador persistente de 25 minutos de enfoque profundo y 5 minutos de pausa corta.
                Podés asociar cada bloque de tiempo a un cliente o tarea específica para contabilizar horas reales de entrega.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5">
                <span className="text-xs font-bold text-[var(--text-primary)]">1. Enfoque Profundo (25m)</span>
                <p className="text-xs text-[var(--text-secondary)]">Sin interrupciones, notificaciones silenciadas y una sola tarea a la vez.</p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5">
                <span className="text-xs font-bold text-[var(--text-primary)]">2. Pausa Corta (5m)</span>
                <p className="text-xs text-[var(--text-secondary)]">Desconexión visual, agua y respiración para recargar energía cognitiva.</p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5">
                <span className="text-xs font-bold text-[var(--text-primary)]">3. Registro de Horas</span>
                <p className="text-xs text-[var(--text-secondary)]">Al terminar, el tiempo se suma a las 26hs del Método PAF o dedicación web.</p>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 4: FINANZAS 50/50 ================= */}
        {activeTab === 'finanzas' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
              <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <span>Control de Flujo de Caja & Esquema 50/50</span>
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Reglas de oro para la estabilidad financiera de .CERO:
              </p>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Anticipo 50% Obligatorio:</strong> Ningún proyecto web o mentoría comienza sin la primera cuota o anticipo acreditado.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Recordatorios Automatizados:</strong> Usá los enlaces directos a WhatsApp 48hs antes del vencimiento de cuota.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Modo Privacidad:</strong> Activá el icono del ojo en cualquier momento si estás compartiendo pantalla con un cliente para ocultar saldos.</span>
                </li>
              </ul>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
