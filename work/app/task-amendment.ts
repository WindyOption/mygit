// Archive corrections retain original assignees; explicit historical additions are handled separately.
// Review, progress, and classification never change through this operation.
export const taskAmendmentFields = ['title','quantity','scheduled_at','due_at','notes','assignee_quantities'] as const;
export const taskAmendmentRevisionFields = [
 ...taskAmendmentFields,'id','project_id','project_code','assignee_id','assignee_ids',
 'owner_id','reviewer_id','status','is_urgent','is_rework','reviewed_at','reviewed_by','review_note','submitted_at','task_kind',
] as const;

export async function taskAmendmentVersion(task:Record<string,unknown>){
 const data=JSON.stringify(taskAmendmentRevisionFields.map(key=>task[key]??null));
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
