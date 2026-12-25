import { BOARD, GROUPS, type MapId, placeAt, type Tile } from '@fp/game-engine';
import { TILE_ART } from '@fp/renderer-2d/art.ts';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { CORNER, HALF, SIDE, type Side, tilePose } from './layout.ts';
import { SITES } from './sites.ts';

const INK = '#17323b';
const SEAM = '#cdb88c';
const DISPLAY = 'Fredoka, sans-serif';
const TEXT = 'Nunito, sans-serif';

const DECK_ART = { suerte: 'cartas/suerte.svg', cuadrilla: 'cartas/cuadrilla.svg' } as const;
/** Ilustración de una casilla; las calles solo llevan su nombre. */
function artOf(map: MapId, tile: Tile): string | null {
  if (tile.kind === 'card') return DECK_ART[tile.deck];
  if (tile.kind === 'parking') return 'city/taxi';
  if (tile.kind === 'gotojail') return 'city/calabozo';
  if (tile.kind === 'station' || tile.kind === 'utility' || tile.kind === 'tax')
    return `city/${TILE_ART[map][tile.id] ?? 'mercado_ribera'}`;
  return null;
}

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

/** El Calabozo se dibuja sin girar: su celda tiene que quedar en el cuadrante interior. */
const angleOf = (id: number) => (id === 10 ? 0 : (Math.floor(id / 10) * Math.PI) / 2);

/** Pinta las casillas en cuatro tiras. El pie de cada una mira hacia fuera, como en un tablero de mesa. */
export async function paintBoard(map: MapId, pxPerUnit: number, anisotropy: number): Promise<Strip[]> {
  await Promise.all([
    document.fonts.load(`600 40px ${DISPLAY}`),
    document.fonts.load(`700 40px ${DISPLAY}`),
    document.fonts.load(`800 40px ${TEXT}`),
  ]);
  const art = new Map<number, HTMLImageElement>();
  await Promise.all(
    BOARD.map(async (tile) => {
      const path = artOf(map, tile);
      const img = path && (await loadImage(path));
      if (img) art.set(tile.id, img);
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
      const { x, z, corner } = tilePose(id);
      const w = corner ? CORNER : 1;
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(angleOf(id));
      ctx.translate(-w / 2, -CORNER / 2);
      paintTile(ctx, map, BOARD[id]!, w, CORNER, art.get(id));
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

/** Casilla en vertical, con la franja arriba; quien llama la gira hacia su lado. */
function paintTile(ctx: C2D, map: MapId, tile: Tile, w: number, h: number, art?: HTMLImageElement) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  const [light, dark] = SITES[map].paper;
  bg.addColorStop(0, light);
  bg.addColorStop(1, dark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  if (tilePose(tile.id).corner) paintCorner(ctx, tile, w, h, art);
  else {
    let top = 0;
    if (tile.kind === 'street') {
      top = 0.34;
      ctx.fillStyle = GROUPS[tile.group].color;
      ctx.fillRect(0, 0, w, top);
      const shine = ctx.createLinearGradient(0, 0, 0, top);
      shine.addColorStop(0, 'rgba(255,255,255,0.22)');
      shine.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = shine;
      ctx.fillRect(0, 0, w, top);
      ctx.fillStyle = 'rgba(23,50,59,0.35)';
      ctx.fillRect(0, top, w, 0.012);
    }
    const { name } = placeAt(map, tile.id);
    const cx = w / 2;
    const max = w * 0.9;
    const price = tile.kind === 'tax' ? `Paga ${tile.amount} €` : 'price' in tile ? `${tile.price} €` : '';
    ctx.fillStyle = INK;
    if (tile.kind === 'card') {
      fit(ctx, name, cx, 0.3, max, 0.2, 2);
      const ch = 0.8;
      const cw = (ch * 62) / 84;
      for (const angle of [-0.2, 0.08]) {
        ctx.save();
        ctx.translate(cx, 0.92);
        ctx.rotate(angle);
        if (art) ctx.drawImage(art, -cw / 2, -ch / 2, cw, ch);
        ctx.restore();
      }
    } else if (art) {
      const size = 0.86;
      fit(ctx, name, cx, 0.28, max, 0.17, 2);
      ctx.drawImage(art, cx - size / 2, 0.47, size, size);
      ctx.fillStyle = tile.kind === 'tax' ? '#b91c36' : '#2a6272';
      ctx.font = `800 0.155px ${TEXT}`;
      ctx.fillText(price, cx, h - 0.14);
    } else {
      fit(ctx, name, cx, top + (h - top) * 0.4, max, 0.215, 3);
      ctx.fillStyle = '#2a6272';
      ctx.font = `800 0.18px ${TEXT}`;
      ctx.fillText(price, cx, h - 0.17);
    }
  }
  ctx.strokeStyle = SEAM;
  ctx.lineWidth = 0.022;
  ctx.strokeRect(0.011, 0.011, w - 0.022, h - 0.022);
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
      ctx.save();
      ctx.beginPath();
      ctx.rect(0.42, 0, w - 0.42, h - 0.42);
      ctx.clip();
      ctx.strokeStyle = 'rgba(109,59,20,0.28)';
      ctx.lineWidth = 0.012;
      for (let row = 0; row < 7; row++)
        for (let col = 0; col < 4; col++) {
          const bw = (w - 0.42) / 3.5;
          ctx.strokeRect(0.42 + (col - (row % 2) / 2) * bw, row * 0.18 - 0.02, bw, 0.18);
        }
      ctx.restore();
      ctx.fillStyle = 'rgba(30,45,52,0.8)';
      for (let k = 0; k < 7; k++) ctx.fillRect(0.5 + k * 0.165, h - 0.56, 0.035, 0.14);
      ctx.fillRect(0.42, h - 0.45, w - 0.42, 0.03);
      ctx.fillStyle = '#6d3b14';
      // El rótulo se lee desde la izquierda y el de las visitas, desde abajo.
      ctx.save();
      ctx.translate(0.55, (h - 0.42) / 2);
      ctx.rotate(Math.PI / 2);
      fit(ctx, 'EL CALABOZO', 0, 0, 1.06, 0.18, 1, 700);
      ctx.restore();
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
