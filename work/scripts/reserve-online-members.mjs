// One-time, explicitly authorized local roster setup. Does not create login credentials.
import assert from 'node:assert/strict';
const endpoint='http://127.0.0.1:4176/api/data';
async function get(){const r=await fetch(endpoint);assert.equal(r.status,200);return r.json();}
const before=await get();
assert(before.me.role.split(',').includes('admin'),'Local administrator required');
const slots=Array.from({length:10},(_,i)=>({name:`线上成员${String(i+1).padStart(2,'0')}`,email:`online-slot-${String(i+1).padStart(2,'0')}@c2clab.internal`,role:'team'}));
for(const slot of slots){
 const existing=before.members.find(m=>m.email===slot.email);
 if(existing){assert.equal(existing.role,'team','Existing slot role changed; review manually');continue;}
 const response=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'member.create',member:slot})});
 assert.equal(response.status,200,await response.text());
 console.log('已预留：'+slot.name);
}
const after=await get();
for(const slot of slots)assert(after.members.some(m=>m.email===slot.email&&m.role==='team'&&m.active===1));
for(const previous of before.members)assert.deepEqual(after.members.find(m=>m.id===previous.id),previous);
assert.deepEqual(after.projects,before.projects);assert.deepEqual(after.tasks,before.tasks);
console.log('10个线上档案已确认；原有成员、项目和任务均未修改；未创建密码或发送邀请。');
