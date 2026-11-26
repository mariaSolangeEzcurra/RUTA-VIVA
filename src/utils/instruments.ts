/** Instrumentos de validación: AHP, V de Aiken y SUS. No incluyen datos de ejemplo. */

/** Índice aleatorio de Saaty por tamaño de matriz. */
const RANDOM_INDEX = [0, 0, 0, 0.58, 0.9, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49];

export interface AhpResult {
  weights: number[];
  lambdaMax: number;
  ci: number;
  cr: number;
  consistent: boolean;
}

/** upper[i][j] (j > i) = importancia del criterio i frente al j en escala de Saaty (1/9 a 9). */
export function ahp(upper: number[][]): AhpResult {
  const n = upper.length;
  const m = upper.map((_, i) => upper.map((__, j) => i === j ? 1 : j > i ? upper[i][j] : 1 / upper[j][i]));
  const mul = (v: number[]) => m.map((row) => row.reduce((s, x, j) => s + x * v[j], 0));
  let w = new Array<number>(n).fill(1 / n);
  for (let it = 0; it < 100; it++) {
    const next = mul(w);
    const sum = next.reduce((s, x) => s + x, 0);
    w = next.map((x) => x / sum);
  }
  const lambdaMax = mul(w).reduce((s, x, i) => s + x / w[i], 0) / n;
  const ci = n > 1 ? Math.max(0, (lambdaMax - n) / (n - 1)) : 0;
  const ri = RANDOM_INDEX[n] ?? 0;
  const cr = ri > 0 ? ci / ri : 0;
  return { weights: w, lambdaMax, ci, cr, consistent: cr < 0.1 };
}

/** Convierte texto (una fila por línea; valores separados por coma, espacio, tabulación o punto y coma) en enteros dentro de la escala. */
export function parseRatings(text: string, min: number, max: number): number[][] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line, i) =>
  line.split(/[\s,;]+/).filter(Boolean).map((token) => {
    const v = Number(token);
    if (!Number.isInteger(v) || v < min || v > max) throw new Error(`Fila ${i + 1}: "${token}" no es un entero entre ${min} y ${max}.`);
    return v;
  }));
}

/** V de Aiken por ítem. rows = ítems, columnas = jueces. */
export function aikenV(rows: number[][], min = 1, max = 5): number[] {
  if (!rows.length || rows[0].length < 2) throw new Error('Se requieren al menos un ítem y dos jueces.');
  if (rows.some((r) => r.length !== rows[0].length)) throw new Error('Todos los ítems deben tener el mismo número de jueces.');
  return rows.map((r) => r.reduce((s, x) => s + (x - min), 0) / (r.length * (max - min)));
}

/** Puntaje SUS (0–100) por participante. rows = participantes, 10 respuestas de 1 a 5. */
export function susScores(rows: number[][]): number[] {
  if (!rows.length) throw new Error('Ingrese al menos un participante.');
  return rows.map((r, i) => {
    if (r.length !== 10) throw new Error(`Fila ${i + 1}: se esperan 10 respuestas y hay ${r.length}.`);
    return r.reduce((s, x, j) => s + (j % 2 === 0 ? x - 1 : 5 - x), 0) * 2.5;
  });
}
