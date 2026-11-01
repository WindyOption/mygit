import {taskAssignedTo,personalQuantity} from './task-assignees.ts';
import {countsForPerformance,type PerformanceTask} from './task-performance.ts';
export function monthlyExecution<T extends PerformanceTask & {assignee_id?:number;assignee_ids?:number[];scheduled_at?:string;quantity?:string;assignee_quantities?:Record<string,string>}>(tasks:T[],personId:number,month:string) {
 return tasks.filter(t=>countsForPerformance(t)&&taskAssignedTo(t,personId)&&/^\d{4}-\d{2}$/.test(month)&&t.scheduled_at?.slice(0,7)===month);
}
export function exportCell(value:unknown) {
 const text=String(value??'');
 // Excel treats formula-leading input as executable even in a quoted CSV cell.
 return '"'+(/^[=+\-@\t\r]/.test(text)?"'"+text:text).replaceAll('"','""')+'"';
}
export {personalQuantity};
