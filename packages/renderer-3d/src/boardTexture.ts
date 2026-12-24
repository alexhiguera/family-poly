import { BOARD, GROUPS, type Tile } from '@fp/game-engine';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { CORNER, HALF, SIDE, type Side, tilePose } from './layout.ts';

const INK = '#17323b';
const PAPER = '#fff6e0';
const SEAM = '#cdb88c';
const DISPLAY = 'Fredoka, sans-serif';
const TEXT = 'Nunito, sans-serif';

const ART: Partial<Record<number, string>> = {
  2: 'cartas/cuadrilla.svg',
  17: 'cartas/cuadrilla.svg',
  33: 'cartas/cuadrilla.svg',
  7: 'cartas/suerte.svg',
  22: 'cartas/suerte.svg',
  36: 'cartas/suerte.svg',
  5: 'city/estacion_abando',
  15: 'city/tranvia_urbano',
  25: 'city/funicular_vagon',
  35: 'city/estacion_concordia',
  12: 'city/central_electrica',
  28: 'city/deposito_agua',
  4: 'city/ayuntamiento',
  38: 'city/mercado_ribera',
  20: 'city/taxi',
  30: 'city/calabozo',
  0: 'city/puente_colgante',
};

const loadImage = (path: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `/thumbs/${path}${path.includes('.') ? '' : '.webp'}`;
  });

export interface Strip {
  side: Side;
  texture: CanvasTexture;
  x: number;
  z: number;
  w: number;
  d: number;
}

const STRIPS: { side: Side; x: number; z: number; w: number; d: number; tiles: number[] }[] = [
  { side: 'abajo', x: 0, z: HALF - CORNER / 2, w: SIDE, d: CORNER, tiles: range(0, 10) },
  { side: 'arriba', x: 0, z: -(HALF - CORNER / 2), w: SIDE, d: CORNER, tiles: range(20, 30) },
  { side: 'izquierda', x: -(HALF - CORNER / 2), z: 0, w: CORNER, d: 9, tiles: range(11, 19) },
  { side: 'derecha', x: HALF - CORNER / 2, z: 0, w: CORNER, d: 9, tiles: range(31, 39) },
];
function range(a: number, b: number) {
  return Array.from({ length: b - a + 1 }, (_, i) => a + i);
}

/** Pinta las casillas en cuatro tiras. Todo el texto queda derecho visto desde la cámara principal. */
export async function paintBoard(pxPerUnit: number, anisotropy: number): Promise<Strip[]> {
  await Promise.all([
    document.fonts.load(`600 40px ${DISPLAY}`),
    document.fonts.load(`700 40px ${DISPLAY}`),
    document.fonts.load(`800 40px ${TEXT}`),
  ]);
  const art = new Map<number, HTMLImageElement>();
  await Promise.all(
    Object.entries(ART).map(async ([id, path]) => {
      const img = await loadImage(path!);
      if (img) art.set(Number(id), img);
    }),
  );
  return STRIPS.map((strip) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(strip.w * pxPerUnit);
    canvas.height = Math.round(strip.d * pxPerUnit);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(pxPerUnit, pxPerUnit);
    ctx.translate(strip.w / 2 - strip.x, strip.d / 2 - strip.z);
    for (const id of strip.tiles) {
      const { x, z, w, d } = tilePose(id);
      ctx.save();
      ctx.translate(x - w / 2, z - d / 2);
      paintTile(ctx, BOARD[id]!, w, d, art.get(id));
      ctx.restore();
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return { side: strip.side, texture, x: strip.x, z: strip.z, w: strip.w, d: strip.d };
  });
}

type C2D = CanvasRenderingContext2D;

function lines(ctx: C2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  return [...out, line];
}

