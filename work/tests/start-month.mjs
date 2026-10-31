import assert from 'node:assert/strict';
import {matchesStartMonth} from '../app/start-month.ts';
assert.equal(matchesStartMonth('2026-09-01','2026-09'),true);
assert.equal(matchesStartMonth('2026-09-30T23:59','2026-09'),true);
assert.equal(matchesStartMonth('2026-10-01T00:00','2026-09'),false);
assert.equal(matchesStartMonth('2025-09-01','2026-09'),false);
assert.equal(matchesStartMonth('2026-12-31','2027-01'),false);
for(const date of ['',null,undefined]){
 assert.equal(matchesStartMonth(date,'undated'),true);
 assert.equal(matchesStartMonth(date,''),true);
 assert.equal(matchesStartMonth(date,'2026-09'),false);
}
assert.equal(matchesStartMonth('2026-09-01','undated'),false);
assert.equal(matchesStartMonth('2026-09-01','2026-13'),false);
const tasks=[{id:1,scheduled_at:'2026-09-30',due_at:'2026-10-03',status:'已完成'}, {id:2,scheduled_at:'2026-10-01',status:'待审核'}, {id:3,scheduled_at:'',status:'已完成'}];
assert.deepEqual(tasks.filter(t=>matchesStartMonth(t.scheduled_at,'2026-09')).map(t=>t.id),[1]);
assert.deepEqual(tasks.filter(t=>matchesStartMonth(t.scheduled_at,'undated')).map(t=>t.id),[3]);
console.log('开始月份筛选：跨月、跨年、归档与未填日期测试通过');
