import type { StoreState } from '../types/data';

/**
 * Datos base (bases ONSV Arequipa 2021-2025, preliminares) generados con el mismo
 * proceso de importación del prototipo. Si no se pueden leer, se inicia vacío.
 */
export async function loadBaseState(): Promise<StoreState | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}datos-base.json`);
    if (!res.ok) return null;
    const data = (await res.json()) as StoreState;
    return Array.isArray(data.siniestros) && data.siniestros.length ? data : null;
  } catch {
    return null;
  }
}
