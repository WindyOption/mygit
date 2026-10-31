export const MEMBER_GROUPS=['管理','内部员工','线上团队','外包协作'] as const;
export function memberGroup(member:{role:string}){
 const roles=member.role.split(',');
 if(roles.includes('vendor'))return '外包协作';
 if(roles.includes('team'))return '线上团队';
 if(roles.some(r=>['admin','coordinator','supervisor'].includes(r)))return '管理';
 return '内部员工';
}
export function groupMembers<T extends {role:string}>(members:T[]){
 return MEMBER_GROUPS.map(label=>({label,members:members.filter(m=>memberGroup(m)===label)}));
}
