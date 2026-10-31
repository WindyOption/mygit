import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {newTaskPerformanceExclusion} from '../app/task-performance.ts';
const apply=process.argv.includes('--apply');
const db=new DatabaseSync(new URL('../.wrangler/state/v3/d1/miniflare-D1DatabaseObject/faaf2b0445ab934c3aac48ddf0cdfade8f9bac050be98993748742cdd2cb05fb.sqlite',import.meta.url),{readOnly:!apply});
try{
 if(apply)db.exec('BEGIN IMMEDIATE');
 const before=db.prepare('SELECT * FROM work_tasks ORDER BY id').all();
 const changes=before.filter(t=>t.performance_excluded!==newTaskPerformanceExclusion(t));
 if(apply){
  const update=db.prepare('UPDATE work_tasks SET performance_excluded=? WHERE id=? AND performance_excluded=?');
  for(const t of changes)assert.equal(update.run(newTaskPerformanceExclusion(t),t.id,t.performance_excluded).changes,1);
  const after=db.prepare('SELECT * FROM work_tasks ORDER BY id').all();
  assert.deepEqual(after.map(t=>({...t})),before.map(t=>({...t,performance_excluded:newTaskPerformanceExclusion(t)})));
  db.exec('COMMIT');
 }
 console.log(JSON.stringify({applied:apply,changes:changes.map(t=>({id:t.id,title:t.title,from:t.performance_excluded,to:newTaskPerformanceExclusion(t)}))}));
}catch(e){if(apply)db.exec('ROLLBACK');throw e;}finally{db.close();}
