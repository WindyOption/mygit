import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {countsForPerformance,newTaskPerformanceExclusion,showUrgentNavigation} from '../app/task-performance.ts';
assert(countsForPerformance({performance_excluded:0}));
assert(countsForPerformance({}));
assert(countsForPerformance({project_id:1,is_urgent:1,performance_excluded:1}));
assert(!countsForPerformance({project_id:0,project_code:'',is_urgent:1,performance_excluded:0}));
assert(countsForPerformance({project_code:'P-TEST',is_urgent:1}));
assert.equal(newTaskPerformanceExclusion({is_urgent:1}),1);
assert.equal(newTaskPerformanceExclusion({is_urgent:1,is_rework:1}),0);
for(const role of ['employee','employee,reviewer','team','vendor'])assert(!showUrgentNavigation({role}));
for(const role of ['admin','employee,coordinator','employee,supervisor'])assert(showUrgentNavigation({role}));
const db=new DatabaseSync(new URL('../.wrangler/state/v3/d1/miniflare-D1DatabaseObject/faaf2b0445ab934c3aac48ddf0cdfade8f9bac050be98993748742cdd2cb05fb.sqlite',import.meta.url));
const endpoint='http://127.0.0.1:4176/api/data',tag='QA-ROSTER-'+Date.now();
const get=async()=>{const r=await fetch(endpoint);assert.equal(r.status,200);return r.json();};
const post=async(body,identity,status=200)=>{const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',...(identity?{'x-c2clab-test-member':String(identity)}:{})},body:JSON.stringify(body)});const text=await r.text();assert(text.length>0,body.action+' returned empty response: '+r.status);const d=JSON.parse(text);assert.equal(r.status,status,JSON.stringify(d));return d;};
const originalTasks=db.prepare('SELECT * FROM work_tasks').all();
const originalProjects=db.prepare('SELECT * FROM work_projects').all();
const originalMembers=db.prepare('SELECT * FROM work_members').all();
const fixtureMembers=[],fixtureTasks=[];let project;
try{
 const me=(await get()).me;
 for(let i=0;i<2;i++){const data=await post({action:'member.create',member:{name:tag+i,email:tag+i+'@c2clab.internal',role:'team'}});fixtureMembers.push(data.members.find(m=>m.name===tag+i));}
 const data=await post({action:'project.save',project:{code:tag,name:tag,status:'待开始',priority:'低',owner_id:me.id,reviewer_id:me.id,executor_ids:fixtureMembers.map(m=>m.id),start_date:'2026-09-16'}});
 project=data.projects.find(p=>p.code===tag);
 const base={project_code:tag,title:tag,assignee_emails:fixtureMembers.map(m=>m.email),owner_id:me.id,reviewer_id:me.id,quantity:'2',scheduled_at:'2026-09-16T09:00',due_at:'2026-09-17T18:00'};
 let result=await post({action:'task.save',task:{...base,is_urgent:true}});
 let urgent=result.tasks.filter(t=>t.project_id===project.id);fixtureTasks.push(...urgent.map(t=>t.id));
 assert.equal(urgent.length,1);assert(urgent.every(t=>t.performance_excluded===0));
 result=await post({action:'task.save',task:{...urgent[0],dbId:urgent[0].id,is_urgent:false,performance_excluded:0,notes:'linked edit retains performance'}});
 assert.equal(result.tasks.find(t=>t.id===urgent[0].id).performance_excluded,0);
 for(const is_rework of [false,true]){
  result=await post({action:'task.save',task:{...base,title:tag+(is_rework?'rework':'normal'),assignee_emails:[fixtureMembers[0].email],is_rework}});
  const t=result.tasks.find(t=>t.title===tag+(is_rework?'rework':'normal'));fixtureTasks.push(t.id);assert.equal(t.performance_excluded,0);
 }
 const beforeDelete=db.prepare('SELECT * FROM work_tasks WHERE project_id=?').all(project.id);
 const beforeProject=db.prepare('SELECT * FROM work_projects WHERE id=?').get(project.id);
 await post({action:'member.delete',id:fixtureMembers[1].id},fixtureMembers[0].id,403);
 result=await post({action:'member.delete',id:fixtureMembers[0].id});
 assert.equal(result.members.find(m=>m.id===fixtureMembers[0].id).active,0);
 assert.deepEqual(db.prepare('SELECT * FROM work_tasks WHERE project_id=?').all(project.id),beforeDelete);
 assert.deepEqual(db.prepare('SELECT * FROM work_projects WHERE id=?').get(project.id),beforeProject);
 const denied=await fetch(endpoint,{headers:{'x-c2clab-test-member':String(fixtureMembers[0].id)}});assert.equal(denied.status,401);
 await post({action:'task.save',task:{...base,assignee_emails:[fixtureMembers[0].email]}},undefined,400);
 result=await post({action:'member.active',id:fixtureMembers[0].id,active:true});
 assert.equal(result.members.find(m=>m.id===fixtureMembers[0].id).active,1);
 console.log('PASS: project-linked urgent shared/edit performance rules, rework included, soft removal retains tasks/project, access denied, restore');
}finally{
 // Delete only fixtures created by this test, never business records.
 db.exec('BEGIN');
 if(project){db.prepare('DELETE FROM work_tasks WHERE project_id=? AND title LIKE ?').run(project.id,tag+'%');db.prepare('DELETE FROM work_projects WHERE id=? AND code=?').run(project.id,tag);}
 for(const m of fixtureMembers)db.prepare('DELETE FROM work_members WHERE id=? AND email=?').run(m.id,m.email);
 db.exec('COMMIT');
 assert.deepEqual(db.prepare('SELECT * FROM work_tasks').all(),originalTasks);
 assert.deepEqual(db.prepare('SELECT * FROM work_projects').all(),originalProjects);
 assert.deepEqual(db.prepare('SELECT * FROM work_members').all(),originalMembers);
 db.close();console.log('PASS: all fixtures cleaned; original business records unchanged');
}
