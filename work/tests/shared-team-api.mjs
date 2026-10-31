import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {personalQuantity,taskAssignedTo} from '../app/task-assignees.ts';
const db=new DatabaseSync(new URL('../.wrangler/state/v3/d1/miniflare-D1DatabaseObject/faaf2b0445ab934c3aac48ddf0cdfade8f9bac050be98993748742cdd2cb05fb.sqlite',import.meta.url));
const tag='QA-SHARED-'+Date.now(),members=[],projects=[];
const beforeTasks=db.prepare('SELECT * FROM work_tasks').all(),beforeProjects=db.prepare('SELECT * FROM work_projects').all(),beforeMembers=db.prepare('SELECT * FROM work_members').all();
async function request(body,member,status=200){
 const r=await fetch('http://127.0.0.1:4176/api/data',{method:body?'POST':'GET',headers:{'content-type':'application/json',...(member?{'x-c2clab-test-member':String(member.id)}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const text=await r.text();assert.equal(r.status,status,body?.action+': '+text.slice(0,300));return JSON.parse(text);
}
try{
 for(const role of [...Array(7).fill('team'),'employee','vendor','employee','reviewer']){
  const name=tag+'-'+members.length;const data=await request({action:'member.create',member:{name,email:name+'@c2clab.internal',role}});members.push(data.members.find(m=>m.name===name));
 }
 const team=members.slice(0,7),employee=members[7],vendor=members[8],owner=members[9],reviewer=members[10];
 let d=await request({action:'project.save',project:{name:tag,code:tag,status:'进行中',priority:'中',executor_ids:team.map(m=>m.id),owner_id:owner.id,reviewer_id:reviewer.id,start_date:'2026-09-16'}});
 const p=d.projects.find(p=>p.code===tag);projects.push(p);
 const base={title:tag,project_code:tag,owner_id:owner.id,reviewer_id:reviewer.id,assignee_emails:team.map(m=>m.email),quantity:'70',scheduled_at:'2026-09-16T09:00',due_at:'2026-09-18T18:00'};
 const quantities=Object.fromEntries(team.map((m,i)=>[m.id,String(i+1)]));
 d=await request({action:'task.save',task:{...base,assignee_quantities:quantities}});
 const task=d.tasks.find(t=>t.title===tag);
 assert.equal(d.tasks.filter(t=>t.title===tag).length,1);
 assert.equal(task.assignee_ids.length,7);
 assert.equal(d.projects.find(x=>x.id===p.id).progress_task_count,1);
 for(const m of team){
  const data=await request(null,m),visible=data.tasks.find(t=>t.id===task.id);
  assert(visible&&visible.can_submit);assert(taskAssignedTo(visible,m.id));assert.equal(personalQuantity(visible,m.id),quantities[m.id]);assert(!visible.can_manage_quantities);
 }
 assert(!(await request(null,employee)).tasks.some(t=>t.id===task.id));
 await request({action:'task.quantities',id:task.id,quantities,expected_quantities:quantities},team[0],403);
 const newQuantities={...quantities,[team[0].id]:'20'};
 d=await request({action:'task.quantities',id:task.id,quantities:newQuantities,expected_quantities:quantities},owner);
 assert.equal(personalQuantity(d.tasks.find(t=>t.id===task.id),team[0].id),'20');
 await request({action:'task.quantities',id:task.id,quantities,expected_quantities:quantities},owner,409);
 await request({action:'task.quantities',id:task.id,quantities:{[team[0].id]:'-1'},expected_quantities:newQuantities},owner,400);
 d=await request({action:'task.save',task:{...base,title:tag+'mixed',assignee_emails:[...team.map(m=>m.email),employee.email,vendor.email],assignee_quantities:quantities}});
 assert.equal(d.tasks.filter(t=>t.title===tag+'mixed').length,3);
 d=await request({action:'task.save',task:{...base,title:tag+'urgent',is_urgent:true}});
 let urgent=d.tasks.find(t=>t.title===tag+'urgent');assert.equal(urgent.performance_excluded,0);assert.equal(d.tasks.filter(t=>t.title===urgent.title).length,1);
 await request({action:'task.submit',id:task.id},team[6]);
 await request({action:'task.review',id:task.id,decision:'reject',note:'QA 修改'},reviewer);
 await request({action:'task.submit',id:task.id},team[5]);
 d=await request({action:'task.review',id:task.id,decision:'approve'},reviewer);
 assert.equal(d.tasks.find(t=>t.id===task.id).status,'已完成');
 const completed=db.prepare('SELECT status,reviewed_at,reviewed_by FROM work_tasks WHERE id=?').get(task.id);
 d=await request({action:'task.quantities',id:task.id,quantities:{...newQuantities,[team[1].id]:'0'},expected_quantities:newQuantities},owner);
 assert.deepEqual(db.prepare('SELECT status,reviewed_at,reviewed_by FROM work_tasks WHERE id=?').get(task.id),completed);
 assert.equal(personalQuantity(d.tasks.find(t=>t.id===task.id),team[1].id),'0');
 // Independent urgent excludes; associating it later includes; unlinking excludes again.
 d=await request({action:'task.save',task:{...base,title:tag+'standalone',project_code:'',is_urgent:true}});
 let standalone=d.tasks.find(t=>t.title===tag+'standalone');assert.equal(standalone.performance_excluded,1);
 d=await request({action:'task.save',task:{...standalone,dbId:standalone.id,project_code:tag}});
 standalone=d.tasks.find(t=>t.id===standalone.id);assert.equal(standalone.performance_excluded,0);
 d=await request({action:'task.save',task:{...standalone,dbId:standalone.id,project_code:''}});
 standalone=d.tasks.find(t=>t.id===standalone.id);assert.equal(standalone.performance_excluded,1);
 d=await request({action:'task.save',task:{...standalone,dbId:standalone.id,is_urgent:false}});
 assert.equal(d.tasks.find(t=>t.id===standalone.id).performance_excluded,0);
 // Reviewed urgent edits retain one shared task and reset review.
 await request({action:'task.submit',id:urgent.id},team[1]);
 await request({action:'task.review',id:urgent.id,decision:'approve'},reviewer);
 d=await request({action:'task.save',task:{...urgent,dbId:urgent.id,status:'已完成',assignee_emails:team.map(m=>m.email),notes:'QA edit'}});
 urgent=d.tasks.find(t=>t.id===urgent.id);assert.equal(urgent.status,'待完成');assert.equal(d.tasks.filter(t=>t.title===urgent.title).length,1);assert.equal(urgent.performance_excluded,0);
 const preserved=db.prepare('SELECT * FROM work_tasks WHERE project_id=?').all(p.id);
 await request({action:'member.delete',id:team[0].id});
 assert.deepEqual(db.prepare('SELECT * FROM work_tasks WHERE project_id=?').all(p.id),preserved);
 const after=await request();assert.equal(personalQuantity(after.tasks.find(t=>t.id===task.id),team[0].id),'20');
 await request(null,team[0],401);
 console.log('PASS: 7 members / 1 task, mixed 3 tasks, each participant visibility and actual quantity, urgent exclusion, review and archive quantity edits, conflict/permission checks, removal preserves history');
}finally{
 db.exec('BEGIN');
 const fixtureIds=db.prepare('SELECT id FROM work_tasks WHERE title LIKE ?').all(tag+'%').map(t=>t.id);
 for(const id of fixtureIds){
  db.prepare('DELETE FROM work_review_recalls WHERE task_id=?').run(id);
  db.prepare('DELETE FROM work_handovers WHERE task_id=?').run(id);
  db.prepare('DELETE FROM work_tasks WHERE id=? AND title LIKE ?').run(id,tag+'%');
 }
 for(const p of projects)db.prepare('DELETE FROM work_projects WHERE id=? AND code=?').run(p.id,tag);
 for(const m of members)db.prepare('DELETE FROM work_members WHERE id=? AND email=?').run(m.id,m.email);
 db.exec('COMMIT');
 assert.deepEqual(db.prepare('SELECT * FROM work_tasks').all(),beforeTasks);
 assert.deepEqual(db.prepare('SELECT * FROM work_projects').all(),beforeProjects);
 assert.deepEqual(db.prepare('SELECT * FROM work_members').all(),beforeMembers);
 db.close();console.log('PASS: fixtures cleaned, existing business data unchanged');
}
