import assert from 'node:assert/strict';
import {assignmentGroups,taskAssignedTo,taskAssigneeIds,personalQuantity,normalizeQuantities} from '../app/task-assignees.ts';
import {canSeeTask,canReview,canSubmit} from '../app/workflow.ts';
import {executionOnDay} from '../app/staff-planning.ts';
const members=[...Array.from({length:7},(_,i)=>({id:i+1,role:'team'})),{id:8,role:'employee'},{id:9,role:'vendor'}];
assert.deepEqual(assignmentGroups(members).map(g=>g.length),[7,1,1]);
assert.deepEqual(assignmentGroups([members[0],members[0]]).map(g=>g.length),[1]);
const t={id:1,assignee_id:1,assignee_ids:'[1,2,3,4,5,6,7]',assignee_quantities:'{"1":"13","2":"0"}',quantity:'70',project_id:1,reviewer_id:2,status:'待完成',scheduled_at:'2026-09-16',due_at:'2026-09-18'};
assert(taskAssignedTo(t,7));assert(!taskAssignedTo(t,8));
assert.deepEqual(taskAssigneeIds({assignee_id:10,assignee_ids:'[]'}),[10]);
assert.equal(personalQuantity(t,1),'13');assert.equal(personalQuantity(t,2),'0');assert.equal(personalQuantity(t,3),'');
assert.equal(personalQuantity({assignee_id:8,quantity:'5'},8),'5');
assert.deepEqual(normalizeQuantities({'1':'3.5','2':'','9':'4'},[1,2]),{'1':'3.5'});
assert.throws(()=>normalizeQuantities({'1':'-2'},[1]));
for(const id of [1,2,7]){
 const person={id,role:'team'};
 assert(canSeeTask(person,t,null));assert(canSubmit(person,t,null));
 assert.equal(executionOnDay([t],id,'2026-09-17').length,1);
}
assert(!canReview({id:2,role:'admin'},t,null),'co-assignee cannot review own task');
assert(!canSeeTask({id:8,role:'employee'},t,null));
console.log('PASS: shared grouping, stable IDs, individual actual quantities, visibility, submission, self-review and execution load');