/** Escribe centrado reduciendo el cuerpo hasta que quepa. */
function fit(
  ctx: C2D,
  text: string,
  cx: number,
  cy: number,
  max: number,
  size: number,
  rows: number,
  weight = 600,
) {
  let s = size;
  let set: string[] = [];
  for (; s > 0.07; s -= 0.006) {
    ctx.font = `${weight} ${s}px ${DISPLAY}`;
    set = lines(ctx, text, max);
    if (set.length <= rows && set.every((l) => ctx.measureText(l).width <= max)) break;
  }
  const lead = s * 1.02;
  set.forEach((l, i) => {
    ctx.fillText(l, cx, cy + (i - (set.length - 1) / 2) * lead);
  });
}

function paintTile(ctx: C2D, tile: Tile, w: number, h: number, art?: HTMLImageElement) {
  const { side, corner } = tilePose(tile.id);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#fffaf0');
  bg.addColorStop(1, PAPER);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  if (corner) paintCorner(ctx, tile, w, h, art);
  else {
    let box = { x: 0, y: 0, w, h };
    if (tile.kind === 'street') {
      const band = 0.34;
      ctx.fillStyle = GROUPS[tile.group].color;
      const rect: Record<Side, [number, number, number, number]> = {
        abajo: [0, 0, w, band],
        arriba: [0, h - band, w, band],
        izquierda: [w - band, 0, band, h],
        derecha: [0, 0, band, h],
      };
      ctx.fillRect(...rect[side]);
      const [bx, by, bw, bh] = rect[side];
      const shine = ctx.createLinearGradient(bx, by, bw > bh ? bx : bx + bw, bw > bh ? by + bh : by);
      shine.addColorStop(0, 'rgba(255,255,255,0.22)');
      shine.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = shine;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(23,50,59,0.35)';
      if (side === 'abajo') ctx.fillRect(0, band, w, 0.012);
      if (side === 'arriba') ctx.fillRect(0, h - band - 0.012, w, 0.012);
      if (side === 'izquierda') ctx.fillRect(w - band - 0.012, 0, 0.012, h);
      if (side === 'derecha') ctx.fillRect(band, 0, 0.012, h);
      box = {
        abajo: { x: 0, y: band, w, h: h - band },
        arriba: { x: 0, y: 0, w, h: h - band },
        izquierda: { x: 0, y: 0, w: w - band, h },
        derecha: { x: band, y: 0, w: w - band, h },
      }[side];
    }
    const cx = box.x + box.w / 2;
    const max = box.w * 0.9;
    const price = tile.kind === 'tax' ? `Paga ${tile.amount} €` : 'price' in tile ? `${tile.price} €` : '';
    const wide = box.w > box.h;
    if (tile.kind === 'card') {
      const ch = wide ? 0.54 : 0.8;
      const cw = (ch * 62) / 84;
      const cy = box.y + (wide ? 0.61 : 0.92);
      for (const angle of [-0.2, 0.08]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        if (art) ctx.drawImage(art, -cw / 2, -ch / 2, cw, ch);
        ctx.restore();
      }
      ctx.fillStyle = INK;
      fit(ctx, tile.name, cx, box.y + (wide ? 0.17 : 0.3), max, 0.2, wide ? 1 : 2);
    } else if (art) {
      const size = wide ? 0.72 : 0.86;
      ctx.fillStyle = INK;
      fit(
        ctx,
        tile.name,
        wide ? box.x + 0.5 : cx,
        box.y + (wide ? 0.38 : 0.28),
        wide ? 0.88 : max,
        0.17,
        wide ? 3 : 2,
      );
      ctx.drawImage(
        art,
        wide ? box.x + box.w - size - 0.03 : cx - size / 2,
        box.y + (wide ? 0.12 : 0.47),
        size,
        size,
      );
      ctx.fillStyle = tile.kind === 'tax' ? '#b91c36' : '#2a6272';
      ctx.font = `800 0.155px ${TEXT}`;
      ctx.fillText(price, wide ? box.x + 0.5 : cx, box.y + box.h - 0.14);
    } else {
      ctx.fillStyle = INK;
      fit(ctx, tile.name, cx, box.y + box.h * (wide ? 0.38 : 0.4), max, wide ? 0.25 : 0.215, wide ? 2 : 3);
      ctx.fillStyle = '#2a6272';
      ctx.font = `800 0.18px ${TEXT}`;
      ctx.fillText(price, cx, box.y + box.h - 0.17);
    }
  }
  ctx.strokeStyle = SEAM;
  ctx.lineWidth = 0.022;
  ctx.strokeRect(0.011, 0.011, w - 0.022, h - 0.022);
}

