import type { ClusterParams, IpivWeights, SiniestroView } from '../types/data';
import { dbscan, nearAny } from './geo';
import { hdbscan } from './hdbscan';
import { scoreZones } from './ipiv';
import { zonesFromLabels } from './zones';

export interface AlgorithmYear {
  year: number;
  zones: number;
  precision: number;
  /** Proporción de todas las zonas con eventos: Precision@K esperada al elegir al azar. */
  randomPrecision: number;
  coverage: number;
  maxRadiusM: number;
}

export interface AlgorithmRow {
  label: string;
  years: AlgorithmYear[];
}

/** Compara DBSCAN vigente con HDBSCAN. Cada año se evalúa con zonas construidas solo con años anteriores. */
export function compareAlgorithms(views: SiniestroView[], params: ClusterParams, weights: IpivWeights, testYears = [2023, 2024, 2025], k = 10): AlgorithmRow[] {
  const valid = views.filter((v) => v.coordStatus === 'valida' && v.anio !== null && v.anio >= 2021);
  const configs = [
  { label: `DBSCAN ${params.epsMeters} m / ${params.minPts}`, run: (p: {id: string;lat: number;lon: number;}[]) => dbscan(p, params.epsMeters, params.minPts) },
  ...[2, 3, 4, 5].map((m) => ({ label: `HDBSCAN mínimo ${m}`, run: (p: {id: string;lat: number;lon: number;}[]) => hdbscan(p, m) }))];

  return configs.map((cfg) => ({
    label: cfg.label,
    years: testYears.map((year) => {
      const train = valid.filter((v) => v.anio as number < year);
      const test = valid.filter((v) => v.anio === year);
      const labels = cfg.run(train.map((v) => ({ id: v.codigo, lat: v.lat as number, lon: v.lon as number })));
      const zones = scoreZones(zonesFromLabels(train, labels, new Set(train.map((v) => v.anio)).size), weights);
      const byCode = new Map(train.map((v) => [v.codigo, { lat: v.lat as number, lon: v.lon as number }]));
      const hits = zones.map((z) => {
        const pts = z.memberCodes.map((c) => byCode.get(c) as {lat: number;lon: number;});
        return test.filter((t) => nearAny(t.lat as number, t.lon as number, pts, params.epsMeters)).map((t) => t.codigo);
      });
      const top = hits.slice(0, k);
      return {
        year,
        zones: zones.length,
        precision: top.length ? top.filter((h) => h.length).length / top.length : 0,
        randomPrecision: zones.length ? hits.filter((h) => h.length).length / zones.length : 0,
        coverage: test.length ? new Set(top.flat()).size / test.length : 0,
        maxRadiusM: Math.max(0, ...zones.slice(0, k).map((z) => z.radiusM))
      };
    })
  }));
}
