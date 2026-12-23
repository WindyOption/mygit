'use client';
import {quantityDisplay} from './quantity';
import {useState} from 'react';
import {filterExecutors,loadGroups} from './execution-groups';
import {taskAssignedTo,taskAssigneeIds} from './task-assignees';
import {chinaDay} from './task-progress';
import {executionOnDay,isUnscheduled,shiftDay,validDay} from './staff-planning';
type Task={id:number;title:string;project_id:number;assignee_id:number;assignee_ids?:number[];reviewer_id:number;scheduled_at:string;due_at:string;status:string;is_urgent:number;quantity:string};
type Member={id:number;name:string;active:number;role:string};
export default function ExecutionLoad({members,tasks,projects}:{members:Member[];tasks:Task[];projects:{id:number;name:string}[]}){
 const today=chinaDay(new Date().toISOString());
 const [start,setStart]=useState(today),[person,setPerson]=useState('all');
 const days=Array.from({length:7},(_,i)=>shiftDay(start,i));
 const pending=tasks.filter(t=>t.status!=='已完成');
 const groups=loadGroups(members,new Set(pending.flatMap(taskAssigneeIds)));
 const selected=groups.some(group=>group.label===person||group.members.some(m=>String(m.id)===person))?person:'all';
 const people=filterExecutors(groups,selected);
 const [picked,setPicked]=useState<{id:number;day:string}|null>(null);
 const detail=picked?picked.day==='unknown'?pending.filter(t=>taskAssignedTo(t,picked.id)&&isUnscheduled(t)):picked.day==='overdue'?pending.filter(t=>taskAssignedTo(t,picked.id)&&validDay(t.due_at)&&validDay(t.due_at)<today):executionOnDay(tasks,picked.id,picked.day):[];
 function changeStart(value:string){if(validDay(value))setStart(value);setPicked(null);}
 function moveStart(value:string){setStart(value);setPicked(null);}
 return <section className="execution-load">
  <div className="load-tools">
   <label>起始日期 <input type="date" value={start} onInput={e=>changeStart(e.currentTarget.value)} onChange={e=>changeStart(e.target.value)}/></label>
   <button onClick={()=>moveStart(shiftDay(start,-7))}>上一周</button><button onClick={()=>moveStart(today)}>今天</button><button onClick={()=>moveStart(shiftDay(start,7))}>下一周</button>
   <label>执行人员 <select aria-label="执行人员" value={selected} onChange={e=>{setPerson(e.target.value);setPicked(null);}}>
    <option value="all">全部执行人员</option>
    {groups.map(group=><option key={group.label} value={group.label}>{group.filterLabel}</option>)}
    {groups.map(group=>group.members.length>0&&<optgroup key={group.label} label={group.label}>
     {group.members.map(m=><option key={m.id} value={m.id}>{m.name}{!m.active?'（已停用）':''}</option>)}
    </optgroup>)}
   </select></label>
  </div>
  <p>按任务开始至截止日期显示每天的任务名称，跨天任务会在各天列出。仅包含未完成的执行任务，不包含审图安排。</p>
  <div className="table-wrap" role="region" aria-label="员工每日执行任务" tabIndex={0}><table>
   <thead><tr><th scope="col">执行人员</th>{days.map(d=><th scope="col" key={d}>{d.slice(5)}{d===today?' · 今日':''}</th>)}<th scope="col">逾期未结</th><th scope="col">日期待补充</th></tr></thead>
   <tbody>{people.map(m=><tr key={m.id}>
    <th scope="row">{m.name}{!m.active?'（已停用）':''}{m.role.split(',').includes('team')&&!m.role.split(',').includes('vendor')?'（线上）':''}</th>
    {days.map(day=>{const ts=executionOnDay(tasks,m.id,day);return <td key={day}>
     {ts.length?<div className="load-cell has-load"><small className="load-count">{ts.length} 项任务</small><ul className="load-task-list">{ts.map(t=><li key={t.id}><button type="button" className="load-task" onClick={()=>setPicked({id:m.id,day})} aria-label={m.name+' '+day+' '+(t.title||'未命名任务')+'，查看当日明细'}><span className="load-task-name">{t.title||'未命名任务'}</span>{(!!t.is_urgent||t.status==='待修改'||t.status==='待审核')&&<small className={t.is_urgent?'load-urgent':''}>{[t.is_urgent?'加急':'',t.status==='待修改'||t.status==='待审核'?t.status:''].filter(Boolean).join(' · ')}</small>}</button></li>)}</ul></div>:<span className="load-empty">无已排任务</span>}
    </td>;})}
    <td><button type="button" aria-label={m.name+'的逾期未结任务'} onClick={()=>setPicked({id:m.id,day:'overdue'})}>{pending.filter(t=>taskAssignedTo(t,m.id)&&validDay(t.due_at)&&validDay(t.due_at)<today).length}</button></td>
    <td><button type="button" aria-label={m.name+'的日期待补充任务'} onClick={()=>setPicked({id:m.id,day:'unknown'})}>{pending.filter(t=>taskAssignedTo(t,m.id)&&isUnscheduled(t)).length}</button></td>
   </tr>)}</tbody>
  </table></div>
  {!people.length&&<p>暂无执行人员记录。</p>}
  <p>点击任务名称查看当日明细；可左右滑动查看日期。未排期不代表空闲，还需核对逾期及日期待补充任务。</p>
  {picked&&people.some(m=>m.id===picked.id)&&<section className="load-details" aria-live="polite"><h3>{members.find(m=>m.id===picked.id)?.name} · {picked.day==='unknown'?'日期待补充／异常':picked.day==='overdue'?'逾期未结':picked.day}</h3>{detail.length?detail.map(t=><article key={t.id}><strong>{t.title}</strong><span>{projects.find(p=>p.id===t.project_id)?.name||'独立任务'} · 数量 {quantityDisplay(t.quantity,'未填')} · {t.status}{t.is_urgent?' · 加急':''}</span><small>{t.scheduled_at?.replace('T',' ')||'未填开始'} → {t.due_at?.replace('T',' ')||'未填截止'}</small></article>):<p>暂无任务。</p>}</section>}
 </section>;
}
