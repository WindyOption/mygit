import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {personalQuantity} from '../app/task-assignees.ts';
import {countsForPerformance} from '../app/task-performance.ts';

const db=new DatabaseSync(new URL('../.wrangler/state/v3/d1/miniflare-D1DatabaseObject/faaf2b0445ab934c3aac48ddf0cdfade8f9bac050be98993748742cdd2cb05fb.sqlite',import.meta.url));
const tag='QA-COMPLETED-EDIT-'+Date.now();
const ids=[],memberIds=[];
let projectId;
async function request(body,who,status=200){
 const r=await fetch('http://127.0.0.1:4176/api/data',{method:body?'POST':'GET',headers:{'content-type':'application/json',...(who?{'x-c2clab-test-member':String(who.id)}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const text=await r.text();assert.equal(r.status,status,(body?.action||'GET')+': '+text.slice(0,300));return JSON.parse(text);
}
const row=id=>db.prepare('SELECT * FROM work_tasks WHERE id=?').get(id);
const amendment=(t,changes={})=>({action:'task.amend',task:{dbId:t.id,expected_version:t.completed_edit_version,...changes}});
const originalProjects=db.prepare('SELECT * FROM work_projects ORDER BY id').all();
const originalTasks=db.prepare('SELECT * FROM work_tasks ORDER BY id').all();
try{
 const initial=await request();
 const admin=initial.me;
 const supervisor=initial.members.find(m=>m.active&&m.role.split(',').includes('supervisor'));
 const coordinator=initial.members.find(m=>m.active&&m.role.split(',').includes('coordinator'));
 assert(supervisor&&coordinator,'Need existing supervisor/coordinator to test management permissions');
 const actors=[];
 for(const role of ['employee','team','team','employee']){
  const name=tag+'-'+actors.length;
  const result=db.prepare('INSERT INTO work_members(name,email,role) VALUES(?,?,?)').run(name,name+'@c2clab.internal',role);
  const id=Number(result.lastInsertRowid);memberIds.push(id);actors.push(db.prepare('SELECT * FROM work_members WHERE id=?').get(id));
 }
 const [employee,a,b,extra]=actors;
 let data=await request({action:'project.save',project:{code:tag,name:tag,status:'待开始',priority:'中',owner_id:admin.id,executor_ids:actors.slice(0,3).map(m=>m.id),reviewer_id:admin.id,final_date:'2026-09-30'}});
 projectId=data.projects.find(p=>p.code===tag).id;
 for(const emails of [[employee.email],[a.email,b.email]]){
  data=await request({action:'task.save',task:{project_code:tag,title:tag+'-'+ids.length,owner_id:admin.id,assignee_emails:emails,reviewer_id:admin.id,quantity:'10',scheduled_at:'2026-09-24T09:00',due_at:'2026-09-25T18:00',notes:'original',assignee_quantities:{[a.id]:'4',[b.id]:'6'}}});
  const task=data.tasks.find(t=>t.title===tag+'-'+ids.length);ids.push(task.id);
  await request({action:'task.submit',id:task.id},admin);
  await request(amendment(task,{quantity:'99'}),admin,409);
  await request({action:'task.review',id:task.id,decision:'approve',note:'QA approval'},admin);
 }
 data=await request();
 let single=data.tasks.find(t=>t.id===ids[0]);
 const baseline=row(single.id);
 assert(single.completed_edit_version&&single.can_edit_task);
 for(const person of [employee,a])await request(amendment(single,{quantity:'20'}),person,403);
 const staffTask=(await request(null,employee)).tasks.find(t=>t.id===single.id);assert(!staffTask.can_edit_task);
 for(const changed of [{assignee_id:a.id},{status:'待完成'},{project_code:''},{reviewer_id:employee.id},{progress:25}])await request(amendment(single,changed),supervisor,400);
 await request({action:'task.amend',task:{dbId:single.id,notes:'missing version'}},supervisor,409);
 await request(amendment(single,{title:' '}),supervisor,400);
 await request(amendment(single,{scheduled_at:'bad-date'}),supervisor,400);
 data=await request(amendment(single,{title:tag+' corrected',quantity:'12',scheduled_at:'2026-10-01T09:00',due_at:'2026-10-02T18:00',notes:'corrected'}),supervisor);
 const updated=data.tasks.find(t=>t.id===single.id);
 assert.equal(updated.quantity,'12');assert.equal(updated.scheduled_at.slice(0,7),'2026-10');assert.equal(personalQuantity(updated,employee.id),'12');assert(countsForPerformance(updated));
 const mutable=new Set(['title','quantity','scheduled_at','due_at','notes','assignee_quantities']);
 for(const key of Object.keys(baseline))if(!mutable.has(key))assert.deepEqual(row(single.id)[key],baseline[key],key+' must not change');
 await request(amendment(single,{notes:'stale overwrite'}),admin,409);
 single=updated;
 // Fully closed projects and historical disabled members can still have records corrected.
 await request({action:'project.link',id:projectId,link:'https://example.com/qa-preview'});
 await request({action:'project.complete',id:projectId});
 const closedProject=db.prepare('SELECT * FROM work_projects WHERE id=?').get(projectId);
 db.prepare('UPDATE work_members SET active=0 WHERE id=?').run(employee.id);
 data=await request(amendment(single,{quantity:'0',notes:'historical member correction'}),coordinator);
 single=data.tasks.find(t=>t.id===single.id);assert.equal(personalQuantity(single,employee.id),'0');assert.equal(single.status,'已完成');assert.equal(single.progress,100);
 assert.deepEqual(db.prepare('SELECT * FROM work_projects WHERE id=?').get(projectId),closedProject);
 let shared=data.tasks.find(t=>t.id===ids[1]);
 data=await request(amendment(shared,{assignee_quantities:{[a.id]:'3',[b.id]:'7'}}),admin);
 shared=data.tasks.find(t=>t.id===shared.id);assert.equal(shared.quantity,'10');assert.equal(personalQuantity(shared,a.id),'3');assert.equal(shared.status,'已完成');
 await request(amendment(shared,{assignee_quantities:{[a.id]:'-1'}}),admin,400);
 await request(amendment(shared,{assignee_quantities:{[employee.id]:'1'}}),admin,400);
 const oldShared=shared;
 await request({action:'task.quantities',id:shared.id,quantities:{[a.id]:'2',[b.id]:'8'},expected_quantities:shared.assignee_quantities},supervisor);
 await request(amendment(oldShared,{notes:'stale personal quantities'}),admin,409);
 // Historical participation: no new task, no re-review, each participant gets their actual quantity.
 await request(amendment(single,{additional_assignee_ids:[extra.id]}),supervisor,400);
 await request(amendment(single,{additional_assignee_ids:[extra.id],assignee_quantities:{[extra.id]:'7'}}),extra,403);
 data=await request(amendment(single,{additional_assignee_ids:[extra.id,extra.id],assignee_quantities:{[extra.id]:'7'}}),supervisor);
 const amended=data.tasks.find(t=>t.id===single.id);
 assert.deepEqual(amended.assignee_ids,[employee.id,extra.id]);
 assert.equal(personalQuantity(amended,employee.id),'0');assert.equal(personalQuantity(amended,extra.id),'7');
 assert.equal(amended.status,'已完成');assert.equal(amended.scheduled_at,single.scheduled_at);assert.equal(amended.reviewed_at,single.reviewed_at);
 assert((await request(null,extra)).tasks.some(t=>t.id===single.id),'Added employee sees their historical task');
 const linked=data.projects.find(p=>p.id===projectId);assert(linked.executor_ids.includes(extra.id));assert.equal(linked.status,'已完成');assert.equal(linked.completed_at,closedProject.completed_at);
 await request(amendment(single,{additional_assignee_ids:[extra.id],assignee_quantities:{[extra.id]:'7'}}),supervisor,409);
 shared=data.tasks.find(t=>t.id===shared.id);
 await request(amendment(shared,{additional_assignee_ids:[employee.id],assignee_quantities:{[employee.id]:'3'}}),admin,400);
 data=await request(amendment(shared,{additional_assignee_ids:[extra.id],assignee_quantities:{[extra.id]:'3'}}),coordinator);
 shared=data.tasks.find(t=>t.id===shared.id);
 assert.equal(personalQuantity(shared,a.id),'2');assert.equal(personalQuantity(shared,b.id),'8');assert.equal(personalQuantity(shared,extra.id),'3');assert.equal(shared.status,'已完成');
 await request({action:'task.progress',id:single.id,progress:50,expected_version:single.progress_version},admin,409);
 await request({action:'task.submit',id:single.id},admin,409);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM work_tasks WHERE project_id=?').get(projectId).n,2);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM work_review_recalls WHERE task_id IN (?,?)').get(...ids).n,0);
 console.log('PASS: completed task edits, closed projects, inactive members, personal performance, supervisor/coordinator/admin permissions, stale version and quantity conflicts, no task duplication or review/progress/assignment changes');
}finally{
 db.exec('BEGIN IMMEDIATE');
 if(projectId){db.prepare('DELETE FROM work_review_recalls WHERE task_id IN (SELECT id FROM work_tasks WHERE project_id=?)').run(projectId);db.prepare('DELETE FROM work_tasks WHERE project_id=?').run(projectId);db.prepare('DELETE FROM work_projects WHERE id=? AND code=?').run(projectId,tag);}
 for(const id of memberIds)db.prepare('DELETE FROM work_members WHERE id=? AND name LIKE ?').run(id,tag+'%');
 db.exec('COMMIT');
 assert.deepEqual(db.prepare('SELECT * FROM work_projects ORDER BY id').all(),originalProjects);
 assert.deepEqual(db.prepare('SELECT * FROM work_tasks ORDER BY id').all(),originalTasks);
 db.close();console.log('PASS: test fixtures cleaned; all original projects and tasks unchanged');
}
