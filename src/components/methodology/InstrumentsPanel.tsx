import React, { useState } from 'react';
import { useData } from '../../contexts/DataContext';
import { criteriaDefs } from '../../data/ipivConfig';
import { ahp, aikenV, parseRatings, susScores } from '../../utils/instruments';
import { formatPct } from '../../utils/text';
import { Button } from '../ui/Button';

const criteria = criteriaDefs.filter((c) => c.available);
const SCALE = [9, 7, 5, 3, 1, 1 / 3, 1 / 5, 1 / 7, 1 / 9];
const scaleLabel = (v: number, a: string, b: string) => v === 1 ? 'Igual importancia' : v > 1 ? `${a} · ${v}` : `${b} · ${Math.round(1 / v)}`;
const identity = () => criteria.map(() => criteria.map(() => 1));
const field = 'w-full rounded-md border border-line bg-surface p-2 text-sm';

export function AhpPanel() {
  const { state, saveSettings, reprocess, processing } = useData();
  const [matrix, setMatrix] = useState<number[][]>(identity);
  const [touched, setTouched] = useState(false);
  const result = ahp(matrix);

  const set = (i: number, j: number, v: number) => {
    setMatrix((m) => m.map((row, a) => row.map((x, b) => a === i && b === j ? v : x)));
    setTouched(true);
  };
  const apply = async () => {
    const weights = { ...state.weights };
    criteria.forEach((c, i) => {weights[c.key] = result.weights[i];});
    await saveSettings(weights, `IPIV – pesos AHP ${new Date().toLocaleDateString('es-PE')}`, state.clusterParams);
    await reprocess();
  };

  return (
    <div className="grid gap-4">
      <p className="text-xs text-muted">Compare cada par de criterios según el juicio del especialista. Los pesos actuales no cambian hasta pulsar «Aplicar».</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {criteria.flatMap((a, i) => criteria.slice(i + 1).map((b, k) => {
          const j = i + 1 + k;
          return (
            <li key={`${a.key}-${b.key}`}>
              <label className="grid gap-1 text-xs text-ink">{a.label} frente a {b.label}
                <select className={field} value={matrix[i][j]} onChange={(e) => set(i, j, Number(e.target.value))}>
                  {SCALE.map((v) => <option key={v} value={v}>{scaleLabel(v, a.label, b.label)}</option>)}
                </select>
              </label>
            </li>);
        }))}
      </ul>
      {!touched ? <p className="text-sm text-muted">Sin comparaciones registradas.</p> :
      <>
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-muted"><th scope="col" className="py-2 font-medium">Criterio</th><th scope="col" className="py-2 text-right font-medium">Peso AHP</th></tr></thead>
            <tbody>{criteria.map((c, i) => <tr key={c.key} className="border-b border-line/70"><td className="py-1.5">{c.label}</td><td className="text-right tabular-nums">{formatPct(result.weights[i])}</td></tr>)}</tbody>
          </table>
          <p className={`text-sm font-medium ${result.consistent ? 'text-ok' : 'text-warn'}`}>λ máx = {result.lambdaMax.toFixed(3)} · CI = {result.ci.toFixed(3)} · CR = {result.cr.toFixed(3)} {result.consistent ? '(consistente, CR < 0,10)' : '(inconsistente: revise las comparaciones)'}</p>
        </>
      }
      <div className="flex gap-2">
        <Button onClick={apply} disabled={!touched || !result.consistent || processing}>Aplicar como pesos del IPIV</Button>
        <Button variant="secondary" onClick={() => {setMatrix(identity());setTouched(false);}}>Limpiar</Button>
      </div>
    </div>);

}

function Calculator({ label, help, compute }: {label: string;help: string;compute: (text: string) => string[];}) {
  const [text, setText] = useState('');
  const [out, setOut] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const run = () => {
    try {setOut(compute(text));setError(null);} catch (e) {setOut([]);setError(e instanceof Error ? e.message : String(e));}
  };
  return (
    <div className="grid content-start gap-2">
      <label className="grid gap-1 text-sm font-medium text-ink">{label}
        <textarea className={`${field} font-mono`} rows={5} value={text} onChange={(e) => {setText(e.target.value);setOut([]);}} />
      </label>
      <p className="text-xs text-muted">{help}</p>
      <div><Button size="sm" onClick={run} disabled={!text.trim()}>Calcular</Button></div>
      {error && <p className="text-sm text-fatal">{error}</p>}
      {out.map((l) => <p key={l} className="text-sm tabular-nums text-ink">{l}</p>)}
    </div>);

}

const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

export function SurveyPanel() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Calculator label="V de Aiken (pertinencia, meta ≥ 0,80)" help="Una fila por ítem y una columna por juez, con valores de 1 a 5."
      compute={(t) => {
        const v = aikenV(parseRatings(t, 1, 5));
        return [...v.map((x, i) => `Ítem ${i + 1}: V = ${x.toFixed(3)}`), `Promedio: V = ${mean(v).toFixed(3)}`];
      }} />
      <Calculator label="SUS (usabilidad, meta ≥ 68)" help="Una fila por participante con sus 10 respuestas (1 a 5), en el orden del cuestionario."
      compute={(t) => {
        const s = susScores(parseRatings(t, 1, 5));
        return [...s.map((x, i) => `Participante ${i + 1}: ${x.toFixed(1)}`), `Promedio SUS: ${mean(s).toFixed(1)} (${s.length} participantes)`];
      }} />
    </div>);

}
