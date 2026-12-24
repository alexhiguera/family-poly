import { memo } from 'react';
import { CITY, cityThumb, GREENERY } from './art.ts';
import { DECK_SPOTS, PLAZA, RIVER, ribbon, riverWidth, SIZE, sampleCurve, toPath } from './geometry.ts';

const bank = toPath(
  ribbon(RIVER, (t) => riverWidth(t) + 20),
  true,
);
const quay = toPath(
  ribbon(RIVER, (t) => riverWidth(t) + 9),
  true,
);
const bed = toPath(ribbon(RIVER, riverWidth), true);

const hill = (points: readonly (readonly [number, number])[], base: number) =>
  `${toPath(sampleCurve(points, 10))}L${points.at(-1)![0]} ${base}L${points[0]![0]} ${base}Z`;

/** Carril del tranvía, paralelo a la ría por la margen izquierda. */
export const TRAM_LINE = sampleCurve(
  [
    [1090, 500],
    [900, 590],
    [790, 640],
    [700, 690],
    [620, 780],
    [520, 846],
    [330, 912],
    [130, 1010],
  ],
  14,
);

const STREETS = [
  [
    [170, 940],
    [420, 1012],
    [700, 1050],
  ],
  [
    [600, 905],
    [470, 1048],
  ],
  [
    [860, 905],
    [720, 1050],
  ],
  [
    [700, 690],
    [690, 730],
  ],
  [
    [880, 860],
    [1060, 900],
  ],
  [
    [1056, 560],
    [930, 690],
    [900, 900],
    [980, 1050],
  ],
  [
    [170, 520],
    [330, 560],
    [560, 590],
  ],
  [
    [455, 380],
    [450, 500],
    [430, 640],
  ],
  [
    [590, 520],
    [770, 470],
    [1056, 390],
  ],
  [
    [300, 380],
    [455, 400],
    [640, 380],
    [860, 430],
  ],
  [
    [170, 730],
    [420, 640],
  ],
] as const;

