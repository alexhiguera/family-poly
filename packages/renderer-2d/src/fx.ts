import type { GameEvent, PublicState, Purse } from '@fp/game-engine';
import { colorHex, number } from '@fp/shared';
import { center, type Point, tileRect } from './geometry.ts';
import { bandRect } from './Tiles.tsx';

/** El edificio con cúpula del Ensanche hace de Banca. */
const BANK: Point = { x: 660, y: 952 };
const POT: Point = { x: 80, y: 136 };
const CONFETTI = ['#f2545b', '#2d9cdb', '#6fbf3f', '#f5b81c', '#9b5de5', '#17b8a6', '#fff7e4'];
const u = (n: number) => `calc(var(--u) * ${n.toFixed(1)})`;
const at = (p: Point, extra = '') => `translate(${u(p.x)}, ${u(p.y)}) translate(-50%, -50%) ${extra}`;

/** Efectos efímeros: cada uno es un elemento que se anima en el compositor y se borra al terminar. */
export class Effects {
  constructor(
    private readonly layer: HTMLElement,
    private readonly where: (player: string) => Point | null,
    private readonly reduced: () => boolean,
  ) {}

  private spawn(
    className: string,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
    content?: string | Node,
  ) {
    const el = document.createElement('div');
    el.className = `b2-fx ${className}`;
    if (content !== undefined) el.append(content);
    this.layer.append(el);
    const animation = el.animate(frames, { fill: 'both', ...options });
    animation.onfinish = () => el.remove();
    animation.oncancel = () => el.remove();
    return el;
  }

  private spot(id: Purse): Point {
    if (id === 'banco') return BANK;
    if (id === 'bote') return POT;
    return this.where(id) ?? BANK;
  }

  play(e: GameEvent, ms: number, game: PublicState) {
    const color = (id: string) => colorHex(game.players.find((p) => p.id === id)?.color ?? '');
    switch (e.type) {
      case 'money': {
        if (e.reason === 'inicio' || e.reason === 'bancarrota') return;
        const from = e.reason === 'salida' ? center(tileRect(0)) : this.spot(e.from);
        const to = this.spot(e.to);
        this.coins(from, to, e.amount, Math.max(420, ms * 1.25));
        if (e.reason === 'alquiler' && e.tile !== null) this.flash(e.tile, color(e.to));
        if (this.where(e.from)) this.label(this.spot(e.from), `−${number(e.amount)} €`, 'loss', ms);
        if (this.where(e.to)) this.label(to, `+${number(e.amount)} €`, 'gain', ms);
        return;
      }
      case 'bought':
        this.stamp(e.tile, color(e.player), '¡Comprada!', ms);
        return;
      case 'auctionEnded':
        if (e.winner) this.stamp(e.tile, color(e.winner), '¡Adjudicada!', ms);
        return;
      case 'dealt':
        for (const tile of e.tiles) this.flash(tile, color(e.player));
        return;
      case 'tradeClosed':
        if (e.how === 'aceptado') this.banner('¡Trato hecho!', ms);
        return;
      case 'built':
        this.dust(center(bandRect(e.tile)));
        if (e.level === 5) this.confetti(center(bandRect(e.tile)), 26, 260);
        return;
      case 'mortgaged':
      case 'unmortgaged':
        this.flash(e.tile, '#fff7e4');
        return;
      case 'potCollected':
        this.confetti(POT, 60, 520);
        this.confetti({ x: 610, y: 560 }, 60, 640);
        this.banner(`¡Bote de ${number(e.amount)} €!`, ms);
        return;
      case 'jailed':
        this.siren(ms);
        return;
      case 'freed':
        this.banner('¡Libre!', ms);
        return;
      case 'timeUp':
        this.banner('¡Último turno!', ms);
        return;
      case 'bankrupt':
        this.banner(e.resigned ? 'Abandona la partida' : '¡Bancarrota!', ms);
        return;
      case 'gameOver':
        for (let i = 0; i < 6; i++)
          setTimeout(
            () => this.confetti({ x: 260 + ((i * 337) % 700), y: 380 + ((i * 211) % 300) }, 46, 620),
            i * 420,
          );
        return;
      default:
        return;
    }
  }

  private coins(from: Point, to: Point, amount: number, ms: number) {
    const count = this.reduced() ? 1 : Math.min(9, 2 + Math.floor(Math.sqrt(amount) / 3));
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const bend = Math.min(170, 50 + Math.hypot(dx, dy) * 0.24);
    for (let i = 0; i < count; i++) {
      const side = (i % 2 === 0 ? 1 : -1) * (10 + i * 5);
      const steps = 9;
      const frames = Array.from({ length: steps }, (_, k): Keyframe => {
        const t = k / (steps - 1);
        const arc = Math.sin(Math.PI * t);
        const p = { x: from.x + dx * t + side * arc, y: from.y + dy * t - bend * arc };
        return {
          transform: at(
            p,
            `scale(${(0.7 + arc * 0.6).toFixed(2)}) rotateY(${Math.round(t * 720 + i * 50)}deg)`,
          ),
          opacity: k === 0 || k === steps - 1 ? 0 : 1,
        };
      });
      this.spawn(
        'b2-coin',
        frames,
        {
          duration: ms * 0.72,
          delay: (i / count) * ms * 0.28,
          easing: 'cubic-bezier(.4,.1,.5,1)',
        },
        '€',
      );
    }
  }

