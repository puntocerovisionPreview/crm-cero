import { collection, doc, getDocs, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { deepSanitize } from '../utils/firestoreService';
import { BIBLIOTECA_COLLECTION, ESCRITORIO_DOC, ESCRITORIO_VACIO, RECURSOS_INICIALES, type EscritorioDoc, type Recurso } from './model';

// Firestore: "biblioteca" (un recurso por documento) y "escritorio/general" (un solo documento).
// Se lee solo cuando se abre la pantalla: la biblioteca son decenas de documentos, no miles.

export function subscribeBiblioteca(onChanged: (items: Recurso[], desdeServidor: boolean) => void, onError?: (err: Error) => void) {
  return onSnapshot(
    collection(db, BIBLIOTECA_COLLECTION),
    (snap) => onChanged(snap.docs.map((d) => ({ ...(d.data() as Recurso), id: d.id })), !snap.metadata.fromCache),
    (err) => { console.warn('subscribeBiblioteca error:', err); onError?.(err); },
  );
}

/** Caché de la lectura suelta: abrir varias fichas seguidas no vuelve a leer la colección */
let cache: { at: number; items: Recurso[] } | null = null;
const CACHE_MS = 5 * 60 * 1000;

/** Una sola lectura (para la ficha y el selector del portal: no queda escuchando). Con caché de 5 minutos. */
export async function loadBiblioteca(force = false): Promise<Recurso[]> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.items;
  const snap = await getDocs(collection(db, BIBLIOTECA_COLLECTION));
  const items = snap.docs.map((d) => ({ ...(d.data() as Recurso), id: d.id }));
  cache = { at: Date.now(), items };
  return items;
}

/** Si la Biblioteca está vacía, carga los primeros recursos (una sola vez: después ya no está vacía) */
export async function sembrarSiVacia(actuales: Recurso[]): Promise<boolean> {
  if (actuales.length) return false;
  await Promise.all(RECURSOS_INICIALES.map(saveRecurso));
  return true;
}

export async function saveRecurso(r: Recurso): Promise<void> {
  cache = null;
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