/** Paisaje bajo la ciudad: cielo, montes, suelo, calles y cauce. No cambia nunca. */
export const Ground = memo(function Ground() {
  return (
    <svg className="b2-layer" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
      <defs>
        <linearGradient id="b2-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cc7e6" />
          <stop offset="1" stopColor="#ffeccb" />
        </linearGradient>
        <linearGradient id="b2-land" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#8cc474" />
          <stop offset="1" stopColor="#b9d98e" />
        </linearGradient>
        <linearGradient id="b2-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6ea6a8" />
          <stop offset="1" stopColor="#8fc0a6" />
        </linearGradient>
        <linearGradient id="b2-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f9a69" />
          <stop offset="1" stopColor="#74b56b" />
        </linearGradient>
        <linearGradient id="b2-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#63ad5c" />
          <stop offset="1" stopColor="#8cc474" />
        </linearGradient>
        <radialGradient id="b2-sun">
          <stop offset="0" stopColor="#fffbe0" />
          <stop offset="0.35" stopColor="#fff0b5" stopOpacity="0.8" />
          <stop offset="1" stopColor="#fff0b5" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="b2-plaza">
          <stop offset="0" stopColor="#efd3a0" />
          <stop offset="1" stopColor="#e2bd80" />
        </radialGradient>
        <linearGradient id="b2-water" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#58b7c9" />
          <stop offset="1" stopColor="#1f8aa6" />
        </linearGradient>
        <linearGradient id="b2-frame" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="0.5" stopColor="#e59d1f" />
          <stop offset="1" stopColor="#ffd566" />
        </linearGradient>
        <clipPath id="b2-inner">
          <rect x="166" y="166" width="888" height="888" rx="26" />
        </clipPath>
      </defs>
      <rect width={SIZE} height={SIZE} rx="26" fill="#0b303b" />
      <g clipPath="url(#b2-inner)">
        <rect x="160" y="160" width="900" height="230" fill="url(#b2-sky)" />
        <circle cx="905" cy="222" r="120" fill="url(#b2-sun)" />
        <path
          fill="url(#b2-far)"
          d={hill(
            [
              [150, 262],
              [250, 226],
              [350, 252],
              [470, 214],
              [600, 246],
              [730, 210],
              [860, 250],
              [970, 226],
              [1070, 256],
            ],
            420,
          )}
        />
        <path
          fill="url(#b2-mid)"
          d={hill(
            [
              [150, 300],
              [240, 268],
              [340, 288],
              [430, 262],
              [560, 298],
              [690, 272],
              [820, 300],
              [930, 270],
              [1070, 304],
            ],
            440,
          )}
        />
        <path
          fill="url(#b2-near)"
          d={hill(
            [
              [150, 352],
              [280, 318],
              [420, 336],
              [560, 308],
              [700, 330],
              [850, 336],
              [980, 312],
              [1070, 330],
            ],
            520,
          )}
        />
        <path
          fill="url(#b2-land)"
          d={hill(
            [
              [150, 430],
              [330, 380],
              [520, 400],
              [700, 366],
              [880, 392],
              [1070, 356],
            ],
            1070,
          )}
        />
        {/* Parques */}
        <g fill="#79b95f" opacity="0.65">
          <ellipse cx="740" cy="424" rx="92" ry="34" />
          <ellipse cx="270" cy="462" rx="96" ry="30" />
          <ellipse cx="1010" cy="1000" rx="92" ry="40" />
          <ellipse cx="560" cy="800" rx="120" ry="40" />
        </g>
        {/* Manzanas de la ciudad */}
        <g fill="#efe3c2" opacity="0.85">
          <path d="M890 640 1010 540 1070 560V880L930 850Q880 740 890 640Z" />
          <path d="M150 1010 300 880 640 940 900 900 960 1070H150Z" />
          <path d="M330 520 440 440 580 430 720 480 640 540 470 610Z" />
          <path d="M150 700 330 610 430 650 390 720 150 800Z" fill="#dccfae" />
        </g>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {STREETS.map((points, i) => {
            const d = toPath(sampleCurve(points, 10));
            return (
              <g key={i}>
                <path d={d} stroke="#c9b68c" strokeWidth="21" />
                <path d={d} stroke="#8d989b" strokeWidth="16" />
                <path d={d} stroke="#fff7e4" strokeWidth="1.8" strokeDasharray="8 9" />
              </g>
            );
          })}
        </g>
        {/* Cauce */}
        <path d={bank} fill="#cdb98c" />
        <path d={quay} fill="#f3e6c5" />
        <path d={bed} fill="url(#b2-water)" />
        {/* Vía del tranvía sobre hierba */}
        <g fill="none">
          <path d={toPath(TRAM_LINE)} stroke="#e9dcb8" strokeWidth="24" />
          <path d={toPath(TRAM_LINE)} stroke="#6fb557" strokeWidth="18" />
          <path
            d={toPath(
              ribbon(TRAM_LINE, () => 8),
              true,
            )}
            stroke="#6c7478"
            strokeWidth="1.8"
          />
        </g>
        {/* Plaza de los dados */}
        <g transform={`translate(${PLAZA.x} ${PLAZA.y})`}>
          <ellipse rx="142" ry="100" fill="#b8935a" />
          <ellipse cy="-4" rx="140" ry="97" fill="url(#b2-plaza)" />
          <g fill="none" stroke="#cda566" strokeWidth="3">
            <ellipse cy="-4" rx="122" ry="83" />
            <ellipse cy="-4" rx="84" ry="56" />
          </g>
          <g stroke="#cda566" strokeWidth="2.500">
            {Array.from({ length: 16 }, (_, i) => {
              const a = (i / 16) * Math.PI * 2;
              return (
                <path
                  key={i}
                  d={`M${Math.cos(a) * 84} ${Math.sin(a) * 56 - 4}L${Math.cos(a) * 122} ${Math.sin(a) * 83 - 4}`}
                />
              );
            })}
          </g>
        </g>
        {Object.entries(DECK_SPOTS).map(([deck, p]) => (
          <DeckPile key={deck} deck={deck as keyof typeof DECK_SPOTS} x={p.x} y={p.y} />
        ))}
      </g>
      <rect
        x="164"
        y="164"
        width="892"
        height="892"
        rx="28"
        fill="none"
        stroke="url(#b2-frame)"
        strokeWidth="6"
      />
    </svg>
  );
});

