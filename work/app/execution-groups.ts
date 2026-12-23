export function executionGroups<T extends {role:string}>(members:T[]) {
 return [
  {label:'内部人员',members:members.filter(m=>!m.role.split(',').some(r=>['team','vendor'].includes(r)))},
  {label:'线上团队',members:members.filter(m=>m.role.split(',').includes('team')&&!m.role.split(',').includes('vendor'))},
  {label:'外包协作',members:members.filter(m=>m.role.split(',').includes('vendor'))}
 ];
}

type Executor = {id:number; active:number; role:string};
export function loadGroups<T extends Executor>(members:T[], unfinishedIds:Set<number>) {
 // Retain disabled users only while they have outstanding assignments to hand over.
 const executors = members.filter(m => m.active === 1 || unfinishedIds.has(m.id));
 return executionGroups(executors).map(group => ({
  ...group,
  filterLabel: group.label === '内部人员' ? '内部所有人员' : group.label === '线上团队' ? '线上人员' : group.label,
 }));
}
export function filterExecutors<T extends Executor>(groups:{label:string;members:T[]}[], selection:string) {
 if(selection === 'all') return groups.flatMap(group => group.members);
 const group = groups.find(item => item.label === selection);
 return group ? group.members : groups.flatMap(item => item.members).filter(m => String(m.id) === selection);
}
