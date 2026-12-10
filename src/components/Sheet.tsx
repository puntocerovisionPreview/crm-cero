import React, { useEffect, useRef, useState } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

const MOBILE_QUERY = '(max-width: 767px)';

function useIsMobile() {
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return mobile;
}

// Ventanas abiertas, de abajo hacia arriba: Escape cierra solo la de arriba
const openStack: number[] = [];
let nextId = 1;

/** Panel por defecto en la compu: fondo, borde y ancho, en modo claro y oscuro */
export const SHEET_PANEL = 'w-[min(92vw,32rem)] max-h-[90dvh] overflow-y-auto bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[22px] shadow-[var(--shadow-float)]';

interface Props {
  onClose: () => void;
  /** Nombre del panel para lectores de pantalla */
  label: string;
  /** Clases del panel en escritorio (ancho, fondo, borde…). Si no se pasa, va SHEET_PANEL. */
  className?: string;
  /** Muestra la X de cerrar arriba a la derecha (por defecto, cuando se usa el panel por defecto) */
  closeButton?: boolean;
  children: React.ReactNode;
}

// Modal que se adapta: en el celular es un panel que sube desde abajo (Vaul),
// se arrastra para cerrar y respeta el teclado; en escritorio, el diálogo centrado de siempre.
// Se cierra con Escape, tocando afuera y (si tiene) con la X.
export const Sheet: React.FC<Props> = ({ onClose, label, className, closeButton, children }) => {
  const mobile = useIsMobile();
  const withClose = closeButton ?? !className;
  const panel = className || SHEET_PANEL;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Escape en la compu (en el celular lo maneja Vaul)
  useEffect(() => {
    if (mobile) return;
    const id = nextId++;
    openStack.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || openStack[openStack.length - 1] !== id) return;
      e.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const i = openStack.indexOf(id);
      if (i >= 0) openStack.splice(i, 1);
    };
  }, [mobile]);

  const xButton = withClose ? (
    <button
      type="button"
      onClick={onClose}
      aria-label="Cerrar"
      className="w-8 h-8 shrink-0 rounded-full bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
    >
      <X className="w-4 h-4" strokeWidth={2.5} aria-hidden />
    </button>
  ) : null;

  // En la PC, Escape cierra (en el celular lo maneja el panel)
  useEffect(() => {
    if (mobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobile, onClose]);

  if (mobile) {
    return (
      <Drawer.Root open onOpenChange={open => !open && onClose()} repositionInputs>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-[9998] bg-black/60" />
          <Drawer.Content
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-[9999] max-h-[94dvh] flex flex-col rounded-t-[20px] bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] outline-none text-[var(--text-primary)]"
          >
            <Drawer.Title className="sr-only">{label}</Drawer.Title>
            {withClose ? (
              <div className="relative shrink-0 h-11 flex items-center justify-end px-3">
                <div className="absolute left-1/2 -translate-x-1/2 top-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)]" aria-hidden />
                {xButton}
              </div>
            ) : (
              <div className="mx-auto mt-2.5 mb-1 h-1 w-10 shrink-0 rounded-full bg-[var(--border-strong)]" aria-hidden />
            )}
            <div className="flex-1 min-h-0 flex flex-col overflow-y-auto overscroll-contain safe-area-pb">
              {children}
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150"
        onMouseDown={e => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div role="dialog" aria-modal="true" aria-label={label} className={`relative my-auto t-modal-enter ${panel}`} onClick={e => e.stopPropagation()}>
          {withClose && <div className="sticky top-0 z-10 flex justify-end px-3 pt-3 -mb-2">{xButton}</div>}
          {children}
        </div>
      </div>
    </ModalPortal>
  );
};