function DeckPile({ deck, x, y }: { deck: 'suerte' | 'cuadrilla'; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cy="38" rx="50" ry="12" fill="#17323b" opacity="0.25" />
      <g transform="rotate(-9)">
        {[8, 5, 2].map((o) => (
          <rect
            key={o}
            x={-31 + o * 0.6}
            y={-42 + o}
            width="62"
            height="84"
            rx="8"
            fill="#fff7e4"
            stroke="#b99c62"
          />
        ))}
        <CardBack deck={deck} />
      </g>
    </g>
  );
}

/** Dorso de carta, 62×84 centrado en el origen. */
export function CardBack({ deck }: { deck: 'suerte' | 'cuadrilla' }) {
  return (
    <g>
      <rect x="-31" y="-42" width="62" height="84" rx="8" fill={deck === 'suerte' ? '#f28b2c' : '#2d86c4'} />
      <rect x="-26" y="-37" width="52" height="74" rx="5" fill="none" stroke="#fff7e4" strokeWidth="2" />
      {deck === 'suerte' ? <Clover /> : <Crew />}
    </g>
  );
}

/** Trébol de la carta de Suerte. */
export function Clover() {
  return (
    <g>
      <path d="M0 4Q3 18-5 27" stroke="#1c7347" strokeWidth="4.500" strokeLinecap="round" fill="none" />
      {[45, 135, 225, 315].map((a) => (
        <path
          key={a}
          transform={`rotate(${a})`}
          d="M0 0C-15-8-13-23-5.500-23-2-23 0-20 0-18 0-20 2-23 5.500-23 13-23 15-8 0 0Z"
          fill="#fff7e4"
          stroke="#1c7347"
          strokeWidth="1.500"
        />
      ))}
    </g>
  );
}

/** Tres amigos con txapela: La Cuadrilla. */
export function Crew() {
  return (
    <g>
      {(
        [
          [-15, 6, '#f2b68c', '#17323b'],
          [15, 6, '#c98a5e', '#1c7347'],
          [0, -3, '#ffd2ab', '#d8293f'],
        ] as const
      ).map(([x, y, skin, hat]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M-13 25C-13 10 13 10 13 25Z" fill={hat} stroke="#fff7e4" strokeWidth="1.500" />
          <circle r="10" fill={skin} stroke="#fff7e4" strokeWidth="1.500" />
          <path d="M-13-4C-14-14 13-15 13-5 9-1-9 0-13-4Z" fill={hat} stroke="#fff7e4" strokeWidth="1.200" />
          <path
            d="M-4 3.500Q0 7.500 4 3.500"
            stroke="#5e2a1a"
            strokeWidth="1.600"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="-3.500" cy="0" r="1.200" fill="#3a1d12" />
          <circle cx="3.500" cy="0" r="1.200" fill="#3a1d12" />
        </g>
      ))}
    </g>
  );
}

/** El tranvía pasa entre las dos mitades de la ciudad. */
const tramY = (x: number) => TRAM_LINE.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).y;
const SPRITES = [...CITY, ...GREENERY].sort((a, b) => a.y - b.y);

export const City = memo(function City({ front }: { front: boolean }) {
  return (
    <svg className="b2-layer" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
      {SPRITES.filter((sprite) => sprite.y > tramY(sprite.x) + 6 === front).map(({ name, x, y, size }, i) => (
        <g key={i}>
          {!name.startsWith('p') && (
            <ellipse
              cx={x + size * 0.1}
              cy={y - size * 0.13}
              rx={size * 0.42}
              ry={size * 0.14}
              fill="#17323b"
              opacity="0.2"
            />
          )}
          <image href={cityThumb(name)} x={x - size / 2} y={y - size} width={size} height={size} />
        </g>
      ))}
    </svg>
  );
});
