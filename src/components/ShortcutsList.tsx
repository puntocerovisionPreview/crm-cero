import React from 'react';
import { atajosVisibles } from '../utils/shortcuts';
import { getUiPreferences } from '../utils/uiPreferences';

/** La lista única de atajos (la misma en la ventana "?", en Ajustes y en la Ayuda). */
export const ShortcutsList: React.FC = () => {
  const grupos = atajosVisibles(getUiPreferences().hideCerebro);
  return (
    <div className="space-y-4">
      {grupos.map(g => (
        <div key={g.title} className="space-y-1.5">
          <h4 className="text-[13px] font-semibold text-[var(--text-secondary)] px-1">{g.title}</h4>
          <ul className="rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
            {g.items.map(a => (
              <li key={a.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[14px]">
                <span className="text-[var(--text-primary)]">{a.desc}</span>
                <kbd className="px-2 py-0.5 text-[12px] font-semibold bg-[var(--bg-surface-muted)] text-[var(--text-primary)] rounded-md border border-[var(--border-subtle)] whitespace-nowrap">
                  {a.key}
                </kbd>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-[12px] text-[var(--text-tertiary)] px-1">Los atajos de una letra no andan mientras escribís en un campo.</p>
    </div>
  );
};
