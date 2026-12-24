import { useContext } from 'react';
import type { Language } from '../../../packages/shared/model.ts';
import { Locale, shortDay, useL } from './i18n.ts';

/** The same numbers as text, for screen readers, printing and anyone who prefers a table. */
function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  const t = useL();
  return <details className="chart-table"><summary>{t('Show as table')}</summary><div className="table-scroll"><table><thead><tr>{head.map(h => <th key={h} scope="col">{t(h)}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => j ? <td key={j}>{c}</td> : <th key={j} scope="row">{c}</th>)}</tr>)}</tbody></table></div></details>;
}
export type BarRow = { id: string; label: string; value: number; text: string; note?: string };
/** One measure across named items. One colour, longest bar sets the scale unless a maximum is given. */
export function Bars({ rows, head, max }: { rows: BarRow[]; head: [string, string]; max?: number }) {
  const top = Math.max(1, max ?? 0, ...rows.map(r => r.value));
  return <div className="chart"><div className="bars">{rows.map(r => <div className="bar-row" key={r.id} tabIndex={0} aria-label={r.label + ': ' + r.text + (r.note ? '. ' + r.note : '')}>
    <span className="bar-label">{r.label}</span><span className="bar-track"><i style={{ width: Math.max(r.value > 0 ? 1.5 : 0, 100 * r.value / top) + '%' }}/></span><span className="bar-value">{r.text}</span>{r.note && <span className="tip" role="presentation"><strong>{r.text}</strong> {r.note}</span>}</div>)}</div>
    <Table head={head} rows={rows.map(r => [r.label, r.text])}/></div>;
}
/** Booked hours against available hours for each of the next days. */
export function CapacityChart({ days }: { days: { date: string; hours: number; booked: number }[] }) {
  const { lang } = useContext(Locale), t = useL(), top = Math.max(1, ...days.map(d => Math.max(d.hours, d.booked)));
  const step = Math.max(1, Math.ceil(top / 3 / 5) * 5), ticks = Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step), high = ticks.at(-1)!;
  const text = (d: typeof days[number]) => lang === 'hi' ? d.hours + ' में से ' + d.booked + ' घंटे भरे' : d.booked + ' of ' + d.hours + ' hours booked';
  return <div className="chart"><div className="legend"><span><i className="key"/>{t('Booked hours')}</span><span><i className="key track"/>{t('Available hours')}</span></div>
    <div className="columns"><div className="axis" aria-hidden="true">{ticks.map(v => <span key={v} style={{ bottom: 100 * v / high + '%' }}>{v}</span>)}</div>
      <div className="plot">{ticks.map(v => <hr key={v} style={{ bottom: 100 * v / high + '%' }}/>)}
        {days.map((d, i) => <div className={'column ' + (i < 3 ? 'first' : i > days.length - 4 ? 'last' : '')} key={d.date} tabIndex={0} aria-label={shortDay(d.date, lang) + ': ' + text(d)}>
          <span className="column-track" style={{ height: 100 * d.hours / high + '%' }}/><span className={'column-fill ' + (d.booked > d.hours ? 'over' : '')} style={{ height: 100 * d.booked / high + '%' }}/>
          <span className="tip" role="presentation"><strong>{text(d)}</strong> {shortDay(d.date, lang)}</span></div>)}</div>
      <div className="days" aria-hidden="true">{days.map((d, i) => <span key={d.date}>{i % 2 === 0 ? new Date(d.date).getUTCDate() : ''}</span>)}</div></div>
    <Table head={['Day', 'Booked hours', 'Available hours']} rows={days.map(d => [shortDay(d.date, lang), d.booked, d.hours])}/></div>;
}
const outcomes = [['accepted', 'Accepted'], ['rework', 'Rework'], ['rejected', 'Rejected']] as const;
/** Inspection results per day. Colours mean good, warning and critical, and are always named. */
export function QualityChart({ rows }: { rows: { date: string; inspected: number; accepted: number; rework: number; rejected: number }[] }) {
  const { lang } = useContext(Locale), t = useL(), list = rows.slice(0, 10).toReversed();
  return <div className="chart"><div className="legend">{outcomes.map(([key, name]) => <span key={key}><i className={'key ' + key}/>{t(name)}</span>)}</div>
    <div className="bars">{list.map(r => <div className="bar-row" key={r.date} tabIndex={0} aria-label={shortDay(r.date, lang) + ': ' + outcomes.map(([key, name]) => t(name) + ' ' + r[key]).join(', ')}>
      <span className="bar-label">{shortDay(r.date, lang)}</span><span className="bar-track stacked">{outcomes.map(([key]) => r[key] > 0 && <i key={key} className={key} style={{ flexGrow: r[key] }}/>)}</span><span className="bar-value">{Math.round(100 * r.accepted / Math.max(1, r.inspected))}%</span>
      <span className="tip" role="presentation">{outcomes.map(([key, name]) => <span key={key}><strong>{r[key]}</strong> {t(name)} </span>)}</span></div>)}</div>
    <Table head={['Day', 'Accepted', 'Rework', 'Rejected']} rows={list.map(r => [shortDay(r.date, lang), r.accepted, r.rework, r.rejected])}/></div>;
}
export function Meter({ value, max, label, danger = false }: { value: number; max: number; label: string; danger?: boolean }) {
  return <span className={'meter ' + (danger ? 'danger' : '')} role="img" aria-label={label}><i style={{ width: Math.min(100, max > 0 ? 100 * value / max : 0) + '%' }}/></span>;
}
export const percent = (value: number | null, lang: Language = 'en') => value === null ? '—' : new Intl.NumberFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { style: 'percent', maximumFractionDigits: 0 }).format(value);