  private label(p: Point, text: string, tone: 'gain' | 'loss', ms: number) {
    const x = Math.max(80, Math.min(1140, p.x));
    // En la fila de arriba no cabe encima de la ficha: va debajo.
    const y = p.y < 150 ? p.y + 62 : p.y - 50;
    this.spawn(
      `b2-label ${tone}`,
      [
        { transform: at({ x, y: y + 26 }, 'scale(.5)'), opacity: 0 },
        { transform: at({ x, y }, 'scale(1.12)'), opacity: 1, offset: 0.16 },
        { transform: at({ x, y: y - 6 }, 'scale(1)'), opacity: 1, offset: 0.72 },
        { transform: at({ x, y: y - 34 }, 'scale(.96)'), opacity: 0 },
      ],
      { duration: Math.max(1000, ms * 1.9), easing: 'ease-out' },
      text,
    );
  }

  private flash(tile: number, color: string) {
    const r = tileRect(tile);
    const el = this.spawn(
      'b2-flash',
      [
        { transform: at(center(r), 'scale(.94)'), opacity: 0 },
        { transform: at(center(r), 'scale(1.05)'), opacity: 0.85, offset: 0.25 },
        { transform: at(center(r), 'scale(1.18)'), opacity: 0 },
      ],
      { duration: 760, easing: 'ease-out' },
    );
    el.style.cssText = `width:${u(r.w)};height:${u(r.h)};--c:${color}`;
  }

  private stamp(tile: number, color: string, text: string, ms: number) {
    this.flash(tile, color);
    const c = center(tileRect(tile));
    const p = { x: Math.max(112, Math.min(1108, c.x)), y: c.y };
    const el = this.spawn(
      'b2-stamp',
      [
        { transform: at(p, 'rotate(-32deg) scale(3.2)'), opacity: 0, easing: 'cubic-bezier(.5,0,.9,.5)' },
        { transform: at(p, 'rotate(-11deg) scale(.9)'), opacity: 1, offset: 0.17, easing: 'ease-out' },
        { transform: at(p, 'rotate(-11deg) scale(1.05)'), opacity: 1, offset: 0.25 },
        { transform: at(p, 'rotate(-11deg) scale(1)'), opacity: 1, offset: 0.82 },
        { transform: at(p, 'rotate(-11deg) scale(1.06)'), opacity: 0 },
      ],
      { duration: Math.max(700, ms) },
      text,
    );
    el.style.setProperty('--c', color);
    if (!this.reduced()) this.confetti(c, 14, 190);
  }

  private banner(text: string, ms: number) {
    const p = { x: 610, y: 560 };
    this.spawn(
      'b2-banner',
      [
        { transform: at(p, 'scale(.4)'), opacity: 0 },
        { transform: at(p, 'scale(1.08)'), opacity: 1, offset: 0.14 },
        { transform: at(p, 'scale(1)'), opacity: 1, offset: 0.22 },
        { transform: at(p, 'scale(1)'), opacity: 1, offset: 0.84 },
        { transform: at(p, 'scale(.9)'), opacity: 0 },
      ],
      { duration: Math.max(900, ms), easing: 'ease-out' },
      text,
    );
  }

  private dust(p: Point) {
    if (this.reduced()) return;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const q = { x: p.x + Math.cos(a) * 46, y: p.y + 8 + Math.sin(a) * 26 };
      this.spawn(
        'b2-dust',
        [
          { transform: at({ x: p.x, y: p.y + 8 }, 'scale(.3)'), opacity: 0 },
          {
            transform: at({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, 'scale(1)'),
            opacity: 0.9,
            offset: 0.3,
          },
          { transform: at(q, 'scale(.5)'), opacity: 0 },
        ],
        { duration: 640, delay: 330, easing: 'ease-out' },
      );
    }
  }

  private confetti(p: Point, count: number, reach: number) {
    if (this.reduced()) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = reach * (0.35 + Math.random() * 0.65);
      const top = { x: p.x + Math.cos(a) * d * 0.8, y: p.y + Math.sin(a) * d * 0.6 - reach * 0.35 };
      const end = { x: top.x + (Math.random() - 0.5) * 70, y: top.y + reach * 0.75 };
      const spin = Math.random() * 900 - 450;
      const el = this.spawn(
        'b2-confetti',
        [
          { transform: at(p, 'scale(.4)'), opacity: 1, easing: 'cubic-bezier(.1,.7,.4,1)' },
          {
            transform: at(top, `rotate(${spin / 2}deg) rotateX(${spin}deg)`),
            opacity: 1,
            offset: 0.42,
            easing: 'ease-in',
          },
          { transform: at(end, `rotate(${spin}deg) rotateX(${spin * 2}deg)`), opacity: 0 },
        ],
        { duration: 1300 + Math.random() * 900 },
      );
      el.style.background = CONFETTI[i % CONFETTI.length]!;
    }
  }

  private siren(ms: number) {
    // Como mucho dos cambios de color por segundo: nada de destellos rápidos.
    const beats = Array.from({ length: Math.max(2, Math.round(ms / 500)) }, (_, i) => i);
    this.spawn(
      'b2-police',
      [
        { opacity: 0, backgroundColor: '#2a55c4' },
        ...beats.map((i) => ({
          opacity: 0.26,
          backgroundColor: i % 2 === 0 ? '#2a55c4' : '#d8293f',
        })),
        { opacity: 0, backgroundColor: '#d8293f' },
      ],
      { duration: this.reduced() ? 1 : ms },
    );
  }
}
