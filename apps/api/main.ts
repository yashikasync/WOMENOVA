import { dirname, resolve } from 'node:path';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import { createStore } from './store.ts';
import type { Store } from './store.ts';
import { geminiReady, geminiStatus, missingKey } from './ai/gemini.ts';
import { assistant, assistantBody, brief, briefBody } from './ai/orchestrator.ts';
import { actionBody, cost, count, day, groupBody, key, loginBody, materialBody, orderBody, productBody, profileBody, registerBody, text, zero } from './contracts.ts';
import { digest, encodePassword, safeEquals, token, verifiesPassword } from './crypto.ts';
import { checkout, failureBody, paymentConfig, processRefund, proofBody, reconcile, reportFailure, sweep, verify, webhook } from './payments.ts';
import { catalog, closed, equipmentBookings, event, heldQuote, id, inventory, log, now, orderFor, ownGroup, price, Problem, profile, publicGroup, quoteOf, requireThat, reservedCapital, simulate, tell, weightedUnitCost } from './rules.ts';
import { findListings, groupProfile, orderView, workspace } from './views.ts';
import { mutateOrder } from './workflow.ts';
import { indiaDay, inDays, paces } from '../../packages/shared/model.ts';
import type { AiRun, Group, Pace, Profile, State } from '../../packages/shared/model.ts';

