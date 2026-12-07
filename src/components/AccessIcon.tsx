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

const ICONS: Record<AccessIconKey, React.ElementType> = {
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
