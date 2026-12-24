/** Logotipo: letras de juguete bajo el arco de un puente, con una txapela sobre la «F». */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg className={`logo ${className}`} viewBox="0 0 640 330" role="img" aria-label="Family Poly">
      <defs>
        <linearGradient id="lg-cream" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffdf6" />
          <stop offset="1" stopColor="#ffe6b0" />
        </linearGradient>
        <linearGradient id="lg-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffdf7a" />
          <stop offset="1" stopColor="#f09a1f" />
        </linearGradient>
        <linearGradient id="lg-red" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff5a57" />
          <stop offset="1" stopColor="#b91c36" />
        </linearGradient>
        <filter id="lg-shadow" x="-10%" y="-10%" width="120%" height="140%">
          <feDropShadow dx="0" dy="9" stdDeviation="7" floodColor="#04161c" floodOpacity="0.5" />
        </filter>
      </defs>
      <g filter="url(#lg-shadow)">
        <g stroke="url(#lg-red)" fill="none" strokeLinecap="round">
          <path d="M70 178C150 34 490 34 570 178" strokeWidth="15" />
          <g strokeWidth="4.500">
            <path d="M118 124v50M166 92v60M214 72v50M426 72v50M474 92v60M522 124v50" />
          </g>
        </g>
        <g
          fontFamily="Fredoka, 'Trebuchet MS', sans-serif"
          fontWeight="700"
          textAnchor="middle"
          strokeLinejoin="round"
        >
          {[
            { text: 'Family', y: 168, size: 118, fill: 'url(#lg-cream)' },
            { text: 'POLY', y: 290, size: 142, fill: 'url(#lg-gold)' },
          ].map(({ text, y, size, fill }) => (
            <g key={text} fontSize={size} letterSpacing={text === 'POLY' ? 8 : 0}>
              <text x="320" y={y + 9} fill="#0b3440" stroke="#0b3440" strokeWidth="24">
                {text}
              </text>
              <text x="320" y={y} fill="#14566a" stroke="#14566a" strokeWidth="18">
                {text}
              </text>
              <text x="320" y={y} fill={fill}>
                {text}
              </text>
            </g>
          ))}
        </g>
        <g transform="translate(163 66) rotate(-13)">
          <ellipse cx="0" cy="17" rx="35" ry="9" fill="#5e0f1f" />
          <path d="M-58 5C-54-22 48-30 60 0c5 15-22 22-60 22S-60 18-58 5z" fill="url(#lg-red)" />
          <path d="M2-22c1-7 3-10 7-13" stroke="#b91c36" strokeWidth="6" strokeLinecap="round" fill="none" />
          <path
            d="M-42-2C-30-14 0-18 20-15"
            stroke="#ffb3a8"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
          />
        </g>
      </g>
    </svg>
  );
}
