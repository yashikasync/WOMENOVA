import { createContext, useContext } from 'react';
import { dayLabel, singular } from '../../../packages/shared/model.ts';
import type { Language } from '../../../packages/shared/model.ts';
import { hindiCore, hindiWorkspace } from './hindi.ts';
import { hindiProduct } from './hindi-product.ts';
import { hindiPatterns, hindiServer } from './hindi-server.ts';
import { hindiWords } from './hindi-words.ts';

export const hindi: Record<string, string> = { ...hindiCore, ...hindiWorkspace, ...hindiProduct, ...hindiServer, ...hindiWords };
/** Looks up a full label or server message. Text written by people, such as names and notes, is shown as entered. */
/** Status codes as people read them, such as “Waiting for your reply”. */
export const statusName = (value: string) => statusNames[value] ?? value[0].toUpperCase() + value.slice(1);
const statusNames: Record<string, string> = { requested: 'New request', planning: 'Being planned', inviting: 'Asking members', quoted: 'Quote sent', accepted: 'Accepted', production: 'In production', ready: 'Ready to send', counter: 'Fewer units offered', review: 'Open for voting', submitted: 'With the bank', processed: 'Refunded', offered: 'Waiting for an answer', superseded: 'Replaced' };
export function translate(label: string, lang: Language): string {
  if (lang !== 'hi') return label;
  if (hindi[label]) return hindi[label];
  for (const [pattern, write] of hindiPatterns) {
    const found = pattern.exec(label);
    if (found) return write(found.slice(1), text => translate(text, lang));
  }
  return label;
}

export const Locale = createContext<{ lang: Language; setLang: (value: Language) => void }>({ lang: 'en', setLang: () => {} });
export function useL() {
  const { lang } = useContext(Locale);
  return (label: string) => translate(label, lang);
}
/** For sentences with numbers or names inside, where word order differs between the languages. */
export function useSay() {
  const { lang } = useContext(Locale);
  return (en: string, hi: string) => singular(lang === 'hi' ? hi : en);
}
export const unitsText = (n: number, lang: Language) => singular(n + (lang === 'hi' ? ' इकाइयाँ' : ' units'));
const locale = (lang: Language) => lang === 'hi' ? 'hi-IN' : 'en-IN';
export const dayText = dayLabel;
export const shortDay = (date: string, lang: Language = 'en') => new Date(date).toLocaleDateString(locale(lang), { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });
export const timeText = (time: string, lang: Language = 'en') => new Date(time).toLocaleString(locale(lang), { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
