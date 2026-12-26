import { randomInt } from 'node:crypto';
import { indianMobile } from '../../packages/shared/model.ts';
import type { EmailCode, State, User } from '../../packages/shared/model.ts';
import { digest, encodePassword, token, verifiesPassword } from './crypto.ts';
import { requireThat } from './rules.ts';

const minute = 60000, hour = 60 * minute, tries = 5, perHour = 5;
export const codeLife = 10 * minute;

/** People sign in with one field: text with "@" is an email address, anything else an Indian mobile number. */
export const accountName = (typed: string) => typed.includes('@') ? typed.toLowerCase() : indianMobile(typed);
export function findAccount(s: State, typed: string) {
  const name = accountName(typed);
  return name ? s.users.find(u => (typed.includes('@') ? u.email : u.phone) === name) : undefined;
}
/** Phone numbers are not verified, but only one account can sign in with each. An unchanged older entry may stay as it is. */
export function freePhone(s: State, typed: string, user?: User) {
  if (!typed || typed === user?.phone) return typed;
  const phone = indianMobile(typed);
  requireThat(phone, 'Enter a 10-digit Indian mobile number, or leave it empty.', 400);
  requireThat(!s.users.some(u => u.phone === phone && u.id !== user?.id), 'This phone number is already used by another account.');
  return phone;
}

/**
 * Saves a new code. The answer holds the code only when it should be emailed. `request` stays in the browser that asked,
 * and the code works only together with it, so nobody else can use up the five tries.
 */
export function issueCode(s: State, details: Pick<EmailCode, 'purpose'|'asked'|'email'|'signup'|'userId'>) {
  const time = Date.now(), soon = (c: EmailCode) => c.sent > time - minute;
  s.codes = s.codes.filter(c => c.sent > time - hour);
  const asked = s.codes.filter(c => c.asked === details.asked);
  requireThat(!asked.some(soon), 'Wait 60 seconds before asking for another code.', 429);
  requireThat(asked.length < perHour, 'You can ask for 5 codes an hour. Try again later.', 429);
  // One account can be asked for by email and by phone. Saying so here would show that the two belong together.
  const sent = s.codes.filter(c => c.email && c.email === details.email);
  const email = sent.some(soon) || sent.length >= perHour ? '' : details.email;
  const request = token(), code = String(randomInt(1000000)).padStart(6, '0');
  s.codes.push({ ...details, email, id: digest(request), hash: encodePassword(email ? code : token()), sent: time, expires: time + codeLife, attempts: 0 });
  return { request, code: email ? code : undefined };
}
/** Uses up the code, or one of its tries. Report a failure only after saving, because an error inside the change would undo the count. */
export function enterCode(s: State, purpose: EmailCode['purpose'], request: string, code: string): EmailCode | 'wrong' | 'expired' {
  const row = s.codes.find(c => c.id === digest(request) && c.purpose === purpose);
  if (!row || row.used || row.expires <= Date.now() || row.attempts >= tries) return 'expired';
  if (verifiesPassword(code, row.hash)) { row.used = true; return row; }
  return ++row.attempts < tries ? 'wrong' : 'expired';
}
export function acceptCode<T>(result: T | 'wrong' | 'expired'): asserts result is T {
  requireThat(result !== 'wrong', 'That code is not right. Check the newest email and try again.', 400);
  requireThat(result !== 'expired', 'This code has expired or was tried too many times. Ask for a new one.', 400);
}
