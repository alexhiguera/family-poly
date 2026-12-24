/** @jsxRuntime automatic @jsxImportSource react */
/** Genera assets/thumbs/cartas/*.svg a partir del emblema compartido. Uso: npx tsx scripts/lib/cartas.tsx */
import { writeFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { CardBack } from '../../packages/ui/src/Deck.tsx';

for (const deck of ['suerte', 'cuadrilla'] as const)
  writeFileSync(
    new URL(`../../assets/thumbs/cartas/${deck}.svg`, import.meta.url),
    renderToStaticMarkup(
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="-32 -43 64 86" width="620" height="833">
        <CardBack deck={deck} />
        <rect x="-31" y="-42" width="62" height="84" rx="8" fill="none" stroke="#fffdf6" strokeWidth="2" />
      </svg>,
    ),
  );
