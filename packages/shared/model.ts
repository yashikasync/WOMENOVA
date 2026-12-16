export type Role = 'buyer' | 'leader' | 'member';
export type Language = 'en' | 'hi';
export type Profile = {
  id: string; email: string; role: Role; name: string; language: Language; phone: string;
  location: string; skills: string[]; hours: number; days: number[]; experience: string;
  buyerType: 'individual' | 'business'; organization: string; groupId?: string; fictional: boolean;
};
export type User = Profile & { password: string };
export type Group = {
  id: string; leaderId: string; name: string; location: string; description: string; joinCode: string;
  open: boolean; category: string; requiredSkills: string[]; capital: number; equipment: string[];
  equipmentCapacity?: Record<string,number>;
  affiliation: string; declaredMembers: number; duplicate: boolean; fictional: boolean;
  qcDelegates: string[]; verified: Record<string, string[]>;
};
export type PublicGroup = Pick<Group, 'id'|'name'|'location'|'description'|'category'|'open'|'requiredSkills'|'fictional'>;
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
export type Payment = { id: string; quoteId: string; step: Installment; amount: number; adapter: 'mock'|'razorpay_test'; externalOrder?: string; externalPayment?: string; paid?: string; review?: string };
export type Refund = { id: string; reason: string; state: 'requested'|'approved'|'processed'|'submitted'|'declined'; amount?: number; incurred?: number; resolution?: string; externalIds?: string[]; reviewPaymentId?: string; capturedAmount?: number };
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
  created: string; status: 'requested'|'planning'|'inviting'|'quoted'|'accepted'|'production'|'ready'|'dispatched'|'completed'|'declined'|'cancelled';
  invitations: Invitation[]; quotes: Quote[]; payments: Payment[]; refunds: Refund[]; tasks: Task[]; batches: Batch[];
  contributions: Contribution[]; payouts: Payout[]; timeline: Timeline[]; materialIssued: Record<string, number>;
  tracking?: { carrier: string; code: string }; revenue: number;
  deliveryProposals?: { id: string; date: string; reason: string; state: 'pending'|'accepted'|'declined'|'superseded' }[];
};
export type Audit = { id: string; actor: string; groupId?: string; orderId?: string; event: string; time: string; detail: string; correlation: string };
export type Notification = { id: string; to: string; label: string; link: string; time: string; read: boolean };
export type Movement = { id: string; materialId: string; groupId: string; orderId?: string; quantity: number; kind: 'receipt'|'issue'|'return'|'planned'|'consume'; time: string; note: string; expected?: string; procurementId?: string; unitCost?: number };
export type State = {
  users: User[]; groups: Group[]; products: Product[]; materials: Material[]; applications: Application[];
  orders: Order[]; audit: Audit[]; notifications: Notification[]; movements: Movement[];
  sessions: { hash: string; userId: string; expires: number }[];
  recovery: { hash: string; userId: string; expires: number }[];
  sync: { actor: string; key: string }[]; gatewayEvents: string[];
};
export type Candidate = { memberId: string; name: string; stage: number; units: number; rate: number; start: string; end: string; reason: string };
export type AssistantProposal =
  | { action:'progress'; orderId:string; taskId:string; units:number; version:number; blocker:string }
  | { action:'respond'; orderId:string; invitationId:string; response:'accepted'|'declined'; units:number; rate:number; start:string; end:string };
export type Feasibility = {
  phase: 'preliminary'|'confirmed'|'rolling'; feasible: boolean; date: string; bottlenecks: string[];
  candidates: Candidate[]; shortage: { name: string; needed: number; available: number; unit: string }[];
  stages: { name: string; required: number; capacity: number; consented: number; done: number; days: number }[];
  alternativeQuantity: number; timestamp: string;
};
export const roles = ['buyer', 'leader', 'member'] as const;
export const demoPassword = typeof process === 'undefined' ? '' : process.env.WOMENOVA_DEMO_PASSWORD ?? '';
export const demos = [
  { role:'buyer', label:'Buyer', email:'buyer@womenova.demo' },
  { role:'leader', label:'SHG Leader', email:'leader@womenova.demo' },
  { role:'member', label:'SHG Member', email:'member@womenova.demo' },
  { role:'member', label:'Unaffiliated member', email:'applicant@womenova.demo' },
] as const;
export const defaultSkills = ['Cutting', 'Stitching', 'Finishing', 'Packing', 'Printing', 'Weaving', 'Candle making', 'Quality checking'];
export const indiaDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit' }).format(d);
export function inDays(date: string, days: number) {
  const day = new Date(date + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}
export function money(value: number, language: Language = 'en') {
  return new Intl.NumberFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: value % 100 ? 2 : 0,
  }).format(value / 100);
}
