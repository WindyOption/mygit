type LaneTask={status:string;is_urgent:number;progress:number|null;scheduled_at:string;due_at:string};
export type TaskLane='today'|'ongoing'|'urgent'|'upcoming'|'done';
// Display grouping only. Never changes the stored task/review state.
export function taskLane(t:LaneTask,today:string):TaskLane{
 if(t.status==='已完成')return 'done';
 if(t.is_urgent)return 'urgent';
 if(['进行中','待审核','待修改'].includes(t.status)||(t.progress??0)>0)return 'ongoing';
 const start=t.scheduled_at?.slice(0,10),due=t.due_at?.slice(0,10);
 if(due&&due<=today)return 'today';
 return start&&start>today?'upcoming':'today';
}
