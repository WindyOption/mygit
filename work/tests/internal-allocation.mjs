import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {projectAllocationDefaults} from '../app/task-project-defaults.ts';
import {personalQuantity,isSharedTask} from '../app/task-assignees.ts';
import {countsForPerformance} from '../app/task-performance.ts';

const db=new DatabaseSync(new URL('../.wrangler/state/v3/d1/miniflare-D1DatabaseObject/faaf2b0445ab934c3aac48ddf0cdfade8f9bac050be98993748742cdd2cb05fb.sqlite',import.meta.url));
const tag='QA-ALLOCATION-'+Date.now(),members=[];
async function request(body,who,status=200){
 const response=await fetch('http://127.0.0.1:4176/api/data',{method:body?'POST':'GET',headers:{'content-type':'application/json',...(who?{'x-c2clab-test-member':String(who.id)}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const text=await response.text();assert.equal(response.status,status,(body?.action||'GET')+': '+text.slice(0,250));return JSON.parse(text);
}
try{
 const initial=await request();
 for(const role of ['supervisor','employee','employee','team','team']){
  const name=tag+'-'+members.length;
  const data=await request({action:'member.create',member:{name,email:name+'@c2clab.internal',role}});
  members.push(data.members.find(m=>m.name===name));
 }
 const [supervisor,a,b,teamA,teamB]=members;
 let data=await request({action:'project.save',project:{code:tag,name:tag,status:'待开始',priority:'中',total_count:'13',owner_id:initial.me.id,reviewer_id:initial.me.id,executor_ids:[a.id,b.id],executor_quantities:{[a.id]:'8',[b.id]:'5'},start_date:'2026-09-23',final_date:'2026-09-30'}});
 let project=data.projects.find(p=>p.code===tag);
 assert.deepEqual(project.executor_quantities,{[a.id]:'8',[b.id]:'5'});
 assert(!data.tasks.some(t=>t.project_id===project.id),'Project plan must not create tasks');
 const defaults=projectAllocationDefaults(project,members);
 assert.deepEqual(defaults.assignee_quantities,project.executor_quantities);
 assert.equal(defaults.assignee_emails.length,2);
 data=await request({action:'task.save',task:{...defaults,title:tag,quantity:'99',scheduled_at:'2026-09-23T09:00'}},supervisor);
 let tasks=data.tasks.filter(t=>t.title===tag);
 assert.equal(tasks.length,2);
 for(const [member,quantity] of [[a,'8'],[b,'5']]){
  const task=tasks.find(t=>t.assignee_id===member.id);
  assert(!isSharedTask(task));assert.equal(task.quantity,quantity);assert.equal(personalQuantity(task,member.id),quantity);assert(countsForPerformance(task));assert(task.can_edit_task);
  const own=(await request(null,member)).tasks.find(t=>t.id===task.id);assert(own&&!own.can_edit_task);
  await request({action:'task.save',task:{...task,dbId:task.id,quantity:'90'}},member,403);
 }
 const beforePlanEdit=db.prepare('SELECT * FROM work_tasks WHERE project_id=? ORDER BY id').all(project.id);
 const supProject=(await request(null,supervisor)).projects.find(p=>p.id===project.id);
 assert.equal(supProject.final_date,'');
 data=await request({action:'project.save',project:{...supProject,dbId:project.id,total_count:'20',executor_quantities:{[a.id]:'12',[b.id]:'8'},expected_executor_quantities:supProject.executor_quantities,final_date:''}},supervisor);
 assert.equal(db.prepare('SELECT final_date FROM work_projects WHERE id=?').get(project.id).final_date,'2026-09-30');
 assert.deepEqual(db.prepare('SELECT * FROM work_tasks WHERE project_id=? ORDER BY id').all(project.id),beforePlanEdit,'Project plan edit must not overwrite existing task quantities');
 project=data.projects.find(p=>p.id===project.id);
 await request({action:'project.save',project:{...project,dbId:project.id,expected_executor_quantities:{},executor_quantities:{}}},supervisor,409);
 await request({action:'project.save',project:{...project,dbId:project.id,executor_quantities:{[a.id]:'-1'}}},supervisor,400);
 await request({action:'project.save',project:{...project,dbId:project.id}},a,403);
 await request({action:'project.delete',id:project.id},supervisor,403);
 await request({action:'task.delete',id:tasks[0].id},supervisor,403);
 // Editing a single internal task uses the edited personal amount without touching its sibling.
 let single=tasks.find(t=>t.assignee_id===a.id);
 data=await request({action:'task.save',task:{...single,dbId:single.id,assignee_quantities:{[a.id]:'12'}}},supervisor);
 assert.equal(data.tasks.find(t=>t.id===single.id).quantity,'12');
 assert.equal(data.tasks.find(t=>t.assignee_id===b.id&&t.title===tag).quantity,'5');
 // Mixed assignment: online members still share one card; individuals have independent counts.
 data=await request({action:'task.save',task:{...defaults,title:tag+'-mixed',quantity:'30',assignee_emails:[a.email,b.email,teamA.email,teamB.email],assignee_quantities:{[a.id]:'0',[b.id]:'5',[teamA.id]:'11',[teamB.id]:'19'}}},supervisor);
 const mixed=data.tasks.filter(t=>t.title===tag+'-mixed');assert.equal(mixed.length,3);
 assert.equal(mixed.find(t=>t.assignee_id===a.id).quantity,'0');
 const shared=mixed.find(isSharedTask);assert.equal(shared.quantity,'30');assert.equal(shared.assignee_ids.length,2);assert(shared.can_manage_quantities);
 data=await request({action:'task.quantities',id:shared.id,quantities:{[teamA.id]:'10',[teamB.id]:'20'},expected_quantities:shared.assignee_quantities},supervisor);
 assert.equal(personalQuantity(data.tasks.find(t=>t.id===shared.id),teamA.id),'10');
 // Allocation never bypasses review: submit still requires a reviewer; pending tasks stay locked.
 await request({action:'task.submit',id:single.id},a);
 await request({action:'task.save',task:{...single,dbId:single.id,assignee_quantities:{[a.id]:'88'}}},supervisor,409);
 console.log('PASS: project allocations persist/prefill; 8+5 internal split and personal performance; supervisor edits; hidden Final retained; no existing-task overwrite; mixed grouping; zero count; review and delete restrictions');
}finally{
 db.exec('BEGIN IMMEDIATE');
 const ids=db.prepare('SELECT id FROM work_projects WHERE code=?').all(tag).map(p=>p.id);
 for(const id of ids){
  db.prepare('DELETE FROM work_review_recalls WHERE task_id IN (SELECT id FROM work_tasks WHERE project_id=?)').run(id);
  db.prepare('DELETE FROM work_tasks WHERE project_id=?').run(id);
  db.prepare('DELETE FROM work_projects WHERE id=? AND code=?').run(id,tag);
 }
 for(const member of members)db.prepare('DELETE FROM work_members WHERE id=? AND email=?').run(member.id,member.email);
 db.exec('COMMIT');db.close();
 console.log('PASS: only tagged test fixtures cleaned');
}
