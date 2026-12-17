import { useState } from 'react';
import { indiaDay, money } from '../../../packages/shared/model.ts';
import type { Material, Product } from '../../../packages/shared/model.ts';
import { api, currency, list, num, string } from './api.ts';
import { Area, Badge, Button, Choice, Empty, Field, Form, PageTitle, Panel, Status, useL } from './ui.tsx';
import type { WorkProps } from './workspace.tsx';

export function ManageGroup({data,reload}:WorkProps) {
  const t=useL();
  const l=data.leader;if(!l)return <Empty/>;
  const g=l.group;
  return <><PageTitle name="Members & group" description="Review membership, confirm skills and configure group capacity."/>
    <Panel title={g.name} aside={<Badge>{t(g.duplicate?'Possible duplicate':'Self-declared SHG')}</Badge>}>
      <div className="list-row"><div><strong>Join code</strong><small>{g.joinCode}</small></div><Form submit="Rotate join code" variant="secondary" onSubmit={async()=>{await api('/groups/new-code',{});await reload()}}/></div>
      <Form submit="Save group" onSubmit={async f=>{await api('/groups/profile',{name:string(f,'name'),location:string(f,'location'),category:string(f,'category'),description:string(f,'description'),
        requiredSkills:list(f,'skills'),equipment:list(f,'equipment'),equipmentCapacity:Object.fromEntries(list(f,'equipmentCapacity').map(entry=>{
          const [name,count]=entry.split('=').map(v=>v.trim());
          if(!name||!count||!/^[1-9][0-9]*$/.test(count))throw new Error('Enter equipment capacity as a name and number, such as Sewing machine=2.');
          return [name,Number(count)];
        })),affiliation:string(f,'affiliation'),declaredMembers:num(f,'size'),capital:currency(f,'capital'),open:!!f.get('open')});await reload()}}>
        <div className="form-grid"><Field label="SHG name" name="name" defaultValue={g.name} required/><Field label="Location" name="location" defaultValue={g.location} required/><Field label="Category" name="category" defaultValue={g.category} required/>
        <Field label="Working capital (₹)" name="capital" type="number" step=".01" min="0" defaultValue={g.capital/100} required/><Field label="Required skills, comma-separated" name="skills" defaultValue={g.requiredSkills.join(', ')}/>
        <Field label="Equipment, comma-separated" name="equipment" defaultValue={g.equipment.join(', ')}/>
        <Field label="Equipment slots per day" name="equipmentCapacity" placeholder="Sewing machine=2" defaultValue={Object.entries(g.equipmentCapacity??{}).map(([name,count])=>name+'='+count).join(', ')}/>
        <Field label="Declared members" name="size" type="number" defaultValue={g.declaredMembers} min="1" required/>
        <Field label="Affiliation" name="affiliation" defaultValue={g.affiliation}/></div><Area label="Group description" name="description" defaultValue={g.description} required/><label className="check"><input type="checkbox" name="open" defaultChecked={g.open}/>List as open to applications</label>
      </Form></Panel>
    <Panel title="Membership applications">{l.applications.length?l.applications.map(a=><details className="record" key={a.id} open={a.status==='pending'}><summary>{a.applicant.name} <Status value={a.status}/></summary><p>{a.applicant.skills.join(', ')||'Skills not listed'} · {a.applicant.hours} hours/day</p><p>{a.message||a.reason||'No message'}</p>
      {a.status==='pending'&&<Form submit="Save decision" onSubmit={async f=>{await api('/groups/applications/'+a.id,{decision:string(f,'decision'),reason:string(f,'reason')});await reload()}}><Choice label="Decision" name="decision"><option value="approved">Approve membership</option><option value="declined">Decline request</option></Choice><Field label="Reason" name="reason"/></Form>}</details>):<Empty/>}</Panel>
    <Panel title="Members and verified skills">{l.members.length?l.members.map(m=><details key={m.id} className="record"><summary>{m.name} <Badge>{m.hours} h/day</Badge></summary><p>{m.experience}</p>
      <Form submit="Save verification" onSubmit={async f=>{await api('/groups/members/'+m.id,{skills:f.getAll('skill').map(String),qc:!!f.get('qc')});await reload()}}>
        <div className="checks">{m.skills.map(s=><label className="check" key={s}><input type="checkbox" name="skill" value={s} defaultChecked={g.verified[m.id]?.includes(s)}/>{s}</label>)}</div>
        <label className="check"><input type="checkbox" name="qc" defaultChecked={g.qcDelegates.includes(m.id)}/>Delegate physical quality review</label>
      </Form></details>):<Empty/>}</Panel>
  </>;
}
export function Inventory({data,reload}:WorkProps){
  const l=data.leader;if(!l)return <Empty/>;
  return <><PageTitle name="Inventory" description="Track stock, reservation, procurement, issue and return records."/>
    <Panel title="Materials"><div className="data-grid inventory-grid" role="table" aria-label="Material inventory"><div role="row" className="data-head"><span role="columnheader">Material</span><span role="columnheader">On hand</span><span role="columnheader">Reserved</span><span role="columnheader">Available</span></div>
      {l.inventory.map(m=><div className="data-row" role="row" key={m.id}><div role="cell"><strong>{m.name}</strong><small>{m.unit} · {money(m.price)}</small></div><span role="cell" data-label="On hand">{m.stock}</span><span role="cell" data-label="Reserved">{m.reserved}</span><span role="cell" data-label="Available">{m.available}</span></div>)}</div></Panel>
    <Panel title="Add material"><Form submit="Create material" onSubmit={async f=>{await api('/inventory/materials',{name:string(f,'name'),unit:string(f,'unit'),stock:num(f,'stock'),price:currency(f,'price')});await reload()}}>
      <div className="form-grid"><Field label="Material name" name="name" required/><Field label="Unit" name="unit" required/><Field label="Opening stock" name="stock" type="number" min="0" required/><Field label="Price per unit (₹)" name="price" type="number" min="0" step=".01" required/></div></Form></Panel>
    <Panel title="Record procurement"><Form submit="Save movement" onSubmit={async f=>{await api('/inventory/movement',{materialId:string(f,'material'),kind:string(f,'kind'),quantity:num(f,'quantity'),note:string(f,'note'),expected:string(f,'expected')||undefined,procurementId:string(f,'procurement')||undefined,unitCost:string(f,'unitCost')?currency(f,'unitCost'):undefined});await reload()}}>
      <div className="form-grid"><Choice label="Material" name="material" required>{l.inventory.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</Choice><Choice label="Movement" name="kind"><option value="planned">Confirmed procurement</option><option value="receipt">Stock received</option></Choice>
      <Field label="Quantity" name="quantity" type="number" min="1" required/><Field label="Notes" name="note"/><Field label="Unit cost on receipt (₹)" name="unitCost" type="number" step=".01" min="0"/><Field label="Expected date for confirmed procurement" name="expected" type="date" min={indiaDay()}/><Choice label="Link a receipt to procurement" name="procurement"><option value="">Direct stock receipt</option>{l.movements.filter(m=>m.kind==="planned").map(m=><option key={m.id} value={m.id}>{l.inventory.find(i=>i.id===m.materialId)?.name} · {m.quantity} · {m.expected}</option>)}</Choice></div></Form>
      {l.movements.map(m=><div key={m.id} className="list-row"><div><strong>{l.inventory.find(i=>i.id===m.materialId)?.name} · {m.quantity}</strong><small>{m.expected?("Expected "+m.expected):(m.note||m.time.slice(0,10))}{m.unitCost!==undefined?" · "+money(m.unitCost)+" per unit":""}</small></div><Badge>{m.kind}</Badge></div>)}</Panel>
  </>;
}
export function ManageCatalog({data,reload}:WorkProps) {
  const [selected,setSelected]=useState<string>(), l=data.leader;if(!l)return <Empty/>;
  const product=l.products.find(p=>p.id===selected);
  return <><PageTitle name="Catalog" description="Publish products with a bill of materials, production stages and quality checks."/>
    <Panel title="Products" aside={<Button onClick={()=>setSelected('new')}>New product</Button>}>
      {l.products.map(p=><div key={p.id} className="list-row"><div><strong>{p.name}</strong><small>{p.category} · {money(p.price)} · {p.published?'Published':'Draft'}</small></div><Button variant="secondary" onClick={()=>setSelected(p.id)}>Edit</Button></div>)}</Panel>
    {selected&&<Panel title={product?'Edit product':'New product'}>{l.inventory.length?<ProductForm key={selected} product={product} inventory={l.inventory} save={async value=>{await api('/catalog/products',value);setSelected(undefined);await reload()}}/>:<Empty>Add an inventory material before creating a product.</Empty>}</Panel>}
  </>;
}
function ProductForm({product:p,inventory,save}:{product?:Product;inventory:Material[];save:(value:object)=>Promise<void>}){
  const [stageCount,stages]=useState(p?.stages.length??1),[materialsCount,materials]=useState(p?.materials.length??1);
  return <Form submit="Save product" onSubmit={f=>save({id:p?.id,name:string(f,'name'),category:string(f,'category'),description:string(f,'description'),customization:string(f,'customization'),specs:string(f,'specs'),
    minimum:num(f,'minimum'),price:currency(f,'price'),image:string(f,'image'),published:!!f.get('published'),
    supportPerUnit:currency(f,'support'),otherPerUnit:currency(f,'other'),checklist:list(f,'checklist'),
    materials:Array.from({length:materialsCount},(_,i)=>({materialId:string(f,'material'+i),quantity:num(f,'quantity'+i)})),
    stages:Array.from({length:stageCount},(_,i)=>({name:string(f,'stage'+i),skill:string(f,'skill'+i),perHour:num(f,'speed'+i),rate:currency(f,'rate'+i),equipment:string(f,'equipment'+i)}))})}>
    <div className="form-grid"><Field label="Product name" name="name" defaultValue={p?.name} required/><Field label="Category" name="category" defaultValue={p?.category} required/><Field label="Bulk minimum" name="minimum" type="number" min="1" defaultValue={p?.minimum??25} required/>
      <Field label="Indicative price (₹/unit)" name="price" type="number" min=".01" step=".01" defaultValue={p?p.price/100:100} required/><Field label="Support labour (₹/unit)" name="support" type="number" min="0" step=".01" defaultValue={(p?.supportPerUnit??0)/100} required/>
      <Field label="Other costs (₹/unit)" name="other" type="number" min="0" step=".01" defaultValue={(p?.otherPerUnit??0)/100} required/><Field label="Customization" name="customization" defaultValue={p?.customization}/><Field label="Specifications" name="specs" defaultValue={p?.specs}/>
      <Choice label="Illustrative product image" name="image" defaultValue={p?.image??''}><option value="">No image</option><option value="/images/totes.webp">Jute totes</option><option value="/images/linen.webp">Table linen</option><option value="/images/candles.webp">Candles</option></Choice></div>
    <Area label="Description" name="description" defaultValue={p?.description} required/><Field label="Inspection checklist, comma-separated" name="checklist" defaultValue={p?.checklist.join(', ')??'Dimensions, Finish, Correct design'} required/>
    <fieldset><legend>Bill of materials</legend>{Array.from({length:materialsCount},(_,i)=><div className="form-grid" key={i}><Choice label={'Material '+(i+1)} name={'material'+i} defaultValue={p?.materials[i]?.materialId}>{inventory.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</Choice>
      <Field label="Units per product" name={'quantity'+i} type="number" min="1" defaultValue={p?.materials[i]?.quantity??1} required/></div>)}
      <div className="action-row"><Button type="button" variant="quiet" onClick={()=>materials(n=>n+1)} disabled={materialsCount>=Math.min(20,inventory.length)}>Add material</Button>{materialsCount>1&&<Button type="button" variant="quiet" onClick={()=>materials(n=>n-1)}>Remove last material</Button>}</div></fieldset>
    <fieldset><legend>Production stages in sequence</legend>{Array.from({length:stageCount},(_,i)=><div className="form-grid subrecord" key={i}><Field label={'Stage '+(i+1)+' name'} name={'stage'+i} defaultValue={p?.stages[i]?.name} required/><Field label="Required skill" name={'skill'+i} defaultValue={p?.stages[i]?.skill} required/>
      <Field label="Units per hour" name={'speed'+i} type="number" min="1" defaultValue={p?.stages[i]?.perHour??10} required/><Field label="Rate (₹/accepted unit)" name={'rate'+i} type="number" min="0" step=".01" defaultValue={(p?.stages[i]?.rate??0)/100} required/><Field label="Required equipment" name={'equipment'+i} defaultValue={p?.stages[i]?.equipment}/></div>)}
      <div className="action-row"><Button type="button" variant="quiet" onClick={()=>stages(n=>n+1)} disabled={stageCount>=6}>Add stage</Button>{stageCount>1&&<Button type="button" variant="quiet" onClick={()=>stages(n=>n-1)}>Remove last stage</Button>}</div></fieldset>
    <label className="check"><input type="checkbox" name="published" defaultChecked={p?.published??true}/>Publish on marketplace</label>
  </Form>;
}
