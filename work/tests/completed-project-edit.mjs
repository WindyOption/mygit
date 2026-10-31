import assert from 'node:assert/strict';
const endpoint='http://127.0.0.1:4176/api/data';
const get=async()=>{const r=await fetch(endpoint);assert.equal(r.status,200);return r.json();};
const post=async(body,identity,expected=200)=>{const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',...(identity?{'x-c2clab-test-member':String(identity)}:{})},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,expected,JSON.stringify(d));return d;};
const before=await get();const tag='QA-ARCHIVE-'+Date.now();let id;
try{
 const created=await post({action:'project.save',project:{code:tag,name:tag,status:'待开始',priority:'低',owner_id:0,executor_ids:[],reviewer_id:0,notes:'测试'}});
 id=created.projects.find(p=>p.code===tag).id;
 await post({action:'project.link',id,link:'https://example.com/preview'});
 const closed=await post({action:'project.complete',id});const p=closed.projects.find(p=>p.id===id);
 const edited=await post({action:'project.save',project:{...p,dbId:id,name:tag+'补充',notes:'已归档补充资料',completion_preview_url:'https://example.com/new-preview',progress:12}});
 const next=edited.projects.find(p=>p.id===id);
 assert.equal(next.status,'已完成');assert.equal(next.progress,100);assert.equal(next.notes,'已归档补充资料');assert.equal(next.completed_at,p.completed_at);assert.equal(next.completed_by,p.completed_by);
 await post({action:'project.save',project:{...next,dbId:id,status:'进行中'}},undefined,409);
 await post({action:'project.complete',id},undefined,409);
 await post({action:'project.link',id,link:'javascript:alert(1)'},undefined,400);
 const linked=await post({action:'project.link',id,link:'https://example.com/final-preview'});
 assert.equal(linked.projects.find(p=>p.id===id).completion_preview_url,'https://example.com/final-preview');
 const employee=before.members.find(m=>m.active&&m.role==='employee');
 if(employee){await post({action:'project.link',id,link:'https://example.com/no'},employee.id,403);await post({action:'project.save',project:{...next,dbId:id}},employee.id,403);}
 console.log('PASS: archived project editing/link, completion protection, permissions');
}finally{
 if(id)await post({action:'project.delete',id,code:tag});
 const after=await get();assert.deepEqual(after.projects,before.projects);assert.deepEqual(after.tasks,before.tasks);
 console.log('PASS: existing projects/tasks unchanged; temporary project removed');
}
