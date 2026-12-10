import { doc, getDoc, setDoc, deleteField } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * "Tus 3 de hoy": una sola elección por día, igual en Inicio y en Hoy, y en el celu y la compu.
 * Se guarda en este dispositivo (respuesta instantánea) y en settings/top3_<fecha> (1 lectura por día y pantalla).
 */

const localKey = (d: string) => `cero_top3_${d}`;
const EVENT = 'cero-top3-change';
const fetched = new Set<string>();

export function readLocalTop3(date: string): string[] | null {
  try {
    const raw = localStorage.getItem(localKey(date));
    const v = raw ? JSON.parse(raw) : null;
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

function writeLocal(date: string, ids: string[] | null) {
  try {
    if (ids) localStorage.setItem(localKey(date), JSON.stringify(ids));
    else localStorage.removeItem(localKey(date));
  } catch {
    /* sin almacenamiento */
  }
  try {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { date, ids } }));
  } catch {
    /* sin ventana */
  }
}

export async function saveTop3(date: string, ids: string[] | null): Promise<void> {
  writeLocal(date, ids);
  fetched.add(date);
  try {
    await setDoc(doc(db, 'settings', `top3_${date}`), ids ? { ids, date, updatedAt: new Date().toISOString() } : { ids: deleteField(), date }, { merge: true });
  } catch (err) {
    console.warn('No se pudo guardar Tus 3 en la nube:', err);
  }
}

/** Lee una vez por día y sesión lo elegido en otro dispositivo. */
export async function syncTop3FromCloud(date: string): Promise<void> {
  if (fetched.has(date)) return;
  fetched.add(date);
  try {
    const snap = await getDoc(doc(db, 'settings', `top3_${date}`));
    const ids = snap.exists() ? (snap.data() as { ids?: unknown }).ids : null;
    const cloud = Array.isArray(ids) ? (ids as string[]) : null;
    const local = readLocalTop3(date);
    if (!snap.exists() && local) {
      // Elegidas acá antes de que hubiera copia en la nube: se suben
      await saveTop3(date, local);
    } else if (JSON.stringify(cloud) !== JSON.stringify(local)) {
      writeLocal(date, cloud);
    }
  } catch (err) {
    fetched.delete(date);
    console.warn('No se pudo leer Tus 3 de la nube:', err);
  }
}

export function onTop3Change(fn: (date: string, ids: string[] | null) => void): () => void {
  const h = (e: Event) => {
    const d = (e as CustomEvent).detail;
    fn(d.date, d.ids);
  };
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
