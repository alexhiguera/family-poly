/** «1500» → «1.500 €». Agrupa siempre, también con cuatro cifras. */
/** Con espacio fijo para que la cifra y el símbolo no se separen. */
export const euros = (n: number): string => `${number(n)}\u00a0€`;
export const number = (n: number): string => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function duration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
