import type { MapId } from '@fp/game-engine';

/** Miniatura que ilustra cada casilla (assets/thumbs/city). */
export const TILE_ART: Readonly<Record<MapId, Readonly<Record<number, string>>>> = {
  bilbao: {
    1: 'gabarra',
    3: 'bloque_2',
    4: 'ayuntamiento',
    5: 'estacion_abando',
    6: 'bloque_1',
    8: 'bloque_3',
    9: 'basilica',
    11: 'ensanche_3',
    12: 'central_electrica',
    13: 'boca_metro',
    14: 'universidad',
    15: 'tranvia_urbano',
    16: 'casco_2',
    18: 'casco_1',
    19: 'mercado_ribera',
    21: 'grua_roja',
    23: 'barco_ria',
    24: 'estadio',
    25: 'funicular_vagon',
    26: 'pasarela_blanca',
    27: 'chimenea_parque',
    28: 'deposito_agua',
    29: 'caserio',
    31: 'alhondiga',
    32: 'fuente',
    34: 'ensanche_1',
    35: 'estacion_concordia',
    37: 'museo_titanio',
    39: 'ensanche_2',
  },
  nuevayork: {
    1: 'ny_coney',
    3: 'ny_rasca_1',
    4: 'ayuntamiento',
    5: 'ny_grand_central',
    6: 'ny_ladrillo_1',
    8: 'ny_globo',
    9: 'puente_rojo',
    11: 'ny_chinatown',
    12: 'central_electrica',
    13: 'ny_ladrillo_2',
    14: 'ny_soho',
    15: 'ny_ferry',
    16: 'ny_arco',
    18: 'ny_teatro',
    19: 'ny_times',
    21: 'ny_puente',
    23: 'ny_flatiron',
    24: 'ny_rockefeller',
    25: 'ny_teleferico',
    26: 'ny_museo',
    27: 'fuente',
    28: 'ny_deposito',
    29: 'ny_chrysler',
    31: 'ny_rasca_2',
    32: 'ny_onu',
    34: 'ny_bolsa',
    35: 'ny_oculus',
    37: 'ny_libertad',
    38: 'ny_perritos',
    39: 'ny_empire',
  },
  londres: {
    1: 'ldn_casas_1',
    3: 'ldn_cabina',
    4: 'ldn_guardia',
    5: 'ldn_kings',
    6: 'ldn_camden',
    8: 'ldn_observatorio',
    9: 'ldn_notting',
    11: 'ldn_casas_2',
    12: 'ldn_battersea',
    13: 'quiosco',
    14: 'ldn_albert_hall',
    15: 'ldn_bus',
    16: 'ldn_mercado',
    18: 'ldn_pub',
    19: 'ldn_globe',
    21: 'ldn_columna',
    23: 'ldn_san_pablo',
    24: 'ldn_pepino',
    25: 'ldn_pancras',
    26: 'ldn_piccadilly',
    27: 'ldn_noria',
    28: 'ldn_barrera',
    29: 'ldn_shard',
    31: 'ldn_torre',
    32: 'ldn_tower_bridge',
    34: 'ldn_parlamento',
    35: 'ldn_metro',
    37: 'ldn_taxi',
    38: 'ldn_te',
    39: 'ldn_buckingham',
  },
};
export const cityThumb = (name: string): string => `/thumbs/city/${name}.webp`;

/** Nombre partido en líneas equilibradas y tamaño de letra que cabe en `width`. */
export function fitName(name: string, width: number, maxLines: number, maxSize: number) {
  const words = name.split(' ');
  let best = { lines: [name], size: 0 };
  // Anchura media de Fredoka 600 respecto al cuerpo.
  const measure = (s: string) =>
    [...s].reduce(
      (w, c) =>
        w + (/[ilj.' ]/i.test(c) ? 0.32 : /[mwMW]/.test(c) ? 0.86 : /[A-ZÁÉÍÓÚÑ]/.test(c) ? 0.66 : 0.555),
      0,
    );
  const cuts = 2 ** (words.length - 1);
  for (let mask = 0; mask < cuts; mask++) {
    const lines: string[] = [words[0]!];
    for (let i = 1; i < words.length; i++) {
      if (mask & (1 << (i - 1))) lines.push(words[i]!);
      else lines[lines.length - 1] += ` ${words[i]}`;
    }
    if (lines.length > maxLines) continue;
    const size = Math.min(
      maxSize - (lines.length - 1) * 0.8,
      width / (Math.max(...lines.map(measure)) * 0.93),
    );
    if (size > best.size + 0.4) best = { lines, size };
  }
  return best;
}
