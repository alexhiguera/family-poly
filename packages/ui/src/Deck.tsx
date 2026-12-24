/** Emblemas de los mazos: los comparten el tablero 2D, el 3D y las cartas en pantalla. */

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
