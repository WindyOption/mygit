type ProjectRef={id:number;status:string};
type TaskRef={id:number;project_id:number;status:string;is_urgent:number};
export type OverviewKind='ongoing'|'pending'|'urgent';
// Receives only the already-authorized API snapshot; never fetches hidden records.
export function overviewItems<P extends ProjectRef,T extends TaskRef>(kind:OverviewKind,projects:P[],tasks:T[]){
 const matching=tasks.filter(t=>t.status!=='已完成'&&(kind!=='urgent'||!!t.is_urgent));
 const selected=kind==='ongoing'?projects.filter(p=>p.status==='进行中'):projects.filter(p=>matching.some(t=>t.project_id===p.id));
 return {count:kind==='ongoing'?selected.length:matching.length,projects:selected.map(project=>({project,tasks:matching.filter(t=>t.project_id===project.id)})),standalone:kind==='ongoing'?[]:matching.filter(t=>!projects.some(p=>p.id===t.project_id))};
}
