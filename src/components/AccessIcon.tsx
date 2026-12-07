import React from 'react';
import { BarChart3, CalendarDays, FileText, Folder, Globe, Image, Instagram, Link2, MessageCircle, Palette, PlayCircle, Sheet, Video } from 'lucide-react';
import { accessIcon, type AccessIconKey } from '../portal/model';

/** Logo oficial de Asana (los tres puntos, coral de la marca) */
export function AsanaLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="9.6" r="6" fill="#F06A6A" />
      <circle cx="8.4" cy="21.4" r="6" fill="#F06A6A" />
      <circle cx="23.6" cy="21.4" r="6" fill="#F06A6A" />
    </svg>
  );
}

/** Logo oficial de Google Drive */
export function DriveLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 87.3 78" className={className} aria-hidden>
      <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47" />
      <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" />
      <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
    </svg>
  );
}

const ICONS: Record<AccessIconKey, React.ElementType> = {
  gdrive: DriveLogo,
  asana: AsanaLogo,
  drive: Folder,
  doc: FileText,
  sheet: Sheet,
  calendar: CalendarDays,
  web: Globe,
  instagram: Instagram,
  video: PlayCircle,
  design: Palette,
  chart: BarChart3,
  image: Image,
  chat: MessageCircle,
  meet: Video,
  link: Link2,
};

/** Ícono del acceso según lo que es (carpeta, calendario, web, Instagram…) */
export function AccessIcon({ nombre, url, className = 'w-4 h-4' }: { nombre: string; url?: string; className?: string }) {
  const Icon = ICONS[accessIcon(nombre, url)];
  return <Icon className={className} aria-hidden />;
}
