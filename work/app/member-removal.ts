type MemberIdentity={id:number;role:string;active?:number;name?:string};
export function canRemoveMember(me:MemberIdentity|null|undefined,member:MemberIdentity|undefined){
 return !!me&&me.role.split(',').includes('admin')&&!!member&&member.active===1&&member.id!==me.id;
}
export async function requestMemberRemoval(me:MemberIdentity|null|undefined,member:MemberIdentity|undefined,confirmRemoval:(message:string)=>boolean,sync:(body:object)=>Promise<void>){
 if(!canRemoveMember(me,member)||!member)return false;
 if(!confirmRemoval(`确认删除人员“${member.name}”？\n将移入历史人员档案并停用访问，不再可分配新任务。\n历史项目、任务和绩效全部保留，可恢复；未完成工作请另行交接。`))return false;
 await sync({action:'member.delete',id:member.id});
 return true;
}