const sessionLength = 7*86400000;
const fallbackPassword = encodePassword(token());
const appOrigin = () => process.env.APP_ORIGIN ?? process.env.RENDER_EXTERNAL_URL; const secure = () => appOrigin()?.startsWith('https:')??false;
const loopbackHosts=['localhost','127.0.0.1','[::1]'];
function writeOrigins() {
  const configured=appOrigin();
  const primary=new URL(configured??'http://localhost:'+(process.env.PORT??4173));
  const allowed=new Set([primary.origin]);
  if(primary.protocol==='http:'&&loopbackHosts.includes(primary.hostname)) {
    for(const host of loopbackHosts) {
      allowed.add(new URL('http://'+host+(primary.port?':'+primary.port:'')).origin);
      if(!configured) allowed.add('http://'+host+':5173');
    }
  }
  return allowed;
}
const cookie = () => secure()?'__Host-womenova':'womenova';
const cookieOpts = () => ({httpOnly:true,sameSite:'lax' as const,secure:secure(),path:'/'});
const actorFrom = (s:State,request:express.Request, optional=false) => {
  const raw=request.get('Cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookie()+'='))?.split('=')[1];
  const session = raw && s.sessions.find(x=>x.hash===digest(raw)&&x.expires>Date.now());
  const user = session && s.users.find(x=>x.id===session.userId);
  if(!user&&!optional) throw new Problem(401,'Sign in to continue.');
  return user?profile(user):undefined;
};
function startSession(s:State, userId:string) {
  const secret=token();
  s.sessions=s.sessions.filter(x=>x.expires>Date.now());
  s.sessions.push({hash:digest(secret),userId,expires:Date.now()+sessionLength});
  return secret;
}
const access=(s:State,r:express.Request)=>actorFrom(s,r)!;
const limited=(max:number)=>rateLimit({windowMs:60000,limit:max,standardHeaders:'draft-7',legacyHeaders:false,
  handler:(_q,r)=>r.status(429).json({error:'Too many requests. Please wait a minute.'})});
const joinCode=()=>token().slice(0,8).toUpperCase();
const normalize=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const link='/workspace/group';

export function buildApp(store:Store, opts:{demo:boolean; static?:boolean; previewToken?:string}) {
  const app=express();
  const allowedWriteOrigins=writeOrigins();
  app.set('trust proxy',secure()?1:false);
  app.disable('x-powered-by');
  app.use(helmet({contentSecurityPolicy:{directives:{scriptSrc:["'self'",'https://checkout.razorpay.com'],
    frameSrc:['https://*.razorpay.com'],connectSrc:["'self'",'https://*.razorpay.com'],imgSrc:["'self'",'data:','https://*.razorpay.com'],
    upgradeInsecureRequests:secure()?[]:null}},crossOriginEmbedderPolicy:false,
    crossOriginOpenerPolicy:{policy:'same-origin-allow-popups'}})); // Razorpay opens the bank page in a popup and needs to hear back from it
  if(opts.previewToken) {
    const expected=digest('womenova:'+opts.previewToken);
    app.use((q,r,next)=>{
      if((q.method==='GET'&&q.path==='/api/v1/health')||(q.method==='POST'&&q.path==='/api/v1/webhooks/razorpay')){next();return}
      const encoded=/^Basic\s+([\w+/=]+)$/i.exec(q.get('Authorization')??'')?.[1];
      if(encoded&&safeEquals(digest(Buffer.from(encoded,'base64').toString('utf8')),expected)){next();return}
      r.set('WWW-Authenticate','Basic realm="Womenova protected preview"').set('Cache-Control','no-store').status(401).send('Womenova preview credentials required.');
    });
  }
  const api=express.Router();
  app.use('/api/v1',api);
  api.use((_req,res,next)=>{res.set('Cache-Control','no-store');next()});
  api.get('/health',async(_q,r)=>{await store.read(()=>true);r.json({status:'ok',demo:opts.demo,adapter:paymentConfig(),gemini:geminiReady()?'configured':'not_configured'})});
  api.post('/webhooks/razorpay',limited(240),express.raw({type:'application/json',limit:'100kb'}),async(q,r)=>{
    await store.write(s=>webhook(s,q.body,q.get('x-razorpay-signature')??'',q.get('x-razorpay-event-id')??''));r.json({ok:true});
  });
  api.use(express.json({limit:'32kb'}));
  api.use((q,r,next)=>{
    if(!['GET','HEAD','OPTIONS'].includes(q.method)) {
      const origin=q.get('Origin');
      if((origin&&!allowedWriteOrigins.has(origin))||q.get('Sec-Fetch-Site')==='cross-site') {
        r.status(403).json({error:'Open Womenova at its registered address and try again.'}); return;
      }
      const image=q.path==='/catalog/images'&&q.is(['image/jpeg','image/png','image/webp']);
      if(!image&&!q.is('application/json')) {
        r.status(415).json({error:'Send this request as JSON.'}); return;
      }
    }
    next();
  });
  api.get('/catalog',(async(q,r)=>{
    const filter=z.object({q:z.string().max(180).default(''),category:z.string().max(100).default(''),location:z.string().max(100).default(''),max:z.coerce.number().min(0).max(10000000).default(0)}).parse(q.query);
    r.json(await store.read(s=>{
      requireThat(access(s,q).role==='buyer','Buyer access required.',403);
      const products=catalog(s);
      return {groups:s.groups.map(publicGroup),categories:[...new Set(products.map(p=>p.category))].sort(),products:products.filter(p=>
        (!filter.q||[p.name,p.description,p.group.name,p.category].join(' ').toLowerCase().includes(filter.q.toLowerCase()))&&
        (!filter.category||p.category===filter.category)&&(!filter.location||p.group.location.toLowerCase().includes(filter.location.toLowerCase()))&&(!filter.max||p.price<=filter.max*100))};
    }));
  }));
  api.post('/auth/register',limited(12),async(q,r)=>{
    const data=registerBody.parse(q.body);
    const password=encodePassword(data.password);
    const response=await store.write(s=>{
      requireThat(!s.users.some(u=>u.email===data.email),'This email is already registered.');
      requireThat(!data.email.endsWith('@womenova.demo'),'This email suffix is reserved for the demo.',400);
      const user={...profileBody.parse(data),id:id(),email:data.email,role:data.role,password,fictional:opts.demo} as Profile & {password:string};
      if(data.role==='leader') {
        requireThat(data.declaration&&data.groupName&&data.location&&data.category&&data.description,'Complete the group declaration and group details.',400);
        const duplicate=s.groups.some(g=>(normalize(g.name)===normalize(data.groupName)&&normalize(g.location)===normalize(data.location))||
          (!!data.affiliation&&normalize(data.affiliation)===normalize(g.affiliation)));
        const group:Group={id:id(),leaderId:user.id,name:data.groupName,location:data.location,category:data.category,
          description:data.description,joinCode:joinCode(),open:true,requiredSkills:[],capital:0,equipment:[],affiliation:data.affiliation,
          declaredMembers:data.declaredMembers,duplicate,fictional:opts.demo,qcDelegates:[],verified:{}};
        user.groupId=group.id;s.groups.push(group);log(s,user.id,'Group self-declared',duplicate?'Possible duplicate; review details.':'Demo declaration',group.id);
      }
      s.users.push(user);log(s,user.id,'Account created',user.role,user.groupId);
      return {token:startSession(s,user.id),user:profile(user)};
    });
    r.cookie(cookie(),response.token,{...cookieOpts(),maxAge:sessionLength}).status(201).json(response.user);
  });
  api.post('/auth/login',limited(40),async(q,r)=>{
    const data=loginBody.parse(q.body);
    const saved=await store.read(s=>s.users.find(u=>u.email===data.email));
    requireThat(verifiesPassword(data.password,saved?.password??fallbackPassword)&&saved,'Email or password is incorrect.',401);
    const result=await store.write(s=>{
      requireThat(s.users.find(u=>u.id===saved.id)?.password===saved.password,'Sign in again with your updated password.',401);
      return startSession(s,saved.id);
    });
    r.cookie(cookie(),result,{...cookieOpts(),maxAge:sessionLength}).json(profile(saved));
  });
  api.get('/auth/me',async(q,r)=>r.json((await store.read(s=>actorFrom(s,q,true)))??null));
  api.post('/auth/logout',async(q,r)=>{
    const current=q.get('Cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookie()+'='))?.split('=')[1];
    if(current) await store.write(s=>{s.sessions=s.sessions.filter(x=>x.hash!==digest(current))});
    r.clearCookie(cookie(),cookieOpts()).json({ok:true});
  });
  api.post('/auth/recovery-key',limited(12),async(q,r)=>r.json(await store.write(s=>{
    const actor=access(s,q), raw=token();
    requireThat(!actor.email.endsWith('@womenova.demo'),'Recovery keys are for individually registered accounts.',403);
    s.recovery=s.recovery.filter(x=>x.userId!==actor.id);
    s.recovery.push({hash:digest(raw),userId:actor.id,expires:Date.now()+90*86400000});
    return {key:raw};
  })));
  api.post('/auth/recover',limited(12),async(q,r)=>{
    const data=z.object({key:z.string().length(43),password:z.string().min(10).max(128)}).parse(q.body);
    await store.write(s=>{
      const row=s.recovery.find(r=>r.hash===digest(data.key)&&r.expires>Date.now());
      requireThat(row,'Recovery key invalid or expired.',400);
      s.users.find(u=>u.id===row.userId)!.password=encodePassword(data.password);
      s.sessions=s.sessions.filter(x=>x.userId!==row.userId);
      s.recovery=s.recovery.filter(x=>x.userId!==row.userId);
    });r.json({ok:true});
  });
  api.get('/workspace',async(q,r)=>r.json(await store.read(s=>workspace(s,access(s,q)))));
  api.post('/profile',async(q,r)=>{
    const values=profileBody.parse(q.body);
    r.json(await store.write(s=>{
      const actor=access(s,q);
      const user=s.users.find(u=>u.id===actor.id)!;
      if(user.role==='member'&&user.groupId) {
        const group=s.groups.find(g=>g.id===user.groupId)!;
        group.verified[user.id]=(group.verified[user.id]??[]).filter(v=>values.skills.includes(v));
      }
      Object.assign(user,values);log(s,user.id,'Profile updated','',user.groupId);
      return profile(user);
    }));
  });
  api.post('/profile/availability',async(q,r)=>{
    const data=profileBody.pick({hours:true,days:true}).parse(q.body);
    r.json(await store.write(s=>{
      const user=s.users.find(u=>u.id===access(s,q).id)!;
      requireThat(user.role==='member','Member access required.',403);
      Object.assign(user,data);log(s,user.id,'Availability updated',data.hours+' h · '+data.days.length+' days',user.groupId);
      return profile(user);
    }));
  });
  api.post('/profile/addresses',async(q,r)=>{
    const data=z.discriminatedUnion('action',[z.object({action:z.literal('save'),id:key.optional(),label:text.min(1).max(40),text:text.min(5)}),z.object({action:z.literal('remove'),id:key})]).parse(q.body);
    r.json(await store.write(s=>{
      const user=s.users.find(u=>u.id===access(s,q).id)!, list=user.addresses??=[];
      requireThat(user.role==='buyer','Buyer access required.',403);
      if(data.action==='remove') user.addresses=list.filter(a=>a.id!==data.id);
      else {
        const old=list.find(a=>a.id===data.id);
        requireThat(!data.id||old,'Address not found.',404);
        requireThat(old||list.length<10,'You can save up to 10 addresses.');
        if(old) Object.assign(old,{label:data.label,text:data.text}); else list.push({id:id(),label:data.label,text:data.text});
      }
      return profile(user);
    }));
  });
  api.post('/profile/language',async(q,r)=>{
    const { language }=z.object({language:z.enum(['en','hi'])}).parse(q.body);
    r.json(await store.write(s=>{
      const actor=access(s,q), user=s.users.find(u=>u.id===actor.id)!;
      user.language=language;
      return {language};
    }));
  });
  api.post('/groups/profile',async(q,r)=>{const data=groupBody.parse(q.body);r.json(await store.write(s=>{
    const actor=access(s,q),group=ownGroup(s,actor);
    requireThat(data.capital>=reservedCapital(s,group.id),'Working capital cannot be reduced below active quote commitments.');
    const declared=new Map(Object.entries(data.equipmentCapacity??group.equipmentCapacity??{}));
    requireThat(!data.equipmentCapacity||[...declared.keys()].every(name=>data.equipment.includes(name)),'Equipment capacity names must match the equipment list.');
    const orders=s.orders.filter(o=>o.groupId===group.id&&heldQuote(o));
    const limits=Object.fromEntries(data.equipment.filter(name=>data.equipmentCapacity||declared.has(name)).map(name=>[name,declared.get(name)??1]));
    const today=indiaDay();
    const ends=orders.flatMap(o=>(o.tasks.length?o.tasks:o.invitations.filter(i=>heldQuote(o)?.invitations.includes(i.id))).map(work=>work.end));
    const last=ends.reduce((latest,end)=>end>latest?end:latest,today);
    for(const equipment of group.equipment){
      const limit=data.equipment.includes(equipment)?limits[equipment]??Infinity:0;
      for(let date=today;date<=last;date=inDays(date,1)) {
        requireThat(equipmentBookings(orders,equipment,date)<=limit,'Equipment capacity cannot be reduced below active work commitments.');
      }
    }
    Object.assign(group,{...data,equipmentCapacity:limits});
    log(s,actor.id,'Group profile updated','',group.id);return group;
  }))});
  api.post('/groups/new-code',async(q,r)=>r.json(await store.write(s=>{
    const actor=access(s,q),g=ownGroup(s,actor);g.joinCode=joinCode();log(s,actor.id,'Join code rotated','',g.id);return {joinCode:g.joinCode};
  })));
  api.post('/groups/apply',limited(24),async(q,r)=>{
    const data=z.object({groupId:key.optional(),code:text.max(30).optional(),message:text}).parse(q.body);
    r.status(201).json(await store.write(s=>{
      const actor=access(s,q);
      requireThat(actor.role==='member'&&!actor.groupId,'Only unaffiliated members can apply.',403);
      const group=s.groups.find(g=>data.code ? g.joinCode===data.code.toUpperCase():g.id===data.groupId&&g.open);
      requireThat(group,'Group or join code was not found.',404);
      requireThat(!s.applications.some(a=>a.groupId===group.id&&a.memberId===actor.id&&a.status==='pending'),'A pending application already exists.');
      const app={id:id(),groupId:group.id,memberId:actor.id,status:'pending' as const,created:now(),message:data.message};
      s.applications.push(app);tell(s,group.leaderId,'New membership request',link);log(s,actor.id,'Membership requested','',group.id);
      return app;
    }));
  });
  api.post('/groups/applications/:id',async(q,r)=>{
    const data=z.object({decision:z.enum(['approved','declined','withdrawn']),reason:text}).parse(q.body);
    r.json(await store.write(s=>{
      const actor=access(s,q),item=s.applications.find(a=>a.id===String(q.params.id));
      requireThat(item&&item.status==='pending','Pending application not found.',404);
      if(data.decision==='withdrawn') requireThat(actor.role==='member'&&item.memberId===actor.id,'Application not found.',404);
      else requireThat(ownGroup(s,actor).id===item.groupId,'Application not found.',404);
      if(data.decision==='approved') {
        const member=s.users.find(u=>u.id===item.memberId)!;
        requireThat(!member.groupId,'This member already joined a group.');
        member.groupId=item.groupId;
        for(const other of s.applications.filter(x=>x.memberId===member.id&&x.id!==item.id&&x.status==='pending')){
          other.status='closed';other.reason='Another group approved the membership.';
        }
      }
      item.status=data.decision;item.reason=data.reason;
      tell(s,item.memberId,'Membership application '+data.decision,link);log(s,actor.id,'Application '+data.decision,'',item.groupId);
      return item;
    }));
  });
  api.post('/groups/members/:id',async(q,r)=>{
    const data=z.object({skills:z.array(text.max(50)).max(20),qc:z.boolean(),pace:z.record(text.max(50),z.number().int().refine(v=>(paces as readonly number[]).includes(v))).optional()}).parse(q.body);
    r.json(await store.write(s=>{
      const actor=access(s,q),g=ownGroup(s,actor),member=s.users.find(u=>u.id===q.params.id&&u.groupId===g.id&&u.role==='member');
      requireThat(member,'Member not found.',404);
      requireThat(data.skills.every(x=>member.skills.includes(x)),'Verify only skills in the member profile.');
      g.verified[member.id]=data.skills;
      if(data.pace) (g.pace??={})[member.id]=Object.fromEntries(Object.entries(data.pace).filter(([skill])=>data.skills.includes(skill))) as Record<string,Pace>;
      g.qcDelegates=g.qcDelegates.filter(id=>id!==member.id);
      if(data.qc) g.qcDelegates.push(member.id);
      log(s,actor.id,'Member skills and delegation verified',member.id,g.id);return {ok:true};
    }));
  });
  const endMembership=(s:State,memberId:string,by:string,detail:string)=>{
    const actor=s.users.find(u=>u.id===memberId)!, g=s.groups.find(g=>g.id===actor.groupId)!;
    requireThat(!s.orders.some(o=>o.groupId===g.id&&!['declined','cancelled'].includes(o.status)&&(
      o.invitations.some(x=>x.memberId===actor.id&&x.state==='accepted'&&o.status!=='completed')||
      o.contributions.some(x=>x.memberId===actor.id)&&o.payouts.at(-1)?.state!=='paid')), 'Complete active commitments and payout reviews before leaving.');
    for(const o of s.orders.filter(o=>o.groupId===g.id&&!closed(o))) for(const i of o.invitations) if(i.memberId===actor.id&&['pending','counter'].includes(i.state)) i.state='withdrawn';
    delete actor.groupId;delete g.verified[actor.id];delete g.pace?.[actor.id];
    g.qcDelegates=g.qcDelegates.filter(x=>x!==actor.id);
    log(s,by,'Membership ended',detail,g.id);
  };
  api.post('/groups/leave',async(q,r)=>r.json(await store.write(s=>{
    const actor=access(s,q);
    requireThat(actor.role==='member'&&actor.groupId,'No active membership.',403);
    const leader=s.groups.find(g=>g.id===actor.groupId)!.leaderId;
    endMembership(s,actor.id,actor.id,'Member requested exit.');
    tell(s,leader,'A member left the group',link);return {ok:true};
  })));
  api.post('/groups/members/:id/remove',async(q,r)=>{
    const {reason}=z.object({reason:text.min(1)}).parse(q.body);
    r.json(await store.write(s=>{
      const actor=access(s,q),g=ownGroup(s,actor),member=s.users.find(u=>u.id===q.params.id&&u.groupId===g.id&&u.role==='member');
      requireThat(member,'Member not found.',404);
      endMembership(s,member.id,actor.id,member.name+' · '+reason);
      tell(s,member.id,'Your group membership has ended',link);return {ok:true};
    }));
  });
  api.get('/groups/:id/profile',async(q,r)=>r.json(await store.read(s=>{
    const actor=access(s,q), found=groupProfile(s,String(q.params.id));
    requireThat(found&&(actor.role==='buyer'||!actor.groupId||actor.groupId===found.group.id),'Group not found.',404);
    return found;
  })));
  api.post('/catalog/images',limited(20),express.raw({type:['image/jpeg','image/png','image/webp'],limit:'1mb'}),async(q,r)=>{
    const bytes:unknown=q.body, group=await store.read(s=>ownGroup(s,access(s,q)).id);
    requireThat(Buffer.isBuffer(bytes)&&bytes.length>100,'Choose a JPEG, PNG or WebP photo.',400);
    const kind=bytes.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff]))?'image/jpeg':bytes.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))?'image/png'
      :bytes.toString('latin1',0,4)==='RIFF'&&bytes.toString('latin1',8,12)==='WEBP'?'image/webp':undefined;
    requireThat(kind,'Choose a JPEG, PNG or WebP photo.',400);
    const image={id:id(),groupId:group,mime:kind,bytes:new Uint8Array(bytes)};
    await store.saveImage(image);
    r.status(201).json({image:'/api/v1/images/'+image.id});
  });
  api.get('/images/:id',async(q,r)=>{
    await store.read(s=>access(s,q));
    const image=await store.image(String(q.params.id));
    requireThat(image,'Photo not found.',404);
    r.set({'Content-Type':image.mime,'Cache-Control':'private, max-age=86400','Content-Security-Policy':"default-src 'none'"}).send(Buffer.from(image.bytes));
  });
  api.post('/catalog/products',async(q,r)=>{
    const data=productBody.parse(q.body);
    r.json(await store.write(s=>{
      const actor=access(s,q),g=ownGroup(s,actor);
      requireThat(new Set(data.materials.map(m=>m.materialId)).size===data.materials.length&&data.materials.every(m=>s.materials.some(x=>x.id===m.materialId&&x.groupId===g.id)),'Choose unique materials owned by this group.');
      const item=data.id?s.products.find(p=>p.id===data.id&&p.groupId===g.id):undefined;
      requireThat(!data.id||item,'Product not found.',404);
      requireThat(new Set(data.stages.map(x=>x.name.toLowerCase())).size===data.stages.length,'Give every production stage a different name.',400);
      const value={...data,id:item?.id??id(),groupId:g.id};
      if(item) Object.assign(item,value);else s.products.push(value);
      log(s,actor.id,'Catalog product saved',value.name,g.id);return value;
    }));
  });
  api.post('/inventory/materials',async(q,r)=>{
    const data=materialBody.parse(q.body);
    r.json(await store.write(s=>{
      const actor=access(s,q),g=ownGroup(s,actor),item=s.materials.find(m=>m.id===data.id&&m.groupId===g.id);
      requireThat(!data.id||item,'Material not found.',404);
      requireThat(!item||data.stock===item.stock,'Use receipts and returns to change stock.');
      const value={...data,id:item?.id??id(),groupId:g.id};
      if(item) Object.assign(item,value);else s.materials.push(value);
      log(s,actor.id,'Material saved',data.name,g.id);return value;
    }));
  });
  api.post('/inventory/movement',async(q,r)=>{
    const data=z.object({materialId:key,quantity:count,note:text,kind:z.enum(['receipt','planned']),expected:day.optional(),procurementId:key.optional(),unitCost:cost.optional()}).parse(q.body);
    r.json(await store.write(s=>{
      const actor=access(s,q),g=ownGroup(s,actor),item=s.materials.find(m=>m.id===data.materialId&&m.groupId===g.id);
      requireThat(item,'Material not found.',404);
      if(data.kind==='planned') requireThat(data.expected&&data.expected>=indiaDay(),'Record a confirmed future delivery date.',400);
      const unitCost=data.unitCost??item.price;
      if(data.kind==='receipt') {
        if(data.procurementId) {
          const planned=s.movements.find(m=>m.id===data.procurementId&&m.groupId===g.id&&m.materialId===item.id&&m.kind==='planned');
          requireThat(planned,'Choose procurement for the same material.',404);
          const received=s.movements.filter(m=>m.procurementId===planned.id&&m.kind==='receipt').reduce((n,m)=>n+m.quantity,0);
          requireThat(received+data.quantity<=planned.quantity,'Receipts exceed confirmed procurement.');
        }
        item.price=weightedUnitCost(item.stock,item.price,data.quantity,unitCost);
        item.stock+=data.quantity;
      }
      const move={...data,unitCost,id:id(),groupId:g.id,time:now()};s.movements.push(move);
      log(s,actor.id,'Material '+data.kind,item.name+' · '+data.quantity,g.id);return move;
    }));
  });
  api.post('/orders',async(q,r)=>{
    const data=orderBody.parse(q.body);
    const result=await store.write(s=>{
      const actor=access(s,q), product=s.products.find(p=>p.id===data.productId&&p.published);
      requireThat(actor.role==='buyer','Buyer access required.',403);
      requireThat(product&&data.quantity>=product.minimum&&data.date>indiaDay(),'Check the listing minimum and choose a future delivery date.',400);
      const value={...data,id:id(),buyerId:actor.id,groupId:product.groupId,product:structuredClone(product),created:now(),
        status:'requested' as const,invitations:[],quotes:[],payments:[],refunds:[],tasks:[],batches:[],contributions:[],payouts:[],expenses:[],timeline:[],materialIssued:{},revenue:0};
      s.orders.push(value);event(s,value,actor.id,'Request received','',s.groups.find(g=>g.id===product.groupId)!.leaderId);
      return {id:value.id};
    });r.status(201).json(result);
  });
  api.get('/orders/:id',async(q,r)=>r.json(await store.read(s=>orderView(s,access(s,q),String(q.params.id)))));
  api.post('/orders/:id/action',async(q,r)=>{
    const data=actionBody.parse(q.body), orderId=String(q.params.id);
    // An open Razorpay checkout may already be paid, so ask the gateway before closing the order.
    if(data.action==='close'&&await store.read(s=>orderFor(s,access(s,q),orderId).payments.some(p=>p.externalOrder&&!p.paid))) await reconcile(store,at(q));
    r.json(await store.write(s=>mutateOrder(s,access(s,q),String(q.params.id),data)));
  });
  api.post('/orders/:id/estimate',async(q,r)=>{
    const data=z.object({base:cost,margin:zero.max(90)}).parse(q.body);
    r.json(await store.read(s=>{
      const actor=access(s,q);ownGroup(s,actor);
      const o=orderFor(s,actor,String(q.params.id));
      return {cost:price(s,o,data.base,data.margin)};
    }));
  });
  api.post('/orders/:id/simulate',async(q,r)=>{
    const data=z.object({quantity:count.optional(),absent:key.optional(),delay:zero.max(30).optional()}).parse(q.body);
    r.json(await store.read(s=>{
      const actor=access(s,q);ownGroup(s,actor);
      const o=orderFor(s,actor,String(q.params.id)), unit=(quoteOf(o)?.cost.base??o.product.price*o.quantity)/o.quantity;
      const amount=(quantity:number)=>price(s,{...o,quantity},Math.round(unit*quantity));
      return {...simulate(s,o,data),cost:{current:amount(o.quantity),proposed:amount(data.quantity??o.quantity)}};
    }));
  });
  const at=(q:express.Request)=>(s:State)=>{const actor=access(s,q);requireThat(actor.role!=='member','Scope denied.',403);return {actor,order:orderFor(s,actor,String(q.params.id))}};
  const asBuyer=(q:express.Request)=>(s:State)=>{requireThat(access(s,q).role==='buyer','Buyer access required.',403);return at(q)(s)};
  const asLeader=(q:express.Request)=>(s:State)=>{ownGroup(s,access(s,q));return at(q)(s)};
  api.post('/orders/:id/checkout',limited(30),async(q,r)=>r.json(await checkout(store,asBuyer(q))));
  api.post('/orders/:id/payment-failed',limited(30),async(q,r)=>r.json(await reportFailure(store,asBuyer(q),failureBody.parse(q.body))));
  api.post('/orders/:id/verify',limited(30),async(q,r)=>{
    r.json(await verify(store,asBuyer(q),proofBody.parse(q.body)));
  });
  api.post('/orders/:id/reconcile',limited(25),async(q,r)=>{
    r.json(await reconcile(store,at(q)));
  });
  api.post('/orders/:id/refunds/process',limited(20),async(q,r)=>{
    const data=z.object({refundId:key}).parse(q.body);
    r.json(await processRefund(store,asLeader(q),data.refundId));
  });
  api.post('/notifications/read',async(q,r)=>{
    await store.write(s=>{const actor=access(s,q);s.notifications.filter(n=>n.to===actor.id).forEach(n=>{n.read=true})});r.json({ok:true});
  });
  // Makes one real, very small Gemini request, so it is limited and only for signed-in people.
  api.get('/ai/status',limited(6),async(q,r)=>{await store.read(s=>access(s,q));r.json(await geminiStatus())});
  api.post('/assistant',limited(22),async(q,r)=>{
    const data=assistantBody.parse(q.body);
    const audience=await store.read(s=>({s,actor:access(s,q)}));
    const {run,...answer}=await assistant(audience.s,audience.actor,data);
    await keepRun(run);r.json(answer);
  });
  // Which tools ran and whether Gemini answered. Questions and answers are not stored.
  const keepRun=(run:AiRun)=>store.write(s=>{s.aiRuns.push(run)});
  api.post('/brief',limited(30),async(q,r)=>{
    const data=briefBody.parse(q.body), audience=await store.read(s=>({s,actor:access(s,q)}));
    const {run,...answer}=await brief(audience.s,audience.actor,data);
    if(run.reason!=='not_configured') await keepRun(run);
    r.json(answer);
  });
  api.get('/discovery',async(q,r)=>{
    const data=z.object({q:text.default(''),quantity:z.coerce.number().int().min(0).max(10000).default(0)}).parse(q.query);
    r.json(await store.read(s=>{
      requireThat(access(s,q).role==='buyer','Buyer access required.',403);
      return findListings(s,data.q,data.quantity);
    }));
  });
  api.use((_q,r)=>r.status(404).json({error:'API route not found.'}));
  if(opts.static&&existsSync(resolve('dist/index.html'))) {
    app.use(express.static(resolve('dist'),{index:false,maxAge:'1h'}));
    app.get('/{*fallback}',(_q,r)=>{r.set('Cache-Control','no-cache').sendFile(resolve('dist/index.html'))});
  }
  app.use((e:unknown,_q:express.Request,r:express.Response,_next:express.NextFunction)=>{
    if(e instanceof z.ZodError){
      const fields=[...new Set(e.issues.map(issue=>String(issue.path[0]??'')))].filter(Boolean);
      r.status(400).json({error:'Some details are missing or not valid. Check the form and try again.',fields});return;
    }
    if(e instanceof Problem){r.status(e.status).json({error:e.message});return}
    const code=e&&typeof e==='object'&&'code' in e?String(e.code):'';
    if(['23505','23514','23503'].includes(code)){console.error('Database rule stopped a change',code);r.status(409).json({error:'This change conflicts with saved records. Refresh the page and try again.'});return}
    if(e&&typeof e==='object'&&'type' in e&&e.type==='entity.too.large'){r.status(413).json({error:'This file or request is too large. Photos can be up to 1 MB.'});return}
    if(e instanceof SyntaxError){r.status(400).json({error:'Malformed JSON.'});return}
    console.error('Request failed',e instanceof Error?e.name:'Unknown');
    r.status(500).json({error:'The server could not complete the request.'});
  });
  return app;
}

