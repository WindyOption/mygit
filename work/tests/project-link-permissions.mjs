import assert from 'node:assert/strict';
import {canLink,canClose} from '../app/workflow.ts';
const person=(id,role)=>({id,role,name:'test',email:'test@example.com',active:1});
const employee=person(2,'employee'),owner=person(3,'employee');
const project={id:10,owner_id:3,executor_ids:[2]};
assert.equal(canLink(employee,project),true);
assert.equal(canLink(owner,project),true);
assert.equal(canLink(person(4,'employee'),project),false);
assert.equal(canLink(person(4,'employee'),project,[{project_id:10,assignee_id:4}]),true);
assert.equal(canLink(person(4,'employee'),project,[{project_id:10,assignee_ids:[4,5]}]),true);
assert.equal(canLink(person(2,'team'),project),false);
assert.equal(canLink(person(2,'vendor'),project),false);
assert.equal(canLink({...employee,active:0},project),false);
assert.equal(canLink(employee,{...project,status:'已完成'}),true);
assert.equal(canClose(employee),false);
const url='http://127.0.0.1:4176/api/data';
const get=async()=>{const r=await fetch(url);assert.equal(r.status,200);return r.json();};
const post=async(body,id,status=200)=>{const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json',...(id?{'x-c2clab-test-member':String(id)}:{})},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;};
const before=await get();
const employees=before.members.filter(m=>m.active===1&&m.role==='employee');
assert.ok(employees.length>=3,'需要三名内部员工进行关联权限测试');
const [a,b,c]=employees;const code='QA-LINK-'+Date.now();let id;
try{
 const created=await post({action:'project.save',project:{code,name:code,status:'待开始',priority:'低',owner_id:a.id,executor_ids:[b.id],reviewer_id:0}});
 id=created.projects.find(p=>p.code===code).id;
 for(const member of [a,b]){
  const data=await post({action:'project.link',id,link:'https://example.com/'+member.id},member.id);
  assert.equal(data.projects.find(p=>p.id===id).can_link,true);
  await post({action:'project.complete',id},member.id,403);
 }
 await post({action:'project.link',id,link:'https://example.com/no'},c.id,403);
 await post({action:'project.link',id,link:'javascript:alert(1)'},a.id,400);
 const closed=await post({action:'project.complete',id});
 const original=closed.projects.find(p=>p.id===id);
 const linked=await post({action:'project.link',id,link:'https://example.com/completed'},b.id);
 const updated=linked.projects.find(p=>p.id===id);
 assert.equal(updated.status,'已完成');assert.equal(updated.completed_at,original.completed_at);
 console.log('PASS: employee executor/owner links; unrelated access denied; completion unchanged');
}finally{
 if(id)await post({action:'project.delete',id,code});
 const after=await get();assert.deepEqual(after.projects,before.projects);assert.deepEqual(after.tasks,before.tasks);
 console.log('PASS: original business records unchanged');
}
