import { describe, expect, it } from 'vitest';
import { STATUS_OPTIONS, statusLabel, statusStage } from '../src/content/model';

describe('estados de Contenido con nombres simples', () => {
  it('cada estado técnico tiene un nombre simple y el guardado no cambia', () => {
    STATUS_OPTIONS.forEach((s) => expect(statusLabel(s)).not.toBe(s));
    expect(statusLabel('carrusel renderizado (para revisar)')).toBe('Para revisar');
    expect(statusLabel('publicado')).toBe('Publicada');
    expect(statusStage('publicado')).toBe('publicado');
  });
  it('un estado desconocido se muestra tal cual, con mayúscula', () => {
    expect(statusLabel('en pausa')).toBe('En pausa');
    expect(statusLabel(undefined)).toBe('Idea');
  });
});
