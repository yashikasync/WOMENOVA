import { canAnswer } from '../../../packages/shared/model.ts';
import type { AssistantProposal, Order, Profile } from '../../../packages/shared/model.ts';

export type Draft = { action: 'progress'|'problem'|'accept'|'decline'|'availability'; units?: number; problem?: string; hoursPerDay?: number; weekdays?: number[] };
/** Turns a request into a draft the member must confirm. It reads records and never changes them. */
export function draft(actor: Profile, order: Order | undefined, d: Draft): AssistantProposal | undefined {
  if (d.action === 'availability') {
    const hours = d.hoursPerDay ?? actor.hours, days = d.weekdays ? [...new Set(d.weekdays)].sort() : actor.days;
    return hours === actor.hours && days.join() === actor.days.join() ? undefined : { action: 'availability', hours, days };
  }
  if (!order) return undefined;
  if (d.action === 'accept' || d.action === 'decline') {
    const open = order.invitations.filter(i => i.memberId === actor.id && canAnswer(i, order.status));
    if (open.length !== 1) return undefined;
    const { id, units, rate, start, end } = open[0];
    return { action: 'respond', orderId: order.id, invitationId: id, response: d.action === 'accept' ? 'accepted' : 'declined', units, rate, start, end };
  }
  if (order.status !== 'production') return undefined;
  const own = order.tasks.filter(t => t.memberId === actor.id && t.done < t.units);
  if (own.length !== 1) return undefined;
  const task = own[0], base = { action: 'progress' as const, orderId: order.id, taskId: task.id, version: task.version };
  if (d.action === 'problem') return d.problem ? { ...base, units: 0, blocker: d.problem } : undefined;
  return d.units && d.units <= task.units - task.done ? { ...base, units: d.units, blocker: '' } : undefined;
}

const weekdays: [RegExp, number][] = [[/\bsun(?:day)?s?\b|रविवार|इतवार/iu,0],[/\bmon(?:day)?s?\b|सोमवार/iu,1],[/\btue(?:s|sday)?s?\b|मंगलवार/iu,2],[/\bwed(?:nesday)?s?\b|बुधवार/iu,3],
  [/\bthu(?:rs|rsday)?s?\b|गुरुवार|गुरूवार|बृहस्पतिवार/iu,4],[/\bfri(?:day)?s?\b|शुक्रवार/iu,5],[/\bsat(?:urday)?s?\b|शनिवार/iu,6]];
/** Understands a few exact phrases without AI, in English and Hindi. */
export function parseCommand(text: string): Draft | undefined {
  const command = text.replace(/[०-९]/g, d => String('०१२३४५६७८९'.indexOf(d))).trim().replace(/[.।!]+$/u, '');
  if (/^(?:accept (?:the )?(?:work|invitation)|काम स्वीकार करें|निमंत्रण स्वीकार करें)$/iu.test(command)) return { action: 'accept' };
  if (/^(?:decline (?:the )?(?:work|invitation)|काम अस्वीकार करें|निमंत्रण अस्वीकार करें)$/iu.test(command)) return { action: 'decline' };
  const problem = command.match(/^(?:report (?:a )?(?:blocker|problem)|blocker|problem|रुकावट|समस्या)\s*:\s*(.{1,400})$/iu)?.[1];
  if (problem) return { action: 'problem', problem };
  const units = command.match(/^(?:i\s+)?(?:progress|completed|produced|made|बनाए|प्रगति|पूरे)\s*(\d+)(?:\s*(?:units|pieces|bags|इकाई|इकाइयाँ))?$/iu)?.[1];
  if (units) return { action: 'progress', units: Number(units) };
  if (/^(?:i (?:can|will) work|i am available|my availability|set (?:my )?availability|मैं .*(?:काम|उपलब्ध)|मेरी उपलब्धता)/iu.test(command)) {
    const hours = command.match(/(\d{1,2})\s*(?:hours?|hrs?|घंटे|घंटा)/iu)?.[1];
    const everyDay = /every ?day|all days|रोज़ाना|सभी दिन|हर दिन/iu.test(command);
    const range = /(?:mon(?:day)?)\s*(?:to|-)\s*(?:sat(?:urday)?)|सोमवार से शनिवार/iu.test(command) ? [1,2,3,4,5,6] : /(?:mon(?:day)?)\s*(?:to|-)\s*(?:fri(?:day)?)|सोमवार से शुक्रवार/iu.test(command) ? [1,2,3,4,5] : undefined;
    const named = weekdays.filter(([word]) => word.test(command)).map(([, day]) => day);
    const days = everyDay ? [0,1,2,3,4,5,6] : range ?? (named.length ? named : undefined);
    if ((hours && Number(hours) <= 12) || days) return { action: 'availability', hoursPerDay: hours ? Number(hours) : undefined, weekdays: days };
  }
  return undefined;
}
