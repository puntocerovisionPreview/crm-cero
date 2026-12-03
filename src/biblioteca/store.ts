import { collection, doc, getDocs, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { deepSanitize } from '../utils/firestoreService';
import { BIBLIOTECA_COLLECTION, ESCRITORIO_DOC, ESCRITORIO_VACIO, type EscritorioDoc, type Recurso } from './model';

// Firestore: "biblioteca" (un recurso por documento) y "escritorio/general" (un solo documento).
// Se lee solo cuando se abre la pantalla: la biblioteca son decenas de documentos, no miles.

export function subscribeBiblioteca(onChanged: (items: Recurso[]) => void, onError?: (err: Error) => void) {
  return onSnapshot(
    collection(db, BIBLIOTECA_COLLECTION),
    (snap) => onChanged(snap.docs.map((d) => ({ ...(d.data() as Recurso), id: d.id }))),
    (err) => { console.warn('subscribeBiblioteca error:', err); onError?.(err); },
  );
}

/** Una sola lectura (para el selector del portal: no queda escuchando) */
export async function loadBiblioteca(): Promise<Recurso[]> {
  const snap = await getDocs(collection(db, BIBLIOTECA_COLLECTION));
  return snap.docs.map((d) => ({ ...(d.data() as Recurso), id: d.id }));
}

export async function saveRecurso(r: Recurso): Promise<void> {
  const { id, ...data } = r;
  await setDoc(doc(db, BIBLIOTECA_COLLECTION, id), deepSanitize(data), { merge: true });
}

export function subscribeEscritorio(onChanged: (d: EscritorioDoc) => void, onError?: (err: Error) => void) {
  return onSnapshot(
    doc(db, ...ESCRITORIO_DOC),
    (snap) => onChanged({ ...ESCRITORIO_VACIO, ...(snap.exists() ? (snap.data() as EscritorioDoc) : {}) }),
    (err) => { console.warn('subscribeEscritorio error:', err); onError?.(err); },
  );
}

export async function saveEscritorio(updates: Partial<EscritorioDoc>): Promise<void> {
  await setDoc(doc(db, ...ESCRITORIO_DOC), deepSanitize({ ...updates, actualizado: new Date().toISOString() }), { merge: true });
}
