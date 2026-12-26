import { z } from 'zod';
import { expenseCategories, roles } from '../../packages/shared/model.ts';

export const key = z.string().min(1).max(100);
export const text = z.string().trim().max(1000);
const required = text.min(1);
export const day = z.iso.date();
export const count = z.number().int().min(1).max(10000);
export const zero = z.number().int().min(0).max(10000);
export const cost = z.number().int().min(0).max(1000000000);
const skills = z.array(z.string().trim().min(1).max(50)).max(20);
const language = z.enum(['en','hi']);
const details = {
  name:required.max(120), phone:text.max(32), location:text.max(120), skills, hours:z.number().int().min(0).max(12),
  days:z.array(z.number().int().min(0).max(6)).max(7).transform(v=>[...new Set(v)]), experience:text, language,
  buyerType:z.enum(['individual','business']), organization:text.max(120),
};
export const profileBody = z.object(details);
const secret = z.string().length(43), newPassword = z.string().min(10).max(128);
/** `login` is an email address or an Indian mobile number. */
export const forgotBody = z.object({login:required.max(180)});
export const loginBody = forgotBody.extend({password:z.string().min(1).max(128)});
export const resendBody = z.object({request:secret});
export const codeBody = resendBody.extend({code:z.string().transform(x=>x.replace(/\s/g,'')).pipe(z.string().regex(/^\d{6}$/))});
export const resetBody = z.object({ticket:secret,password:newPassword});
export const recoverBody = z.object({key:secret,password:newPassword});
export const registerBody = z.object({
  ...details, email:z.email().max(180).transform(x=>x.toLowerCase()), password:newPassword, role:z.enum(roles),
  groupName:text, category:text, declaredMembers:count, affiliation:text, description:text, declaration:z.boolean(),
});
export const groupBody = z.object({name:required,location:required,description:required,category:required,open:z.boolean(),
  requiredSkills:skills,capital:cost,equipment:skills,equipmentCapacity:z.record(z.string().trim().min(1).max(50),z.number().int().min(1).max(100)).optional(),
  affiliation:text,declaredMembers:count,inviteHours:z.number().int().min(4).max(168).optional(),quoteHours:z.number().int().min(4).max(168).optional()});
export const productBody = z.object({ id:key.optional(), name:required,category:required,description:required,customization:text,specs:text,
  minimum:count,price:cost.min(1),image:z.union([z.enum(['','/images/totes.webp','/images/linen.webp','/images/candles.webp']),z.string().regex(/^\/api\/v1\/images\/[0-9a-f-]{36}$/)]),
  published:z.boolean(),materials:z.array(z.object({materialId:key,quantity:count})).min(1).max(20),
  stages:z.array(z.object({name:required,skill:required,perHour:count,rate:cost,equipment:text})).min(1).max(6),
  checklist:z.array(required).min(1).max(12),supportPerUnit:cost,otherPerUnit:cost });
export const materialBody = z.object({id:key.optional(),name:required,unit:required,price:cost,stock:zero});
export const orderBody = z.object({productId:key,quantity:count,date:day,address:required,custom:text,budget:cost,note:text});
const action = <T extends string,S extends z.ZodRawShape>(name:T, fields:S) => z.object({action:z.literal(name),...fields});
export const actionBody = z.discriminatedUnion('action',[
  action('invite',{}), action('inviteOne',{memberId:key,stage:zero,units:count,start:day,end:day}),
  action('respond',{invitationId:key,response:z.enum(['accepted','declined','counter']),units:count.optional()}),
  action('quote',{base:cost.min(1),terms:required,margin:zero.max(90)}),
  action('accept',{quoteId:key,method:z.enum(['full','advance'])}),action('revise',{message:required}),
  action('changeRequest',{message:required}),action('amendRequest',{quantity:count.optional(),budget:cost.optional(),date:day,address:required,custom:text,note:text}),
  action('close',{reason:required}),action('issue',{materialId:key,quantity:count,note:text}),
  action('returnMaterial',{materialId:key,quantity:count,note:text}),
  action('progress',{taskId:key,units:zero,note:text,blocker:text,version:zero,syncKey:z.uuid()}),
  action('submitRework',{batchId:key,units:count,note:text,syncKey:z.uuid()}),
  action('requestHandoff',{taskId:key,units:count,reason:required}),
  action('inviteReplacement',{taskId:key,memberId:key,units:count,start:day,end:day}),
  action('approveReplacement',{invitationId:key}),
  action('inviteRecovery',{stage:zero,memberId:key,units:count,start:day,end:day}),action('approveRecovery',{invitationId:key}),
  action('inspect',{batchId:key,source:z.enum(['initial','rework']),accepted:zero,rework:zero,rejected:zero,defect:text,checks:z.array(required).max(12)}),
  action('correctInspection',{batchId:key,inspectionId:key,accepted:zero,rework:zero,rejected:zero,defect:text,reason:required}),
  action('collect',{batchId:key,units:count}), action('dispatch',{carrier:required,code:required}), action('recordDelivery',{note:required}),action('delivery',{}),
  action('proposeDelivery',{date:day,reason:required}), action('respondDelivery',{proposalId:key,approve:z.boolean()}),
  action('support',{memberId:key,description:required,units:count,rate:cost.min(1),source:key}),
  action('expense',{category:z.enum(expenseCategories),amount:cost.min(1),note:required}),action('removeExpense',{expenseId:key,reason:required}),
  action('message',{text:required}),
  action('verifyContribution',{contributionId:key}),action('payout',{}),action('vote',{payoutId:key,approve:z.boolean()}),
  action('correctContribution',{contributionId:key,units:count,rate:cost.min(1),reason:required}),
  action('dispute',{payoutId:key,reason:required}),action('resolveDispute',{payoutId:key,memberId:key,note:required}),action('settle',{payoutId:key}),
  action('refundRequest',{reason:required}),action('refundApprove',{refundId:key,amount:cost.min(1),incurred:cost,notes:required}),
  action('refundConsent',{refundId:key,approve:z.boolean()}),
]);
export type OrderAction = z.infer<typeof actionBody>;
