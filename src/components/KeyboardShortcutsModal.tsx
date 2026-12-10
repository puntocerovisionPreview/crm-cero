import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { Sheet } from './Sheet';
import { ShortcutsList } from './ShortcutsList';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

// Ventana de atajos (tecla ?). Usa la misma lista que Ajustes → Ayuda y guías.
export const KeyboardShortcutsModal: React.FC<Props> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <Sheet
      label="Atajos de teclado"
      onClose={onClose}
      className="w-full max-w-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-2xl overflow-hidden"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-primary)]">
              <Keyboard className="w-5 h-5" aria-hidden />
            </span>
            <div>
              <h3 className="text-[17px] font-semibold font-display text-[var(--text-primary)]">Atajos de teclado</h3>
              <p className="text-[13px] text-[var(--text-secondary)]">Para moverte más rápido en la PC</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-10 h-10 flex items-center justify-center rounded-xl text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-[65vh] overflow-y-auto pr-1">
          <ShortcutsList />
        </div>
      </div>
    </Sheet>
  );
};
