export type Role = 'buyer' | 'leader' | 'member';
export type Language = 'en' | 'hi';
export type Address = { id: string; label: string; text: string };
/** Working pace for one verified skill, as a percentage of the product's standard speed. */
export const paces = [70, 100, 120] as const;
export type Pace = typeof paces[number];
export type Profile = {
  id: string; email: string; role: Role; name: string; language: Language; phone: string;
  location: string; skills: string[]; hours: number; days: number[]; experience: string;
  buyerType: 'individual' | 'business'; organization: string; groupId?: string; fictional: boolean;
  addresses?: Address[];
};
export type User = Profile & { password: string; emailVerified: boolean };
/** The account, and a leader's group, that will be made when the emailed code is entered. */
export type Signup = { user: Omit<User, 'id'|'groupId'|'emailVerified'>; group?: Pick<Group, 'name'|'location'|'category'|'description'|'affiliation'|'declaredMembers'> };
/**
 * A 6-digit code sent by email. `asked` is what the person typed. `email` is empty when nothing was sent,
 * because no account matched. Such a request behaves like any other, so it does not show which accounts exist.
 */
export type EmailCode = { id: string; purpose: 'signup'|'reset'; asked: string; email: string; hash: string; sent: number; expires: number; attempts: number; used?: boolean; signup?: Signup; userId?: string; ticket?: string };
export type Group = {
  id: string; leaderId: string; name: string; location: string; description: string; joinCode: string;
  open: boolean; category: string; requiredSkills: string[]; capital: number; equipment: string[];
  equipmentCapacity?: Record<string,number>;
  affiliation: string; declaredMembers: number; duplicate: boolean; fictional: boolean;
  qcDelegates: string[]; verified: Record<string, string[]>;
  pace?: Record<string, Record<string, Pace>>;
  /** How long invitations and quotes stay open. 48 and 24 hours unless the leader changes them. */
  inviteHours?: number; quoteHours?: number;
};
export type PublicGroup = Pick<Group, 'id'|'name'|'location'|'description'|'category'|'open'|'requiredSkills'|'fictional'>;
/** A group as a member sees it when choosing one. The cover is the photo of its first published product, or empty. */
export type GroupListing = PublicGroup & { cover: string; members: number; completed: number };
export type Stage = { name: string; skill: string; perHour: number; rate: number; equipment: string };
export type Product = {
  id: string; groupId: string; name: string; category: string; description: string; customization: string;
  specs: string; minimum: number; price: number; image: string; published: boolean; materials: { materialId: string; quantity: number }[];
  stages: Stage[]; checklist: string[]; supportPerUnit: number; otherPerUnit: number;
};
export type PublicProduct = Omit<Product, 'materials'|'stages'|'checklist'|'supportPerUnit'|'otherPerUnit'> & { group: PublicGroup };
export type Material = { id: string; groupId: string; name: string; unit: string; stock: number; price: number };
export type Application = { id: string; groupId: string; memberId: string; status: 'pending'|'approved'|'declined'|'withdrawn'|'closed'; message: string; reason?: string; created: string };
export type Invitation = {
  id: string; memberId: string; stage: number; units: number; rate: number; start: string; end: string; expires: string;
  state: 'pending'|'accepted'|'declined'|'counter'|'withdrawn'; counter?: number;
  fromTaskId?: string; activatedTaskId?: string;
  /** Extra earlier-stage work after a later stage rejected units. */
  recovery?: boolean;
};
export type Cost = {
  base: number; raw: number; direct: number; support: number; other: number; totalCost: number;
  buyerFee: number; sellerFee: number; buyerTotal: number; sellerProceeds: number; surplus: number;
  minimum: number; recommended: number; advance: number; balance: number; partial: boolean;
  cashGap: number; procurement: number; fullFunding: boolean;
  advanceCapital?: number; fullCapital?: number; availableCapital?: number;
};
export type Quote = { id: string; version: number; cost: Cost; expires: string; terms: string; date: string; state: 'offered'|'accepted'|'rejected'|'superseded'; materialHold: Record<string, number>; invitations: string[]; method?: Method };
export type Method = 'full'|'advance';
export type Installment = 'full'|'advance'|'balance';
export type PaymentAttempt = { time: string; source: 'checkout'|'webhook'|'reconcile'; reason: string; externalPayment?: string };
export type Payment = {
  id: string; quoteId: string; step: Installment; amount: number; adapter: 'mock'|'razorpay_test'; externalOrder?: string; externalPayment?: string; paid?: string; review?: string;
  created?: string; checkedAt?: string; attempts?: PaymentAttempt[];
};
export type Refund = { id: string; reason: string; state: 'requested'|'approved'|'processed'|'submitted'|'declined'; amount?: number; incurred?: number; resolution?: string; externalIds?: string[]; reviewPaymentId?: string; capturedAmount?: number; processedAt?: string; failure?: string; settledIds?: string[]; failedIds?: string[] };
export const expenseCategories = ['transport','packaging','equipment','services','other'] as const;
export const expenseNames: Record<typeof expenseCategories[number], string> = { transport:'Transport', packaging:'Packaging', equipment:'Equipment', services:'Services', other:'Other' };
export type Expense = { id: string; category: typeof expenseCategories[number]; amount: number; note: string; time: string; by: string };
export type Message = { id: string; from: 'buyer'|'leader'; text: string; time: string };
export type Task = { id: string; stage: number; memberId: string; units: number; done: number; version: number; rate: number; start: string; end: string; blocker: string; handoff?: {units:number;reason:string} };
export type Batch = { id: string; taskId: string; stage: number; quantity: number; accepted: number; pending: number; rework: number; rejected: number; collected: number; inspections: Inspection[]; time: string; note: string; reworkSubmitted?: number; reworkLog?: { id: string; units: number; time: string; note: string }[] };
export type InspectionOutcome = { accepted:number; rework:number; rejected:number; defect:string };
export type Inspection = InspectionOutcome & { id: string; reviewer: string; source: 'initial'|'rework'; time: string; checks: string[];
  corrections?: { id:string; time:string; reason:string; before:InspectionOutcome; after:InspectionOutcome }[] };
