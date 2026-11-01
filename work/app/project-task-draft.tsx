import TaskKindField from './task-kind-field';
import {executionGroups} from './execution-groups';
import {assignmentGroups} from './task-assignees';

type Person={id:number;name:string;email:string;role:string;active:number};
export default function ProjectTaskDraft({draft,setDraft,members}:{draft:any;setDraft:(draft:any)=>void;members:Person[]}){
 const emails:string[]=draft.assignee_emails||[];
 const selected=members.filter(m=>emails.includes(m.email));
 const toggle=(person:Person)=>{
  const next=emails.includes(person.email)?emails.filter(email=>email!==person.email):[...emails,person.email];
  const first=members.find(m=>next.includes(m.email));
  setDraft({...draft,assignee_emails:next,assignee_email:first?.email||'',assignee_name:first?.name||''});
 };
 return <div className="compact-task-draft">
  <TaskKindField value={draft} onChange={patch=>setDraft({...draft,...patch})}/><label>任务名称<input maxLength={500} value={draft.title||''} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
  <div className="draft-time-row"><label>开始时间<input type="datetime-local" value={draft.scheduled_at||''} onInput={e=>setDraft({...draft,scheduled_at:e.currentTarget.value})} onChange={e=>setDraft({...draft,scheduled_at:e.target.value})}/></label><label>截止时间<input type="datetime-local" value={draft.due_at||''} onInput={e=>setDraft({...draft,due_at:e.currentTarget.value})} onChange={e=>setDraft({...draft,due_at:e.target.value})}/></label><label>审图人员<select value={draft.reviewer_id||0} onChange={e=>setDraft({...draft,reviewer_id:Number(e.target.value)})}><option value={0}>沿用项目审图人</option>{members.filter(m=>m.role.split(',').some(role=>['admin','reviewer'].includes(role))).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label></div>
  <div className="compact-assignees"><div className="assignment-caption"><strong>执行人员 · 逐人填张数</strong><span>已选 {selected.length} 人 · 生成 {assignmentGroups(selected).length} 条任务</span></div>{executionGroups(members).map(group=><details key={group.label} className="compact-assignee-group"><summary>{group.label}<span>已选 {group.members.filter(m=>emails.includes(m.email)).length} / {group.members.length}</span></summary><div className="compact-person-grid">{group.members.map(person=><div key={person.id} className={'compact-person'+(emails.includes(person.email)?' selected':'')}><label><input type="checkbox" checked={emails.includes(person.email)} onChange={()=>toggle(person)}/>{person.name}</label>{emails.includes(person.email)&&<label className="person-count"><input type="number" min="0" step="1" inputMode="numeric" aria-label={`${person.name}分图张数`} placeholder="张数" value={draft.assignee_quantities?.[person.id]??''} onChange={e=>setDraft({...draft,assignee_quantities:{...draft.assignee_quantities,[person.id]:e.target.value}})}/><span>张</span></label>}</div>)}</div>{!group.members.length&&<small>暂无人员</small>}{group.label==='线上团队'&&<small>每人生成一条独立任务，各自提交审核并计入绩效。</small>}</details>)}</div>
  <div className="draft-note-row"><label>任务备注<input maxLength={10000} value={draft.notes||''} placeholder="填写修图或修改要求" onChange={e=>setDraft({...draft,notes:e.target.value})}/></label><label className="draft-urgent"><input type="checkbox" checked={!!draft.is_urgent} onChange={e=>setDraft({...draft,is_urgent:e.target.checked})}/>加急</label></div>
 </div>;
}
