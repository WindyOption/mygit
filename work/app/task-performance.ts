export type PerformanceTask={project_id?:number;project_code?:string;is_urgent?:unknown;is_rework?:unknown;performance_excluded?:number|null;task_kind?:string};
export function taskKind(task:PerformanceTask){return task.task_kind|| (task.is_rework?'rework':'normal');}
export function taskKindName(task:PerformanceTask){return ({normal:'普通修图',rework:'加修',revision:'修改'} as Record<string,string>)[taskKind(task)]||'普通修图';}
export function newTaskPerformanceExclusion(task:PerformanceTask){
 return taskKind(task)==='revision'?1:0;
}
export function countsForPerformance(task:PerformanceTask){return newTaskPerformanceExclusion(task)===0;}
export function showUrgentNavigation(person:{role:string}|null|undefined){
 return !!person?.role.split(',').some(role=>['admin','coordinator','supervisor'].includes(role));
}