export type Contribution = { id: string; memberId: string; description: string; units: number; rate: number; source: string; verified: boolean };
export type Payout = {
  id: string; version: number; state: 'review'|'approved'|'paid'; voters: string[]; votes: Record<string, boolean>;
  lines: Record<string, number>; disputes: Record<string, string>; total: number; surplus: number; settledAt?: string;
};
export type Timeline = { event: string; time: string; note?: string };
export type Order = {
  id: string; groupId: string; buyerId: string; productId: string; product: Product; quantity: number; date: string; address: string; custom: string; budget: number; note: string;
  created: string; status: 'requested'|'planning'|'inviting'|'quoted'|'accepted'|'production'|'ready'|'dispatched'|'delivered'|'completed'|'declined'|'cancelled';
  invitations: Invitation[]; quotes: Quote[]; payments: Payment[]; refunds: Refund[]; tasks: Task[]; batches: Batch[];
  contributions: Contribution[]; payouts: Payout[]; timeline: Timeline[]; materialIssued: Record<string, number>;
  tracking?: { carrier: string; code: string }; revenue: number;
  expenses: Expense[]; messages?: Message[];
  /** Recorded by the leader when the courier reports arrival. The buyer still confirms receipt. */
  delivery?: { recorded: string; note: string; confirmBy: string };
  deliveryProposals?: { id: string; date: string; reason: string; state: 'pending'|'accepted'|'declined'|'superseded' }[];
};
export type Audit = { id: string; actor: string; groupId?: string; orderId?: string; event: string; time: string; detail: string; correlation: string };
export type Notification = { id: string; to: string; label: string; link: string; time: string; read: boolean };
export type Movement = { id: string; materialId: string; groupId: string; orderId?: string; quantity: number; kind: 'receipt'|'issue'|'return'|'planned'|'consume'; time: string; note: string; expected?: string; procurementId?: string; unitCost?: number };
export type AiReason = 'not_configured'|'invalid_key'|'rate_limited'|'timeout'|'unavailable'|'blocked'|'invalid_answer';
export type AiRun = { id: string; actorId: string; role: Role; groupId?: string; orderId?: string; topic: string; source: 'gemini'|'rules'; reason?: AiReason; tools: string[]; refused: string[]; ms: number; time: string };
export type State = {
  users: User[]; groups: Group[]; products: Product[]; materials: Material[]; applications: Application[];
  orders: Order[]; audit: Audit[]; notifications: Notification[]; movements: Movement[];
  sessions: { hash: string; userId: string; expires: number }[];
  recovery: { hash: string; userId: string; expires: number }[]; codes: EmailCode[];
  sync: { actor: string; key: string }[]; gatewayEvents: string[]; aiRuns: AiRun[];
};
export type Allocation = { skill: string; pace: Pace; hours: number; openHours: number; recentPaid: number; lowerPaid: boolean; lighterLoad: boolean; pastTasks: number; onTime: number | null; perDay: number };
export type Candidate = { memberId: string; name: string; stage: number; units: number; rate: number; start: string; end: string; reason: string; facts: Allocation };
/** One sentence that says why this person fits this stage. It only repeats facts the server measured. */
export function allocationReason(name: string, f: Allocation, language: Language = 'en') {
  const hi = language === 'hi', reasons: string[] = [];
  const pace = f.pace > 100 ? (hi ? 'इस कौशल में तेज़ और सत्यापित हैं' : 'is verified as fast at this skill') : f.pace < 100 ? (hi ? 'यह कौशल सीख रही हैं' : 'is building this skill') : (hi ? 'के पास ज़रूरी सत्यापित कौशल है' : 'has the required verified skill');
  reasons.push(pace, hi ? 'रोज़ ' + f.hours + ' घंटे उपलब्ध हैं' : 'is available ' + f.hours + ' hours a day');
  if (f.openHours === 0) reasons.push(hi ? 'अभी कोई और काम नहीं है' : 'has no other work right now');
  else if (f.lighterLoad) reasons.push(hi ? 'काम का बोझ समूह के औसत से कम है' : 'has a lighter workload than the group average');
  else reasons.push(hi ? 'के पास लगभग ' + f.openHours + ' घंटे का काम बाकी है' : 'has about ' + f.openHours + ' hours of open work');
  if (f.lowerPaid) reasons.push(hi ? 'पिछले 90 दिनों में औसत से कम भुगतान वाला काम मिला है' : 'received less paid work than average in the past 90 days');
  if (f.onTime !== null && f.pastTasks > 0) reasons.push(hi ? 'पिछले ' + f.pastTasks + ' में से ' + f.onTime + ' काम समय पर पूरे किए' : 'finished ' + f.onTime + ' of ' + f.pastTasks + ' past tasks on time');
  return hi ? name + ' को इसलिए सुझाया गया: ' + reasons.join(', ') + '।'
    : name + ' is recommended for ' + f.skill.toLowerCase() + ' because this member ' + reasons.slice(0, -1).join(', ') + ' and ' + reasons.at(-1) + '.';
}
export type AssistantProposal =
  | { action:'progress'; orderId:string; taskId:string; units:number; version:number; blocker:string }
  | { action:'respond'; orderId:string; invitationId:string; response:'accepted'|'declined'; units:number; rate:number; start:string; end:string }
  | { action:'availability'; hours:number; days:number[] };
