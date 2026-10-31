import assert from 'node:assert/strict';
import {projectForViewer} from '../app/workflow.ts';
const p={id:1,owner_id:3,final_date:'2026-10-05'};
for(const [id,role,allowed] of [[1,'admin',true],[2,'coordinator',true],[3,'employee',true],[4,'employee',false],[5,'reviewer',false],[6,'supervisor',false],[7,'vendor',false]]){
 const out=projectForViewer({id,name:'test',email:'test@example.com',role},p);
 assert.equal(out.can_see_final,allowed);assert.equal(out.final_date,allowed?p.final_date:'');
}
assert.equal(p.final_date,'2026-10-05','redaction must not mutate stored data');
const base='http://127.0.0.1:4176/api/data';
const all=await (await fetch(base)).json();
for(const member of all.members.filter(m=>m.active===1)){
 const data=await (await fetch(base,{headers:{'x-c2clab-test-member':String(member.id)}})).json();
 for(const row of data.projects){const expected=projectForViewer(member,all.projects.find(p=>p.id===row.id));assert.equal(row.final_date,expected.final_date);assert.equal(row.can_see_final,expected.can_see_final);}
}
console.log('PASS: all active member API responses enforce Final visibility; source date unchanged.');
