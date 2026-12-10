import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { PersonalFinanceSettings } from '../../types';
import { hapticFeedback } from '../../utils/haptics';
import { isPersonalPinRequired, markPersonalUnlocked, isPersonalUnlocked } from '../../utils/personalPin';

interface Props {
  settings?: PersonalFinanceSettings;
  /** A dónde vuelve "Volver" si no querés poner el PIN */
  onBack?: () => void;
  backLabel?: string;
  children: React.ReactNode;
}

/**
 * Mismo PIN para las dos puertas de tus finanzas personales (Dinero → Personal y /mis-finanzas).
 * Lo desbloqueás una vez y queda abierto hasta que cerrás la pestaña del navegador.
 */
export const PersonalPinGate: React.FC<Props> = ({ settings, onBack, backLabel = 'Volver', children }) => {
  const [unlocked, setUnlocked] = useState(() => isPersonalUnlocked());
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  if (!isPersonalPinRequired(settings) || unlocked) return <>{children}</>;

  const handleNumberClick = (digit: string) => {
    hapticFeedback.light();
    setPinError(false);
    const nextPin = pinInput + digit;
    if (nextPin.length > 4) return;
    setPinInput(nextPin);
    if (nextPin.length === 4) {
      if (nextPin === settings?.customPin) {
        hapticFeedback.success();
        markPersonalUnlocked();
        setUnlocked(true);
      } else {
        hapticFeedback.warning();
        setPinError(true);
        setTimeout(() => setPinInput(''), 600);
      }
    }
  };

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-4 max-w-sm mx-auto animate-in fade-in">
      <div className="w-16 h-16 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] mb-6">
        <Lock className="w-8 h-8" aria-hidden />
      </div>
      <h2 className="text-xl font-semibold font-display text-[var(--text-primary)] mb-1">Tus finanzas personales</h2>
      <p className="text-[13px] text-[var(--text-secondary)] mb-8 text-center">Poné tu PIN de 4 números para verlas.</p>

      <div className={`flex items-center gap-4 mb-8 ${pinError ? 'animate-shake' : ''}`} aria-live="polite">
        {[0, 1, 2, 3].map(idx => (
          <div
            key={idx}
            className={`w-3.5 h-3.5 rounded-full transition-transform duration-200 ${
              pinInput.length > idx
                ? pinError ? 'bg-[var(--semantic-red)] scale-110' : 'bg-[var(--text-primary)] scale-110'
                : 'bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]'
            }`}
          />
        ))}
        {pinError && <span className="sr-only">PIN incorrecto</span>}
      </div>

      <div className="grid grid-cols-3 gap-3 w-full max-w-[280px]">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((key, i) => {
          if (key === '') return <div key={i} />;
          if (key === 'del') {
            return (
              <button
                key={key}
                type="button"
                onClick={() => { hapticFeedback.light(); setPinInput(prev => prev.slice(0, -1)); }}
                className="h-14 rounded-2xl bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] active:scale-95 transition flex items-center justify-center font-semibold text-[13px] cursor-pointer"
              >
                Borrar
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleNumberClick(key)}
              className="h-14 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)] text-[var(--text-primary)] text-xl font-semibold active:scale-95 transition cursor-pointer"
            >
              {key}
            </button>
          );
        })}
      </div>

      {onBack && (
        <button type="button" onClick={onBack} className="mt-8 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer">
          ← {backLabel}
        </button>
      )}
    </div>
  );
};
