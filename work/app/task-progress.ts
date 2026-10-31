export const effectiveProgress=(t:{status:string;progress:number|null})=>t.status==='已完成'?100:t.progress;
export const chinaDay=(value:string)=>{const time=Date.parse(value);return Number.isNaN(time)?'':new Date(time+8*3600000).toISOString().slice(0,10);};
export function projectProgress(p:any,tasks:any[]){
 const linked=tasks.filter(t=>t.project_id===p.id);
 const today=chinaDay(new Date().toISOString());
 return {...p,manual_progress:p.progress,progress:p.status==='已完成'?100:linked.length?Math.round(linked.reduce((sum,t)=>sum+(effectiveProgress(t)??0),0)/linked.length):p.progress,
  progress_task_count:linked.length,progress_unreported_count:linked.filter(t=>effectiveProgress(t)===null).length,
  progress_stale_count:linked.filter(t=>t.status!=='已完成'&&chinaDay(t.progress_updated_at)!==today).length};
}