/** Whether a member can still answer an invitation. Replacement work is offered during production, all other work before the quote. */
export const canAnswer = (i: Pick<Invitation, 'state'|'expires'|'fromTaskId'|'recovery'>, status: Order['status']) => i.state === 'pending' && i.expires > new Date().toISOString() &&
  (i.fromTaskId || i.recovery ? status === 'production' : status === 'inviting' || status === 'planning');
export type Feasibility = {
  phase: 'preliminary'|'confirmed'|'rolling'; feasible: boolean; date: string; bottlenecks: string[];
  candidates: Candidate[]; shortage: { name: string; needed: number; available: number; unit: string }[];
  stages: { name: string; required: number; capacity: number; consented: number; done: number; days: number }[];
  alternativeQuantity: number; timestamp: string;
  /** Units that no available member can take within 90 days. The date is unreliable when this is above zero. */
  unscheduled: number;
};
export type Bilingual = Record<Language, string>;
/** Something a person should act on, worked out from current records. */
export type Attention = { id: string; level: 'urgent'|'action'|'info'; text: Bilingual; link: string; orderId?: string };
export type Twin = {
  days: { date: string; hours: number; booked: number }[];
  members: { id: string; name: string; hours: number; days: number[]; skills: { skill: string; pace: Pace }[]; openHours: number; weekHours: number; recentPaid: number; tasks: number }[];
  equipment: { name: string; slots: number | null; peak: number }[];
  materials: { id: string; name: string; unit: string; stock: number; reserved: number; available: number; incoming: number; short: boolean }[];
  capital: { total: number; reserved: number; free: number };
  pipeline: { status: Order['status']; count: number; value: number }[];
  updated: string;
};
export type Kpis = { openOrders: number; openValue: number; unitsInProduction: number; unitsDone: number; onTime: number | null; firstPass: number | null; awaitingInspection: number; balancesDue: number; earnedSurplus: number; load: number | null };
export const roles = ['buyer', 'leader', 'member'] as const;
export const demos = [
  { role:'buyer', label:'Buyer', email:'buyer@womenova.demo' },
  { role:'leader', label:'SHG Leader', email:'leader@womenova.demo' },
  { role:'member', label:'SHG Member', email:'member@womenova.demo' },
  { role:'member', label:'Unaffiliated member', email:'applicant@womenova.demo' },
] as const;
export const defaultSkills = ['Cutting', 'Stitching', 'Finishing', 'Packing', 'Printing', 'Weaving', 'Candle making', 'Quality checking'];
/** An Indian mobile number as +91XXXXXXXXXX. Accepts 10 digits with or without +91, spaces or dashes. */
export function indianMobile(value: string) {
  const digits = /^(?:\+?91)?([6-9]\d{9})$/.exec(value.replace(/[\s\p{Pd}]/gu, ''))?.[1];
  return digits && '+91' + digits;
}
export const indiaDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit' }).format(d);
/** A date as people read it, such as 13 Jan 2027. */
export const dayLabel = (date: string, language: Language = 'en') => new Date(date).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN', { timeZone:'Asia/Kolkata', day:'numeric', month:'short', year:'numeric' });
export function inDays(date: string, days: number) {
  const day = new Date(date + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}
const one: Record<string, string> = { units: 'unit', things: 'thing', orders: 'order', days: 'day', hours: 'hour', 'open hours': 'open hour', people: 'person', 'इकाइयाँ': 'इकाई', 'इकाइयों': 'इकाई', 'लोगों': 'व्यक्ति', 'बातों': 'बात' };
/** Sentences are written for many; this corrects them for one, as in “1 unit”. */
export const singular = (text: string) => text.replace(/(^|[^\d.,/])1 (units|things|orders|days|hours|open hours|people|इकाइयाँ|इकाइयों|लोगों|बातों)/g, (_all, before: string, word: string) => before + '1 ' + one[word]);
export function money(value: number, language: Language = 'en') {
  return new Intl.NumberFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: value % 100 ? 2 : 0,
  }).format(value / 100);
}
