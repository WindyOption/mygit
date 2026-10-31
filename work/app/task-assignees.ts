type Assignment={assignee_id?:number;assignee_ids?:string|number[]};
export function sharedAssigneeIds(task:Assignment):number[]{
 try {const value=typeof task.assignee_ids==='string'?JSON.parse(task.assignee_ids):task.assignee_ids;return Array.isArray(value)?[...new Set(value.filter((id:unknown)=>Number.isSafeInteger(id)&&Number(id)>0))] as number[]:[];}catch{return [];}
}
export function taskAssigneeIds(task:Assignment){const ids=sharedAssigneeIds(task);return ids.length?ids:task.assignee_id?[task.assignee_id]:[];}
export const taskAssignedTo=(task:Assignment,id:number|undefined)=>!!id&&taskAssigneeIds(task).includes(id);
export const isSharedTask=(task:Assignment)=>sharedAssigneeIds(task).length>0;
export function personalQuantity(task:Assignment&{quantity?:string;assignee_quantities?:string|Record<string,string>},id:number){
 if(!taskAssignedTo(task,id))return '';
 if(!isSharedTask(task))return task.quantity||'';
 try {const quantities=typeof task.assignee_quantities==='string'?JSON.parse(task.assignee_quantities):task.assignee_quantities;return String(quantities?.[String(id)]??'');}catch{return '';}
}
export function normalizeQuantities(value:unknown,ids:number[]):Record<string,string>{
 if(value==null)return {};
 if(typeof value!=='object'||Array.isArray(value))throw Error('个人数量格式错误');
 const result:Record<string,string>={};
 for(const id of ids){
  const quantity=String((value as Record<string,unknown>)[String(id)]??'').trim();
  if(quantity&&!/^\d+(\.\d{1,2})?$/.test(quantity))throw Error('个人实际数量请填写非负数字，最多两位小数');
  if(quantity&&!Number.isFinite(Number(quantity)))throw Error('个人数量超出范围');
  if(quantity)result[String(id)]=quantity;
 }
 return result;
}
// Only fixed online-team members share one task; all other roles stay one person per task.
export function assignmentGroups<T extends {id:number;role:string}>(members:T[]):T[][]{
 const unique=[...new Map(members.map(m=>[m.id,m])).values()];
 const online=unique.filter(m=>m.role.split(',').includes('team'));
 return [...(online.length?[online]:[]),...unique.filter(m=>!m.role.split(',').includes('team')).map(m=>[m])];
}

// Internal staff stay independent: each task uses that person's quantity, not the group total.
export function assignmentQuantity(group:{id:number;role:string}[],quantities:Record<string,string>,fallback:string){
 if(!group.length)return fallback;
 if(!group[0].role.split(',').includes('team'))return quantities[String(group[0].id)]??fallback;
 // Team actual quantities and task total are distinct; never rewrite the existing total.
 return fallback;
}
