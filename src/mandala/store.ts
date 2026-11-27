import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { deepSanitize } from '../utils/firestoreService';
import { Mandala } from './types';
import { normalizeMandala } from './core';

// Un solo documento (settings/mandala): 1 lectura al abrir Objetivos y escrituras solo al editar.
const ref = () => doc(db, 'settings', 'mandala');

export function subscribeMandala(onChanged: (m: Mandala, exists: boolean) => void, onError?: (err: Error) => void) {
  return onSnapshot(
    ref(),
    (snap) => onChanged(normalizeMandala(snap.exists() ? (snap.data() as Partial<Mandala>) : null), snap.exists()),
    (err) => {
      console.warn('subscribeMandala error:', err);
      onError?.(err);
    }
  );
}

export async function saveMandala(m: Mandala): Promise<void> {
  await setDoc(ref(), deepSanitize({ ...m, updatedAt: new Date().toISOString() }));
}

/** El mes cerrado queda guardado como historial (settings/mandala_YYYY-MM) */
export async function saveMandalaHistorial(m: Mandala): Promise<void> {
  await setDoc(doc(db, 'settings', `mandala_${m.mes}`), deepSanitize({ ...m, cerradoAt: new Date().toISOString() }));
}
