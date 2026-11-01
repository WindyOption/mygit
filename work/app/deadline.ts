import {chinaDay} from './task-progress.ts';
import {shiftDay,validDay} from './staff-planning.ts';
type Project={status:string;draft_date:string;draft_due_soon?:boolean;final_due_soon?:boolean};
export function deadlineWarning(project:Project|undefined,task?:{status:string},now=new Date()) {
 if(!project||project.status==='已完成'||task?.status==='已完成')return '';
 const today=chinaDay(now.toISOString()),draft=validDay(project.draft_date);
 const draftSoon=project.draft_due_soon??(!!draft&&draft<=shiftDay(today,2));
 return [draftSoon?(draft&&draft<today?'一稿已逾期':'一稿临近'):'',project.final_due_soon?'交付临近／逾期':''].filter(Boolean).join(' · ');
}
