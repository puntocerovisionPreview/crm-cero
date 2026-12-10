import { PersonalFinanceSettings } from '../types';

// Un solo desbloqueo por sesión del navegador, compartido por Dinero → Personal y /mis-finanzas.
const KEY = 'cero_pf_unlocked';

export function isPersonalPinRequired(settings?: Pick<PersonalFinanceSettings, 'pinEnabled' | 'customPin'>): boolean {
  return Boolean(settings?.pinEnabled && settings?.customPin);
}

export function isPersonalUnlocked(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markPersonalUnlocked(): void {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    // sin sessionStorage (modo privado viejo): queda desbloqueado solo en esta pantalla
  }
}

export function lockPersonal(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // nada
  }
}
