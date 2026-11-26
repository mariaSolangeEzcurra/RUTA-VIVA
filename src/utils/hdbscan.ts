import { haversine } from './geo';
import type { GeoPoint } from './geo';

interface Merge { left: number; right: number; dist: number; size: number; }

/**
 * HDBSCAN (Campello et al., 2013) con distancia haversine en metros y selección por exceso de masa.
 * minSamples incluye el propio punto. No admite un único clúster raíz.
 * Devuelve una etiqueta por punto: -1 = aislado, 0..k = concentración. Complejidad O(n²).
 */
export function hdbscan(points: GeoPoint[], minClusterSize: number, minSamples: number = minClusterSize): number[] {
  const n = points.length;
  const mcs = Math.max(2, Math.floor(minClusterSize));
  if (n < mcs) return new Array<number>(n).fill(-1);
  const d = (i: number, j: number) => haversine(points[i].lat, points[i].lon, points[j].lat, points[j].lon);
  const ms = Math.min(n, Math.max(1, Math.floor(minSamples)));
  const core = points.map((_, i) => points.map((__, j) => d(i, j)).sort((a, b) => a - b)[ms - 1]);

  // Árbol de expansión mínima (Prim) sobre la distancia de alcance mutuo.
  const inTree = new Array<boolean>(n).fill(false);
  const best = new Array<number>(n).fill(Infinity);
  const from = new Array<number>(n).fill(0);
  const edges: [number, number, number][] = [];
  let cur = 0;
  inTree[0] = true;
  for (let step = 1; step < n; step++) {
    let next = -1;
    for (let j = 0; j < n; j++) {
      if (inTree[j]) continue;
      const m = Math.max(d(cur, j), core[cur], core[j]);
      if (m < best[j]) { best[j] = m; from[j] = cur; }
      if (next < 0 || best[j] < best[next]) next = j;
    }
    edges.push([from[next], next, best[next]]);
    inTree[next] = true;
    cur = next;
  }
  edges.sort((a, b) => a[2] - b[2]);

  // Jerarquía de enlace simple: nodos 0..n-1 son puntos, n..2n-2 son uniones.
  const parent = Array.from({ length: 2 * n - 1 }, (_, i) => i);
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const merges: Merge[] = [];
  const sizeOf = (x: number) => x < n ? 1 : merges[x - n].size;
  edges.forEach(([a, b, dist], i) => {
    const left = find(a);
    const right = find(b);
    merges.push({ left, right, dist, size: sizeOf(left) + sizeOf(right) });
    parent[left] = parent[right] = n + i;
  });
  const leaves = (x: number): number[] => {
    const out: number[] = [];
    const stack = [x];
    while (stack.length) {
      const v = stack.pop() as number;
      if (v < n) out.push(v);else stack.push(merges[v - n].left, merges[v - n].right);
    }
    return out;
  };

  // Árbol condensado: clúster 0 es la raíz; cada punto sale de un clúster con una densidad λ = 1 / distancia.
  const clusters = [{ parent: -1, birth: 0, stability: 0, children: [] as number[] }];
  const pointCluster = new Array<number>(n).fill(0);
  const stack: [number, number][] = [[2 * n - 2, 0]];
  while (stack.length) {
    const [node, c] = stack.pop() as [number, number];
    const m = merges[node - n];
    const lambda = 1 / Math.max(m.dist, 1e-6);
    const kids = [m.left, m.right];
    const big = kids.filter((k) => sizeOf(k) >= mcs);
    if (big.length === 2) {
      for (const k of kids) {
        clusters[c].stability += sizeOf(k) * (lambda - clusters[c].birth);
        const id = clusters.push({ parent: c, birth: lambda, stability: 0, children: [] }) - 1;
        clusters[c].children.push(id);
        stack.push([k, id]);
      }
      continue;
    }
    for (const k of kids) {
      if (sizeOf(k) >= mcs) { stack.push([k, c]); continue; }
      for (const p of leaves(k)) {
        pointCluster[p] = c;
        clusters[c].stability += lambda - clusters[c].birth;
      }
    }
  }

  // Exceso de masa: de las hojas hacia la raíz (los hijos siempre tienen un índice mayor).
  const selected = new Array<boolean>(clusters.length).fill(false);
  const subtree = clusters.map((c) => c.stability);
  for (let c = clusters.length - 1; c > 0; c--) {
    const childSum = clusters[c].children.reduce((s, k) => s + subtree[k], 0);
    if (clusters[c].children.length && childSum > clusters[c].stability) { subtree[c] = childSum; continue; }
    selected[c] = true;
    const queue = [...clusters[c].children];
    while (queue.length) {
      const k = queue.pop() as number;
      selected[k] = false;
      queue.push(...clusters[k].children);
    }
  }
  const ids = new Map<number, number>();
  return pointCluster.map((c) => {
    while (c > 0 && !selected[c]) c = clusters[c].parent;
    if (c <= 0) return -1;
    if (!ids.has(c)) ids.set(c, ids.size);
    return ids.get(c) as number;
  });
}
