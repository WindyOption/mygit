import {taskKindName,type PerformanceTask} from './task-performance.ts';

type SharedTask=PerformanceTask & {id:number;title:string;due_at?:string};
export function readTaskId(href:string):number|null {
 const url=new URL(href),values=url.searchParams.getAll('task');
 if(!values.length)return null;
 if(values.length!==1||! /^[1-9]\d{0,14}$/.test(values[0]))return 0;
 return Number(values[0]);
}
export function taskDestination(href:string){const id=readTaskId(href);return id?`/?task=${id}`:'/';}
export function taskUrl(task:Pick<SharedTask,'id'>,href:string){
 if(!Number.isSafeInteger(task.id)||task.id<=0||String(task.id).length>15)throw Error('任务编号无效，请刷新后重试');
 return new URL('/?task='+task.id,new URL(href).origin).href;
}
function deadline(value:string){
 if(!value)return '未设置';
 if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value))return value.slice(0,16).replace('T',' ')+'（北京时间）';
 if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value+'（未设置具体时间）';
 const date=new Date(value);
 if(Number.isNaN(date.getTime()))return '未设置';
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(date)+'（北京时间）';
}
export function taskNotice(task:SharedTask,href:string){
 const title=task.title.replace(/\s+/g,' ').trim()||'未命名任务';
 return `【${taskKindName(task)}${task.is_urgent?' · 加急':''}】${title}\n截止时间：${deadline(task.due_at||'')}\n${taskUrl(task,href)}`;
}
