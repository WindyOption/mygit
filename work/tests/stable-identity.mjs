import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const url='http://localhost:4176/api/data',tag='IDENTITY-'+Date.now();
const db='.wrangler/state/v3/d1/miniflare-D1DatabaseObject/faaf2b0445ab934c3aac48ddf0cdfade8f9bac050be98993748742cdd2cb05fb.sqlite';
const created=[],projects=[];
async function req(body,m,status=200){const r=await fetch(url,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(m?{'x-c2clab-test-member':String(m.id)}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;}
const before=await req();
try{
 async function create(email,name){const d=await req({action:'member.create',member:{name,email,role:'employee'}});const m=d.members.find(m=>m.email===email);created.push(m);return m;}
 const a=await create(tag+'-a@example.test',tag),b=await create(tag+'-b@example.test',tag+'-b');
 let d=await req({action:'project.save',project:{code:tag,name:tag,owner_id:a.id,executor_ids:[a.id],status:'进行中',priority:'中'}});let p=d.projects.find(p=>p.code===tag);projects.push(p);
 d=await req({action:'task.save',task:{project_code:p.code,assignee_emails:[a.email],title:tag,owner_id:a.id}});const t=d.tasks.find(t=>t.title===tag);
 assert.equal(t.assignee_id,a.id);assert.equal(t.project_id,p.id);
 await req({action:'member.save',member:{...a,name:tag+'-renamed'}});
 d=await req(null,a);assert.equal(d.tasks.find(x=>x.id===t.id).assignee_name,tag+'-renamed');assert.ok(d.projects.some(x=>x.id===p.id));
 await req({action:'project.save',project:{...p,dbId:p.id,code:tag+'-NEW',name:'renamed project'}});
 d=await req(null,a);assert.equal(d.tasks.find(x=>x.id===t.id).project_code,tag+'-NEW');
 await req({action:'member.active',id:a.id,active:false});await req(null,a,401);
 const c=await create(tag+'-c@example.test',tag+'-renamed');assert.notEqual(c.id,a.id);assert.ok(!(await req(null,c)).tasks.some(x=>x.id===t.id));
 await req({action:'member.handover',from_id:a.id,to_id:b.id});
 d=await req(null,b);assert.equal(d.tasks.find(x=>x.id===t.id).assignee_id,b.id);
 const audit=JSON.parse(execFileSync('sqlite3',['-json',db,`SELECT * FROM work_handovers WHERE task_id=${t.id};`],{encoding:'utf8'}));assert.equal(audit[0].from_id,a.id);assert.equal(audit[0].to_id,b.id);
 await req({action:'member.active',id:a.id,active:true});await req(null,a);
 const hist=(await req()).members.find(m=>m.id===a.id);assert.equal(hist.active,1);
 console.log('PASS: rename continuity; project code change; disabled access denied; same-name new member isolation; handover audit; account restoration.');
}finally{
 for(const p of projects){const d=await req();const taskIds=d.tasks.filter(t=>t.project_id===p.id).map(t=>t.id);for(const id of taskIds)execFileSync('sqlite3',[db,`DELETE FROM work_handovers WHERE task_id=${id};`]);await req({action:'project.delete',id:p.id});}
 for(const m of created)execFileSync('sqlite3',[db,`DELETE FROM work_members WHERE id=${m.id} AND email='${m.email}';`]);
 const after=await req();assert.deepEqual(after.tasks,before.tasks);assert.deepEqual(after.projects,before.projects);assert.deepEqual(after.members,before.members);console.log('PASS: original test records unchanged; disposable test fixtures cleaned.');
}
