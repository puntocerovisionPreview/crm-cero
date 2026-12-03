import express from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { randomBytes } from 'crypto';
import { DrivePending, driveClient, driveRequest } from './driveOAuth';
import { ensureFolder } from './driveFiles';

/**
 * Subir un archivo a la Biblioteca: va a la carpeta "Biblioteca .CERO" que crea el CRM en el Drive de Juan.
 * La conexión de Drive (drive.file) solo puede escribir en carpetas que creó el CRM: por eso no usa
 * la carpeta ".CERO › Biblioteca" que Juan armó a mano (esa se sigue usando con links).
 * Firestore: lee y escribe un solo documento (el ID de la carpeta), nada más.
 */
export const BIBLIOTECA_MAX_BYTES = 30 * 1024 * 1024;
export const BIBLIOTECA_CARPETA = 'Biblioteca .CERO (CRM)';

/** Nombre de archivo seguro para Drive (sin barras ni caracteres de control) */
export function nombreArchivo(raw: string): string {
  const limpio = raw.replace(/[\u0000-\u001f\\/]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
  return limpio || 'Archivo';
}

export function registerBibliotecaUpload(app: express.Express, requireOwner: express.RequestHandler, getDb: () => Firestore | null) {
  app.post('/api/biblioteca/subir', requireOwner, express.raw({ type: () => true, limit: BIBLIOTECA_MAX_BYTES }), async (req, res) => {
    try {
      const db = getDb();
      if (!db) return res.status(503).json({ error: 'El servidor no tiene acceso a la base.' });
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || !body.length) return res.status(400).json({ error: 'No llegó ningún archivo.' });
      let nombre = 'Archivo';
      try { nombre = nombreArchivo(decodeURIComponent(String(req.headers['x-nombre'] || ''))); } catch { /* nombre por defecto */ }
      const tipo = String(req.headers['content-type'] || 'application/octet-stream').slice(0, 120);
      const compartir = req.headers['x-compartir'] === '1';

      const carpeta = await ensureFolder(db, 'biblioteca:carpeta', BIBLIOTECA_CARPETA);
      // Subida multipart: metadatos + contenido en un solo pedido
      const boundary = `cero${randomBytes(12).toString('hex')}`;
      const meta = JSON.stringify({ name: nombre, parents: [carpeta] });
      const multipart = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${tipo}\r\n\r\n`),
        body,
        Buffer.from(`\r\n--${boundary}--`),
      ]);
      const client = await driveClient(db);
      const subido = (await client.request<{ id: string; webViewLink?: string }>({
        url: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: multipart,
        timeout: 120000,
      })).data;
      // Solo si Juan lo pidió: "cualquiera con el link puede ver" (para mandarlo al portal de un cliente)
      if (compartir) await driveRequest(db, `files/${subido.id}/permissions?sendNotificationEmail=false`, 'POST', { type: 'anyone', role: 'reader' });
      res.json({ id: subido.id, url: subido.webViewLink || `https://drive.google.com/file/d/${subido.id}/view`, nombre, compartido: compartir });
    } catch (e: any) {
      if (e instanceof DrivePending) return res.status(409).json({ error: `${e.message} (Ajustes › Automatizaciones).` });
      const cupo = /RESOURCE_EXHAUSTED|quota/i.test(String(e?.message || ''));
      res.status(502).json({ error: cupo ? 'La base llegó a su límite gratis de hoy: vuelve sola alrededor de las 5 de la mañana.' : `No se pudo subir a Drive: ${e?.message || 'error desconocido'}` });
    }
  });
  // Archivo más grande que el límite: express.raw corta con 413
  app.use('/api/biblioteca/subir', (err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'El archivo pesa más de 30 MB. Subilo a Drive a mano y pegá el link.' });
    next(err);
  });
}
