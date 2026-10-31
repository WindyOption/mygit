type ProjectDefaults={code:string;owner_id:number;owner:string;reviewer_id:number;notes:string};
export function taskProjectDefaults(project?:ProjectDefaults){return {project_code:project?.code||'',owner_id:project?.owner_id||0,owner_name:project?.owner||'',reviewer_id:project?.reviewer_id||0,notes:project?.notes||''};}

type AllocationProject=ProjectDefaults&{executor_ids?:number[];executor_quantities?:Record<string,string>};
export function projectAllocationDefaults(project:AllocationProject|undefined,members:{id:number;email:string;name:string;active:number}[]){
 const people=members.filter(m=>m.active===1&&project?.executor_ids?.includes(m.id));
 return {...taskProjectDefaults(project),assignee_emails:people.map(m=>m.email),assignee_email:people[0]?.email||'',assignee_name:people[0]?.name||'',assignee_quantities:Object.fromEntries(people.filter(m=>project?.executor_quantities?.[m.id]!==undefined).map(m=>[m.id,project!.executor_quantities![m.id]]))};
}
