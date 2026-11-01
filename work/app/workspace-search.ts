import {taskKindName} from './task-performance.ts';
type SearchProject = {code?:string;name?:string;client?:string;owner?:string;executors?:string;notes?:string;status?:string;priority?:string;total_count?:string;start_date?:string;draft_date?:string;final_date?:string;can_see_final?:boolean};
type SearchTask = {title?:string;project_code?:string;assignee_name?:string;owner_name?:string;effective_reviewer_name?:string;notes?:string;review_note?:string;status?:string;quantity?:string;scheduled_at?:string;due_at?:string;is_urgent?:number;task_kind?:string;is_rework?:number};
const normalize=(v:unknown)=>String(v??'').normalize('NFKC').trim().toLowerCase();
export function containsSearch(query:string,values:unknown[]){
 const needle=normalize(query);
 return !needle||values.some(v=>normalize(v).includes(needle));
}
// Explicit visible fields only: never index IDs, permission flags or hidden Final dates.
export function projectMatchesSearch(p:SearchProject,query:string){
 return containsSearch(query,[p.code,p.name,p.client,p.owner,p.executors,p.notes,p.status,p.priority,p.total_count,p.start_date,p.draft_date,p.can_see_final?p.final_date:undefined]);
}
export function taskMatchesSearch(t:SearchTask,query:string,p?:SearchProject){
 return containsSearch(query,[t.title,t.project_code,t.assignee_name,t.owner_name,t.effective_reviewer_name,t.notes,t.review_note,t.status,t.quantity,t.scheduled_at,t.due_at,taskKindName(t),t.is_urgent?'加急':undefined]) || !!p&&projectMatchesSearch(p,query);
}
