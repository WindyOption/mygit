import assert from 'node:assert/strict';
import {overviewItems} from '../app/overview-items.ts';
const projects=[{id:1,status:'进行中'},{id:2,status:'待开始'},{id:3,status:'已完成'}];
const tasks=[{id:1,project_id:1,status:'待完成',is_urgent:0},{id:2,project_id:1,status:'待审核',is_urgent:1},{id:3,project_id:2,status:'已完成',is_urgent:1},{id:4,project_id:0,status:'待修改',is_urgent:1},{id:5,project_id:99,status:'待完成',is_urgent:0}];
const ongoing=overviewItems('ongoing',projects,tasks);
assert.equal(ongoing.count,1);assert.equal(ongoing.projects[0].tasks.length,2);
const pending=overviewItems('pending',projects,tasks);
assert.equal(pending.count,4);assert.equal(pending.projects.length,1);assert.equal(pending.standalone.length,2);
const urgent=overviewItems('urgent',projects,tasks);
assert.equal(urgent.count,2);assert.equal(urgent.projects.length,1);assert.equal(urgent.standalone.length,1);
for(const kind of ['pending','urgent']){
 const list=overviewItems(kind,projects,tasks),ids=[...list.projects.flatMap(p=>p.tasks),...list.standalone].map(t=>t.id);
 assert.equal(new Set(ids).size,list.count);
}
assert.equal(overviewItems('urgent',[],[]).count,0);
assert.equal(overviewItems('ongoing',[{id:7,status:'进行中'}],[]).projects[0].tasks.length,0);
console.log('PASS: summary count/list parity, project grouping, urgent/standalone, archived exclusions and empty states');
