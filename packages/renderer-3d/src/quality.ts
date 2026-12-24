export type Quality = 'bajo' | 'medio' | 'alto' | 'ultra';
export type TimeOfDay = 'dia' | 'atardecer' | 'noche';
export type CameraMode = 'auto' | 'fija' | 'isometrica' | 'cenital' | 'libre';

export interface QualitySettings {
  dpr: number;
  shadows: number;
  antialias: boolean;
  post: boolean;
  ao: boolean;
  tiltShift: boolean;
  /** Píxeles por unidad en la textura del tablero. */
  boardPx: number;
  surroundings: number;
  vehicles: number;
  particles: number;
}

export const QUALITY: Record<Quality, QualitySettings> = {
  bajo: {
    dpr: 1,
    shadows: 0,
    antialias: false,
    post: false,
    ao: false,
    tiltShift: false,
    boardPx: 200,
    surroundings: 0.35,
    vehicles: 4,
    particles: 60,
  },
  medio: {
    dpr: 1.25,
    shadows: 1024,
    antialias: true,
    post: false,
    ao: false,
    tiltShift: false,
    boardPx: 300,
    surroundings: 0.7,
    vehicles: 8,
    particles: 140,
  },
  alto: {
    dpr: 1.5,
    shadows: 2048,
    antialias: false,
    post: true,
    ao: true,
    tiltShift: false,
    boardPx: 420,
    surroundings: 1,
    vehicles: 12,
    particles: 260,
  },
  ultra: {
    dpr: 2,
    shadows: 4096,
    antialias: false,
    post: true,
    ao: true,
    tiltShift: true,
    boardPx: 560,
    surroundings: 1,
    vehicles: 16,
    particles: 420,
  },
};
