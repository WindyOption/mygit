import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const url='http://127.0.0.1:4176/api/data';
const get=async id=>(await fetch(url,{headers:id?{'x-c2clab-test-member':String(id)}:{}})).json();
const post=async(body,id,status=200)=>{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(id?{'x-c2clab-test-member':String(id)}:{})},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;};
const before=await get(),tag='QA-rework-'+Date.now();let supervisor;const ids=[];
try{
 const d=await post({action:'member.create',member:{name:tag,email:tag+'@example.com',role:'supervisor'}});supervisor=d.members.find(m=>m.name===tag);
 const staff=before.members.filter(m=>m.active===1&&m.role==='employee').slice(0,2);
 const task={title:tag,project_code:'',is_rework:true,owner_id:supervisor.id,reviewer_id:before.me.id,quantity:'3',scheduled_at:'2026-09-07T09:00',due_at:'2026-09-08T18:00',assignee_emails:staff.map(m=>m.email)};
 await post({action:'task.save',task},staff[0].id,403);
 await post({action:'task.save',task:{...task,scheduled_at:''}},supervisor.id,400);
 const created=await post({action:'task.save',task},supervisor.id);const ts=created.tasks.filter(t=>t.title===tag);ids.push(...ts.map(t=>t.id));assert.equal(ts.length,2);assert.ok(ts.every(t=>t.is_rework===1&&t.can_manage_rework));
 for(const m of staff){const own=await get(m.id);assert.ok(own.tasks.some(t=>t.title===tag&&t.assignee_id===m.id&&!t.can_manage_rework));}
 const t=ts[0];await post({action:'task.delete',id:t.id},staff[0].id,403);
 await post({action:'task.save',task:{...t,dbId:t.id,is_rework:false}},supervisor.id,400);
 await post({action:'task.save',task:{...t,dbId:t.id,assignee_emails:[staff[0].email],quantity:'5'}},supervisor.id);
 await post({action:'task.submit',id:t.id},staff[0].id);
 await post({action:'task.review',id:t.id,decision:'approve',note:''});
 const done=(await get()).tasks.find(n=>n.id===t.id);
 const reset=await post({action:'task.save',task:{...done,dbId:t.id,assignee_emails:staff.map(m=>m.email)}},supervisor.id);
 ids.push(...reset.tasks.filter(n=>n.title===tag&&!ids.includes(n.id)).map(n=>n.id));assert.equal(reset.tasks.find(n=>n.id===t.id).status,'待完成');
 const ordinary=before.tasks.find(n=>!n.is_rework);if(ordinary)await post({action:'task.delete',id:ordinary.id},supervisor.id,403);
 for(const id of ids)await post({action:'task.delete',id},supervisor.id);
 console.log('PASS: rework management, executor visibility, start date, splitting, review reset, normal task protection');
}finally{
 const all=await get();for(const t of all.tasks.filter(t=>t.title===tag))await post({action:'task.delete',id:t.id});
 if(supervisor)await post({action:'member.active',id:supervisor.id,active:false});
 const db='.wrangler/state/v3/d1/miniflare-D1DatabaseObject/faaf2b0445ab934c3aac48ddf0cdfade8f9bac050be98993748742cdd2cb05fb.sqlite';
 if(ids.length)execFileSync('sqlite3',[db,'DELETE FROM work_review_recalls WHERE task_id IN ('+ids.join(',')+');']);
 if(supervisor)execFileSync('sqlite3',[db,'DELETE FROM work_members WHERE id='+Number(supervisor.id)+" AND name='"+tag+"';"]);
 const after=await get();assert.deepEqual(after.tasks,before.tasks);assert.deepEqual(after.projects,before.projects);assert.deepEqual(after.members,before.members);console.log('PASS: original records unchanged');
}