function _roundRect(ctx: C2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function paintCorner(ctx: C2D, tile: Tile, w: number, h: number, art?: HTMLImageElement) {
  const cx = w / 2;
  const wash = (a: string, b: string) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };
  switch (tile.kind) {
    case 'go':
      wash('#ffd76a', '#f39a2b');
      ctx.fillStyle = '#7a2a10';
      ctx.font = `700 0.36px ${DISPLAY}`;
      ctx.fillText('SALIDA', cx, 0.34);
      ctx.font = `800 0.15px ${TEXT}`;
      ctx.fillText('Cobra 200 € al pasar', cx, 0.62);
      // Flecha de avance hacia la izquierda.
      ctx.fillStyle = '#d8293f';
      ctx.beginPath();
      ctx.moveTo(0.16, 1.14);
      ctx.lineTo(0.52, 0.84);
      ctx.lineTo(0.52, 1.02);
      ctx.lineTo(1.42, 1.02);
      ctx.lineTo(1.42, 1.26);
      ctx.lineTo(0.52, 1.26);
      ctx.lineTo(0.52, 1.44);
      ctx.closePath();
      ctx.fill();
      return;
    case 'jail':
      wash('#cfe3e6', '#a9cbd1');
      // Celda en el cuadrante interior y pasillo de visitas en L.
      ctx.fillStyle = '#f0a04b';
      ctx.fillRect(0.42, 0, w - 0.42, h - 0.42);
      ctx.fillStyle = '#6d3b14';
      // Losas y rejas de la celda.
      ctx.strokeStyle = 'rgba(109,59,20,0.28)';
      ctx.lineWidth = 0.012;
      for (let row = 0; row < 5; row++)
        for (let col = 0; col < 4; col++) {
          const bw = (w - 0.42) / 3.5;
          ctx.strokeRect(0.42 + (col - (row % 2) / 2) * bw, 0.3 + row * 0.18, bw, 0.18);
        }
      ctx.fillStyle = 'rgba(30,45,52,0.8)';
      for (let k = 0; k < 7; k++) ctx.fillRect(0.5 + k * 0.165, h - 0.56, 0.035, 0.14);
      ctx.fillRect(0.42, h - 0.45, w - 0.42, 0.03);
      ctx.fillStyle = '#6d3b14';
      fit(ctx, 'EL CALABOZO', 0.42 + (w - 0.42) / 2, 0.16, 1.02, 0.18, 1, 700);
      ctx.fillStyle = INK;
      ctx.font = `600 0.17px ${DISPLAY}`;
      ctx.fillText('Solo visitas', 0.95, h - 0.2);
      return;
    case 'parking':
      wash('#bfe6ce', '#8fd0a8');
      ctx.fillStyle = '#0f5a38';
      fit(ctx, 'APARCAMIENTO', cx, 0.24, 1.4, 0.22, 1, 700);
      if (art) ctx.drawImage(art, 0.36, 0.44, 0.9, 0.9);
      ctx.font = `800 0.13px ${TEXT}`;
      ctx.fillText('Un sitio libre. ¡Milagro!', cx, h - 0.14);
      return;
    case 'gotojail':
      wash('#ff9a86', '#d8293f');
      ctx.fillStyle = '#fff';
      fit(ctx, '¡AL CALABOZO!', cx, 0.24, 1.42, 0.22, 1, 700);
      if (art) ctx.drawImage(art, 0.3, 0.4, 1, 1);
      return;
    default:
      return;
  }
}
