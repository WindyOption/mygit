type PerformanceTask={project_id?:number;project_code?:string;is_urgent?:unknown;is_rework?:unknown;performance_excluded?:number|null};
// Current association wins over any old stored exclusion flag. The API validates projects.
export function newTaskPerformanceExclusion(task:PerformanceTask){
 const linked=Number(task.project_id)>0||!!task.project_code?.trim();
 return !linked&&!!task.is_urgent&&!task.is_rework?1:0;
}
export function countsForPerformance(task:PerformanceTask){return newTaskPerformanceExclusion(task)===0;}
export function showUrgentNavigation(person:{role:string}|null|undefined){
 return !!person?.role.split(',').some(role=>['admin','coordinator','supervisor'].includes(role));
}
