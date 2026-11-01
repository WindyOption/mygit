export function executionGroups<T extends {role:string}>(members:T[]) {
 return [
  {label:'内部人员',members:members.filter(m=>!m.role.split(',').some(r=>['team','vendor'].includes(r)))},
  {label:'线上团队',members:members.filter(m=>m.role.split(',').includes('team')&&!m.role.split(',').includes('vendor'))},
  {label:'外包协作',members:members.filter(m=>m.role.split(',').includes('vendor'))}
 ];
}