/** The local database supports one server at a time. A second one would damage its files. */
async function claim(path:string) {
  await mkdir(dirname(path),{recursive:true});
  const file=path+'.lock';
  if(existsSync(file)) {
    const owner=Number(readFileSync(file,'utf8'));
    let running=false;
    try {running=owner>0&&process.kill(owner,0)} catch(error) {running=(error as {code?:string}).code==='EPERM'}
    if(running&&owner!==process.pid) throw new Error('Womenova is already running (process '+owner+'). Stop it before starting again.');
  }
  writeFileSync(file,String(process.pid));
  process.on('exit',()=>rmSync(file,{force:true}));
}

if(process.argv[1]?.endsWith('main.ts')) {
  const demo=process.env.DEMO_MODE!=='false';
  requireThat(demo,'WOMENOVA runs only as a fictional test deployment.',500);
  requireThat(!secure()||process.env.DATABASE_URL,'A public deployment requires PostgreSQL.',500);
  const adapter=paymentConfig();
  if(process.env.RENDER==='true') requireThat(adapter==='razorpay_test'&&process.env.GEMINI_API_KEY,'Render requires Razorpay Test Mode and Gemini configuration.',500);
  const previewToken=process.env.WOMENOVA_PREVIEW_TOKEN;
  if(process.env.RENDER==='true'&&process.env.WOMENOVA_PUBLIC_RELEASE!=='true'){
    requireThat(previewToken,'Set a protected preview passphrase before deploying to Render.',500);
  }
  requireThat(!previewToken||previewToken.length>=24,'Use a preview passphrase of at least 24 characters.',500);
  const path=process.env.DATABASE_URL?undefined:resolve(process.env.LOCAL_DB_PATH??'.data/postgres');
  if(path) await claim(path);
  const store=await createStore({url:process.env.DATABASE_URL,path,seedDemo:process.env.DEMO_SEED==='false'?false:'full'});
  const port=Number(process.env.PORT??4173);
  const host=process.env.APP_HOST??(secure()?'0.0.0.0':'127.0.0.1');
  if(adapter==='razorpay_test') setInterval(()=>void sweep(store).catch(()=>console.error('Payment check failed')),60000).unref();
  const listener=buildApp(store,{demo,static:true,previewToken}).listen(port,host,()=>console.log('Womenova is running at '+(appOrigin()??'http://localhost:'+port)+' ('+(adapter==='mock'?'simulated payments':'Razorpay Test Mode')+', '+(geminiReady()?'Gemini key found':'Gemini not configured')+'). Press Ctrl+C to stop.'));
  if(!geminiReady()) console.error('Gemini is off, so answers are calculated from records. '+missingKey);
  let stopping=false;
  const stop=()=>{
    if(stopping)return;stopping=true;
    listener.close(()=>{void store.close().then(()=>process.exit(0))});listener.closeIdleConnections();
  };
  process.on('SIGINT',stop);process.on('SIGTERM',stop);
}
