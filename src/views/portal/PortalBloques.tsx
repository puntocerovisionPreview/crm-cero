import React from 'react';
import { ArrowUpRight, FileText } from 'lucide-react';
import { AccessIcon } from '../../components/AccessIcon';
import { accessHost } from '../../portal/model';
import { agruparBloques, type PafPortalBloque } from '../../portal/bloques';
import { EmbedFrame } from './PortalUltimo';

/** Portal libre: lo que Juan agregó, en su orden, agrupado bajo cada título */
export function PortalBloques({ bloques }: { bloques: PafPortalBloque[] }) {
  return (
    <div className="space-y-5">
      {agruparBloques(bloques).map((g, gi) => (
        <section key={`${g.grupo}-${gi}`} aria-label={g.grupo || 'Para vos'} className="space-y-2.5">
          <h2 className="text-lg font-normal tracking-tight text-[var(--text-primary)]">{g.grupo || 'Para vos'}</h2>
          <div className="space-y-2.5">
            {g.items.map((b) => <Bloque key={b.id} b={b} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

function Bloque({ b }: { b: PafPortalBloque }) {
  if (b.tipo === 'texto') {
    return (
      <div className="rounded-[22px] border border-[var(--border-subtle)] bg-white p-5">
        <p className="text-[15px] font-medium text-[var(--text-primary)]">{b.titulo}</p>
        {b.texto && <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">{b.texto}</p>}
      </div>
    );
  }
  if (b.tipo === 'video' && b.embed) {
    return (
      <div className="rounded-[22px] border border-[var(--border-subtle)] bg-white p-4 sm:p-5">
        <p className="text-[15px] font-medium text-[var(--text-primary)]">{b.titulo}</p>
        {b.texto && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">{b.texto}</p>}
        <EmbedFrame src={b.embed} title={b.titulo} />
      </div>
    );
  }
  // Link o archivo: una fila que abre en otra pestaña (el archivo de Drive también se puede leer adentro)
  return (
    <div className="rounded-[22px] border border-[var(--border-subtle)] bg-white px-4">
      <a href={b.url} target="_blank" rel="noopener noreferrer" className="group flex min-h-14 items-center gap-3 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface-muted)] text-[var(--marca)]">
          {b.tipo === 'archivo' ? <FileText className="h-[18px] w-[18px]" /> : <AccessIcon nombre={b.titulo} url={b.url || ''} className="h-[18px] w-[18px]" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-[var(--text-primary)] break-words">{b.titulo}</span>
          <span className="block text-xs text-[var(--text-tertiary)] whitespace-pre-line">{b.texto || (b.url ? accessHost(b.url) : '')}</span>
        </span>
        <ArrowUpRight className="h-4 w-4 text-[var(--text-tertiary)] transition group-hover:text-[var(--text-primary)]" />
      </a>
    </div>
  );
}
