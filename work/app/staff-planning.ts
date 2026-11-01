import {taskAssignedTo} from './task-assignees.ts';
type Project={id:number;reviewer_id:number;start_date:string;performance_review_assignee_id?:number};
type Task={id:number;project_id:number;assignee_id:number;assignee_ids?:number[];reviewer_id:number;scheduled_at:string;due_at:string;status:string};
export function reviewProjects<T extends Project>(personId:number,projects:T[],tasks:Task[],month:string){
 return projects.filter(p=>p.start_date.slice(0,7)===month&&(p.performance_review_assignee_id===personId||p.reviewer_id===personId||tasks.some(t=>t.project_id===p.id&&(t.reviewer_id||p.reviewer_id)===personId)));
}
export function validDay(value:string){const d=(value||'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d))?d:'';}
export function shiftDay(day:string,n:number){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function isUnscheduled(t:Task){const s=validDay(t.scheduled_at),e=validDay(t.due_at);return !s||!e||s>e;}
export function executionOnDay<T extends Task>(tasks:T[],personId:number,day:string){return tasks.filter(t=>taskAssignedTo(t,personId)&&t.status!=='已完成'&&!isUnscheduled(t)&&validDay(t.scheduled_at)<=day&&validDay(t.due_at)>=day);}
