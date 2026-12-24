import { DEFAULT_VOLUMES, type Volumes } from '@fp/audio';
import type { CameraMode, Quality, TimeOfDay } from '@fp/renderer-3d';
import { load, save } from '@fp/ui';
import { create } from 'zustand';

export interface Settings {
  view: '2d' | '3d';
  quality: Quality;
  /** Baja la calidad sola si el equipo no llega. */
  autoQuality: boolean;
  time: TimeOfDay;
  camera: CameraMode;
  /** Sin vaivenes ni planos cercanos. */
  calm: boolean;
  volumes: Volumes;
  muted: boolean;
}

const DEFAULTS: Settings = {
  view: '3d',
  quality: 'alto',
  autoQuality: true,
  time: 'dia',
  camera: 'auto',
  calm: false,
  volumes: DEFAULT_VOLUMES,
  muted: false,
};

export const useSettings = create<Settings>(() => ({
  ...DEFAULTS,
  ...load<Partial<Settings>>('ajustes', {}),
}));

export function change(patch: Partial<Settings>): void {
  useSettings.setState(patch);
  save('ajustes', useSettings.getState());
}

const ORDER: Quality[] = ['bajo', 'medio', 'alto', 'ultra'];

/** Baja un escalón de calidad; devuelve si había margen. */
export function lowerQuality(): boolean {
  const { quality, autoQuality } = useSettings.getState();
  const i = ORDER.indexOf(quality);
  if (!autoQuality || i === 0) return false;
  change({ quality: ORDER[i - 1]! });
  return true;
}
