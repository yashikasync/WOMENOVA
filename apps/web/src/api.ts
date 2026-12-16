export class ApiError extends Error {
  status: number;
  constructor(message:string,status:number) { super(message); this.status=status; }
}
export async function api<T>(path:string,data?:object):Promise<T> {
  const response=await fetch('/api/v1'+path,{credentials:'same-origin',headers:data?{'Content-Type':'application/json'}:undefined,
    method:data?'POST':'GET',body:data?JSON.stringify(data):undefined});
  const payload=await response.json();
  if(!response.ok) throw new ApiError(payload.error??'The request failed.',response.status);
  return payload as T;
}
export const err=(e:unknown)=>e instanceof Error?e.message:'The request failed.';
export const currency=(data:FormData,name:string)=>Math.round(Number(data.get(name)??0)*100);
export const string=(data:FormData,name:string)=>String(data.get(name)??'');
export const num=(data:FormData,name:string)=>Number(data.get(name)??0);
export const list=(data:FormData,name:string)=>string(data,name).split(',').map(x=>x.trim()).filter(Boolean);
