import { indiaDay, inDays } from '../../packages/shared/model.ts';
import type { Group, Material, Order, Product, Profile, State, User } from '../../packages/shared/model.ts';
import { encodePassword, token } from './crypto.ts';
import { addDemoHistory } from './demo.ts';

export const empty = (): State => ({
  users: [], groups: [], products: [], materials: [], applications: [], orders: [], audit: [],
  notifications: [], movements: [], sessions: [], recovery: [], codes: [], sync: [], gatewayEvents: [], aiRuns: [],
});

/** `true` gives the small fixed data set that tests use. `'full'` adds fictional past and current orders. */
export function seed(include?: boolean | 'full'): State {
  const s = empty();
  if (!include) return s;
  const configuredPassword = process.env.WOMENOVA_DEMO_PASSWORD;
  if (configuredPassword && (configuredPassword.length < 10 || configuredPassword.length > 128)) {
    throw new Error('WOMENOVA_DEMO_PASSWORD must contain 10 to 128 characters.');
  }
  const password = encodePassword(configuredPassword || token());
  const add = (id: string, name: string, role: User['role'], fields: Partial<Profile> = {}) => {
    s.users.push({ id, name, role, password, email: id + '@womenova.demo', emailVerified: true, language: 'en', phone: '',
      location: 'Jaipur', skills: [], hours: 6, days: [1,2,3,4,5,6], experience: '',
      buyerType: 'individual', organization: '', fictional: true, ...fields });
  };
  add('buyer','Ananya Mehta','buyer',{ buyerType:'business',organization:'Fictional Event Studio' });
  add('applicant','Nisha Singh','member',{ skills:['Stitching','Packing'] });
  const groups = [
    ['gulmohar','leader','Gulmohar Collective','Jaipur, Rajasthan','Textiles','Stitching','A women-led sewing collective creating thoughtful, customisable everyday goods.'],
    ['sutra','leader-sutra','Sutra Kala Group','Bagru, Rajasthan','Home & Living','Printing','Small-batch, hand-printed textiles inspired by the craft traditions of Bagru.'],
    ['roshni','leader-roshni','Roshni Makers','Lucknow, Uttar Pradesh','Gifts','Candle making','Hand-poured candles and carefully assembled gifts for teams and occasions.'],
  ];
  for (const [id, leaderId, name, location, category, skill, description] of groups) {
    add(leaderId, id === 'gulmohar' ? 'Kavita Sharma' : name + ' Leader', 'leader', {groupId:id, location});
    const group: Group = {
      id, leaderId, name, location, category, joinCode:id.toUpperCase()+'26', open:true,
      requiredSkills:[skill], description, capital:id==='gulmohar'? 3000000:500000,
      equipment: id === 'gulmohar' ? ['Sewing machine'] : [], affiliation:'', declaredMembers:id==='gulmohar'?10:2,
      equipmentCapacity:id==='gulmohar'?{'Sewing machine':10}:{},
      duplicate:false, fictional:true, qcDelegates:[], verified:{},
    };
    s.groups.push(group);
    const names = id==='gulmohar' ? ['Meera','Asha','Pooja','Farida','Rekha','Suman','Leela','Renu','Geeta','Sunita'] : [name+' Member'];
    names.forEach((first, i) => {
      const memberId = id==='gulmohar' ? (i === 0 ? 'member' : 'gul-member-'+(i+1)) : id+'-member';
      const skills = id==='gulmohar' ? ['Stitching','Finishing','Packing','Cutting'] : [skill,'Packing'];
      add(memberId, first+' Devi', 'member', {groupId:id,skills,location});
      group.verified[memberId] = skills;
    });
    const material: Material = { id:'mat-'+id, groupId:id, name:{gulmohar:'Jute panels & handles',sutra:'Cotton blanks',roshni:'Wax, fragrance & tins'}[id] ?? 'Supplies',
      unit:'kit', stock:id==='sutra'?12:1200, price:id==='gulmohar'?4000:6500 };
    s.materials.push(material);
    const preset = {
      gulmohar:['Handcrafted jute totes','Jute totes with reinforced handles and a generous gusset. Custom labels are available for bulk events.','totes',50,10000],
      sutra:['Block-printed table linen','Hand-printed cotton linen with a repeating floral motif and neatly finished edges.','linen',25,19500],
      roshni:['Hand-poured candle gift sets','Warmly scented soy-blend candles in reusable tins, packed as small occasion gifts.','candles',30,22000],
    }[id] as [string,string,string,number,number];
    const product: Product = { id:'prod-'+id,groupId:id,name:preset[0],category,description:preset[1],customization:'Colour and branded labels on request',specs:'Bulk packed with protective wrapping',
      minimum:preset[3],price:preset[4],image:'/images/'+preset[2]+'.webp',published:true,
      materials:[{materialId:material.id,quantity:1}],stages:[{name:id==='gulmohar'?'Sew & finish':'Make & finish',skill,perHour:10,rate:2600,equipment:group.equipment[0]??''}],
      checklist:['Dimensions and finish','Clean and undamaged','Correct design'], supportPerUnit:600, otherPerUnit:800 };
    s.products.push(product);
  }
  const product = s.products[0];
  const created = new Date().toISOString();
  const order: Order = {id:'demo-jute-500',groupId:product.groupId,buyerId:'buyer',productId:product.id,product,quantity:500,date:inDays(indiaDay(),21),
    address:'Fictional Event Studio, Jaipur, Rajasthan',custom:'Natural jute with purple branded labels',budget:5100000, note:'Demo order for 500 pieces.',created,
    status:'requested',invitations:[],quotes:[],payments:[],refunds:[],tasks:[],batches:[],contributions:[],payouts:[],expenses:[],timeline:[{event:'Request received',time:created}],materialIssued:{},revenue:0};
  s.orders.push(order);
  s.notifications.push({id:'demo-seeded-request',to:'leader',label:'Bulk request for 500 jute totes',link:'/workspace/orders/demo-jute-500',read:false,time:created});
  if (include === 'full') addDemoHistory(s);
  return s;
}
