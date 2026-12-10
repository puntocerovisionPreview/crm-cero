import React, { useState } from 'react';
import { Home, Plus } from 'lucide-react';
import { Sheet } from './Sheet';
import { hapticFeedback } from '../utils/haptics';
import { HOME_PATH, MOBILE_BAR_SECTORS, SECTORS, Sector, sectorForPath } from '../utils/sectors';

interface Props {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenQuickAdd: () => void;
}

// Barra de abajo (celular), siempre igual: Mi día · Vender · [+] · Clientes · Dinero.
// Tocar el sector en el que ya estás abre sus pantallas (y el Inicio).
export const MobileNav: React.FC<Props> = ({ currentPath, onNavigate, onOpenQuickAdd }) => {
  // Full screen details hide bottom nav
  const isDetailScreen =
    (currentPath.startsWith('/clientes/') && currentPath !== '/clientes' && currentPath !== '/clientes/nuevo') ||
    currentPath.startsWith('/agenda/tarea/') ||
    currentPath.startsWith('/agenda/reunion/') ||
    currentPath === '/clientes/nuevo' ||
    currentPath.includes('/cobro/nuevo');

  const [sheetSector, setSheetSector] = useState<Sector | null>(null);
  if (isDetailScreen) return null;

  const current = sectorForPath(currentPath);
  const bar = MOBILE_BAR_SECTORS.map(k => SECTORS.find(s => s.key === k)).filter(Boolean) as Sector[];

  const renderTab = (s: Sector) => {
    const active = current?.key === s.key;
    return (
      <button
        key={s.key}
        type="button"
        onClick={() => {
          hapticFeedback.selection();
          if (active) setSheetSector(s);
          else onNavigate(s.items[0].path);
        }}
        aria-current={active ? 'page' : undefined}
        aria-label={active ? `${s.label}: ver sus pantallas` : s.label}
        className={`flex-1 flex flex-col items-center justify-center min-h-[48px] min-w-[56px] py-1 px-1 transition t-press cursor-pointer ${
          active ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <s.icon className="w-6 h-6 mb-0.5 stroke-[1.6]" style={active ? { color: s.tint } : undefined} aria-hidden />
        <span className="text-[11px] font-medium truncate max-w-full">{s.label}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Secciones"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-surface)]/80 backdrop-blur-xl backdrop-saturate-150 border-t border-[var(--border-subtle)] px-2 pt-1.5 pb-1 safe-area-pb select-none transition-colors"
    >
      <div className="flex items-center justify-between max-w-md mx-auto relative px-1">
        {bar.slice(0, 2).map(renderTab)}

        {/* Agregar rápido: abre lo que corresponde a la sección (en Dinero, un cobro) */}
        <button
          type="button"
          onClick={() => {
            hapticFeedback.medium();
            onOpenQuickAdd();
          }}
          className="flex items-center justify-center w-12 h-12 mx-1 rounded-full btn-solid-primary -mt-1 shrink-0 cursor-pointer t-press"
          title="Agregar rápido"
          aria-label={current?.key === 'finanzas' ? 'Registrar un cobro' : 'Agregar rápido'}
        >
          <Plus className="w-5 h-5 stroke-[2]" />
        </button>

        {bar.slice(2).map(renderTab)}
      </div>
      {sheetSector && (
        <Sheet onClose={() => setSheetSector(null)} label={`Pantallas de ${sheetSector.label}`}>
          <div className="px-4 pb-6 pt-2">
            <p className="text-[13px] font-semibold text-[var(--text-secondary)] px-1 pb-2">{sheetSector.label}</p>
            <ul className="rounded-[12px] bg-[var(--bg-surface-elevated)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {sheetSector.items.map(t => {
                const active = t.match(currentPath);
                return (
                  <li key={t.path}>
                    <button
                      type="button"
                      onClick={() => {
                        hapticFeedback.selection();
                        setSheetSector(null);
                        onNavigate(t.path);
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center gap-3 px-4 min-h-[48px] text-left text-[16px] cursor-pointer ${active ? 'font-semibold' : ''} text-[var(--text-primary)]`}
                    >
                      <t.icon className="w-5 h-5 shrink-0" aria-hidden />
                      {t.label}
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              onClick={() => {
                hapticFeedback.selection();
                setSheetSector(null);
                onNavigate(HOME_PATH);
              }}
              className="mt-3 w-full flex items-center gap-3 px-4 min-h-[48px] rounded-[12px] bg-[var(--bg-surface-elevated)] text-left text-[16px] text-[var(--text-primary)] cursor-pointer"
            >
              <Home className="w-5 h-5 shrink-0" aria-hidden />
              Inicio
            </button>
          </div>
        </Sheet>
      )}
    </nav>
  );
};
