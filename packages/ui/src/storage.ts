/** localStorage tolerante: en navegación privada puede fallar y el juego debe seguir. */
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`fp:${key}`);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) localStorage.removeItem(`fp:${key}`);
    else localStorage.setItem(`fp:${key}`, JSON.stringify(value));
  } catch {
    // Sin almacenamiento disponible.
  }
}
