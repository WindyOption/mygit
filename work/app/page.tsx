'use client';
import {quantityDisplay} from './quantity';
import TaskKindField from './task-kind-field';
import TaskShareButton from './task-share-button';
import {readTaskId,taskDestination} from './task-links';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {hasRole,canPlan,canViewExecutionLoad,canAllocate,canClose,canLink,roleName,roleLabels} from './workflow';
import {chinaDay} from './task-progress';
import ProjectTasks from './project-tasks';
import ProjectTaskDraft from './project-task-draft';
import {executionGroups} from './execution-groups';
import {deadlineWarning} from './deadline';
import {monthlyExecution,exportCell} from './monthly-performance';
import {matchesReviewWindow} from './review-schedule';
import ExecutionLoad from './execution-load';
import {reviewProjects} from './staff-planning';
import {taskProjectDefaults,projectAllocationDefaults} from './task-project-defaults';
import {matchesStartMonth} from './start-month';
import {assignmentGroups,taskAssignedTo,isSharedTask,personalQuantity} from './task-assignees';
import {groupMembers,memberGroup} from './member-groups';
import {taskLane} from './task-lanes';
import {overviewItems, type OverviewKind} from './overview-items';
import {canRemoveMember,requestMemberRemoval} from './member-removal';
import {countsForPerformance,showUrgentNavigation,taskKind,taskKindName} from './task-performance';
import {projectMatchesSearch,taskMatchesSearch} from './workspace-search';
type Project = {
    id: number;
    code: string;
    owner_id:number;
    executor_ids:number[];
    executor_quantities:Record<string,string>;
    rework_total?:string;
    revision_task_count?:number;
    name: string;
    client: string;
    completion_preview_url: string;
    can_link?: boolean;
    can_allocate?: boolean;
    can_delete_tasks?: boolean;
    deleted_tasks?: any[];
    allocation_version?: string;
    quantity_check?: {confirmed:boolean;version:string;checked_at:string;checked_by:string};
    can_confirm_quantities?:boolean;
    allocated_total?: string;
    quantity_balanced?: boolean;
    quantity_warning?: string;
    performance_review_assignee_id?:number;
    quantity_history?: {actor_name:string;declared_total:string;task_total:string;difference:string;confirmed_at:string}[];
    draft_due_soon?: boolean;
    final_due_soon?: boolean;
    reviewer_id: number;
    completed_by?: string;
    completed_at?: string;
    total_count: string;
    owner: string;
    priority: string;
    status: string;
    executors: string;
    start_date: string;
    draft_date: string;
    final_date: string;
    can_see_final:boolean;
    progress: number;
    progress_task_count:number;
    progress_unreported_count:number;
    progress_stale_count:number;
    notes: string;
};
type Task = {
    id: number;
    project_code: string;
    project_id:number;
    owner_id:number;
    assignee_id:number;
    assignee_ids:number[];
    assignee_quantities:Record<string,string>;
    assignee_emails:string[];
    assignee_members:{id:number;name:string}[];
    can_manage_quantities:boolean;
    title: string;
    assignee_name: string;
    reviewer_id:number;
    review_note:string;
    reviewed_by:string;
    can_submit:boolean;
    can_review:boolean;
    can_recall:boolean;
    can_delete_urgent:boolean;
    can_edit_urgent:boolean;
    effective_reviewer_name:string;
    review_planned_at:string;
    split_version?:string;
    is_review_assigned:boolean;
    progress:number|null;
    progress_version:number;
    progress_updated_at:string;
    progress_updated_by_name:string;
    can_update_progress:boolean;
    recall_history:{id:number;actor_name:string;reason:string;created_at:string}[];
    assignee_email: string;
    owner_name: string;
    quantity: string;
    status: string;
    is_urgent: number;
    performance_excluded: number;
    is_rework:number;
    task_kind?:string;
    can_delete_task?:boolean;
    can_manage_rework:boolean;
    can_edit_task:boolean;
    completed_edit_version?:string;
    scheduled_at: string;
    due_at: string;
    notes: string;
};
type Member = {
    id: number;
    name: string;
    email: string;
    active:number;
    role: string;
};
const blankProject = { executor_quantities:{} as Record<string,string>,owner_id:0,executor_ids:[] as number[],reviewer_id:0, completion_preview_url: '', code: '', name: '', client: '', total_count: '', owner: '', priority: '中', status: '待开始', executors: '', start_date: '', draft_date: '', final_date: '', progress: 0, notes: '' };
const blankTask = { owner_id:0,reviewer_id:0, project_code: '', title: '', assignee_name: '', assignee_email: '', assignee_emails: [] as string[], owner_name: '', quantity: '', is_urgent: false, is_rework:false, task_kind:'normal', scheduled_at: '', due_at: '', notes: '' };
const date = (s: string) => new Date(s + 'T00:00:00');
const nextProjectCode = (projects: Project[]) => {
    const used = new Set(projects.map(project => project.code.trim().toUpperCase()));
    const largest = projects.reduce((max, project) => {
        const match = project.code.trim().match(/^P-(\d+)$/i);
        return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    let number = largest + 1;
    let code = `P-${String(number).padStart(3, '0')}`;
    while (used.has(code)) code = `P-${String(++number).padStart(3, '0')}`;
    return code;
};
export default function Home() {
    const [linkedTaskId,setLinkedTaskId]=useState<number|null>(()=>readTaskId(window.location.href));
    useEffect(()=>{const update=()=>setLinkedTaskId(readTaskId(window.location.href));window.addEventListener('popstate',update);return()=>window.removeEventListener('popstate',update);},[]);
    const closeLinkedTask=()=>{setLinkedTaskId(null);const url=new URL(window.location.href);url.searchParams.delete('task');window.history.replaceState(null,'',url.pathname+url.search+url.hash);};
    const [projectDraftOpen,setProjectDraftOpen]=useState(false),[projectSaving,setProjectSaving]=useState(false);
    const [testMembers, setTestMembers] = useState<Pick<Member,'id'|'name'|'role'>[]>([]);
    const [testIdentity, setTestIdentity] = useState('');
    const [switchingIdentity, setSwitchingIdentity] = useState(false);
    const [projectMonth,setProjectMonth]=useState('');
    const [urgentOnly,setUrgentOnly]=useState(false);
    const [taskMonths,setTaskMonths]=useState<Record<string,string>>({});
    const [myMode,setMyMode]=useState('all'),[reviewWindow,setReviewWindow]=useState('all');
    const today=chinaDay(new Date().toISOString());
    const [feedback,setFeedback]=useState(''),[refreshError,setRefreshError]=useState('');
    const syncVersion=useRef(0),writes=useRef(0);

    const projectDetailRef=useRef<HTMLElement>(null);
    const revealProject=(p:Project)=>{setSelected(p);setStatus('全部状态');setQuery('');setProjectMonth('');setShowDone(p.status==='已完成');requestAnimationFrame(()=>projectDetailRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));};
    const [section, setSection] = useState('项目管理'), [query, setQuery] = useState(''), [status, setStatus] = useState('全部状态'), [modal, setModal] = useState('');
    const [projects, setProjects] = useState<Project[]>([]), [tasks, setTasks] = useState<Task[]>([]), [members, setMembers] = useState<Member[]>([]), [me, setMe] = useState<Member | null>(null), [selected, setSelected] = useState<Project | null>(null), [form, setForm] = useState<any>(blankProject), [showDone, setShowDone] = useState(false), [loading, setLoading] = useState(true);
    const mayManageTasks=canAllocate(me)||projects.some(p=>p.can_allocate);
    const adminEntry=window.location.pathname==='/admin'||window.location.pathname==='/admin/';
    const sync = async (body?: object, identity = testIdentity) => {
        if(!body&&writes.current)return;
        const version=++syncVersion.current;
        if(body)writes.current++;
        try {
            const r=await fetch('/api/data',{method:body?'POST':'GET',headers:{'content-type':'application/json',...(adminEntry&&identity?{'x-c2clab-test-member':identity}:{})},...(body?{body:JSON.stringify(body)}:{})});
            const d=await r.json().catch(()=>({})) as {message?:string;projects:Project[];tasks:Task[];members:Member[];me:Member;sessionIsAdmin?:boolean;saved_project_id?:number;quantity_review?:any;testMembers?:Pick<Member,'id'|'name'|'role'>[]};
            if(adminEntry&&d.sessionIsAdmin===false){window.location.replace(taskDestination(window.location.href));return;}
            if(!r.ok)throw new Error(d.message||'操作失败，请稍后重试');
            if(version!==syncVersion.current)return;
            setProjects(d.projects);setTasks(d.tasks);setMembers(d.members);setMe(d.me);setTestMembers(d.testMembers||[]);setRefreshError('');
            if(!hasRole(d.me,'admin','coordinator','supervisor'))setSection(s=>['项目管理','时间排期','我的任务','我的绩效', ...(showUrgentNavigation(d.me)?['修改任务']:[]),'待审核'].includes(s)?s:'我的任务');
            setSelected(s=>d.projects.find(p=>p.id===s?.id)||d.projects[0]||null);setLoading(false);
            const action=body as {action?:string;decision?:string;id?:number;project_id?:number;keep_open?:boolean;task?:{is_urgent?:boolean;status?:string}}|undefined;
            if(action?.action==='project.task.restore'||(['project.save','project.quantities.confirm'].includes(action?.action||'')&&action?.keep_open)){const p=d.projects.find(p=>p.id===(d.saved_project_id||action.project_id||action.id));if(p)setForm({...p,dbId:p.id,expected_executor_quantities:p.executor_quantities,expected_allocation_version:p.allocation_version,project_tasks:d.tasks.filter(t=>t.project_id===p.id),new_tasks:[],deleted_task_ids:[]});setFeedback(action.action==='project.task.restore'?'任务已恢复，项目总数与绩效已同步。':'任务已保存，项目总张数等待负责人核对。');}
            if(action?.action==='task.save')setFeedback('任务已保存，加急仅作为优先标记。');
            if(action?.action==='project.quantities.confirm')setFeedback('负责人已完成两次确认，项目总张数已按任务合计更新。');
            if(action?.action==='task.amend')setFeedback('已完成任务资料已保存，完成状态和审核记录保持不变。');
            if(action?.action==='task.submit')setFeedback('已提交审核。任务尚未完结，等待审图人审核通过。');
            if(action?.action==='task.recall')setFeedback('已撤回审核通过，任务已从归档恢复为「待审核」，请重新审图。');
            if(action?.action==='task.delete')setFeedback('任务已删除，关联项目保留。');
            if(action?.action==='task.review')setFeedback(action.decision==='approve'?'审核已通过，任务已收入「已完成归档」。':'已退回修改，执行人修改后需再次提交审核。');
            return d.quantity_review;
        }finally{if(body)writes.current--;}
    };
    useEffect(()=>{
        let alive=true;
        const refresh=()=>{if(document.visibilityState==='hidden')return;sync(undefined,testIdentity).catch(()=>{if(alive){setLoading(false);setRefreshError('状态同步失败，请检查网络后刷新。');}});};
        refresh();const timer=window.setInterval(refresh,10000);
        window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
        return()=>{alive=false;window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
    },[testIdentity]);
    const projectSearchMatch=(p:Project)=>projectMatchesSearch(p,query)||tasks.some(t=>t.project_id===p.id&&taskMatchesSearch(t,query));
    const taskSearchMatch=(t:Task)=>taskMatchesSearch(t,query,projects.find(p=>p.id===t.project_id));
    const monthProjects=useMemo(()=>projects.filter(p=>matchesStartMonth(p.start_date,projectMonth)),[projects,projectMonth]);
    const active = useMemo(() => monthProjects.filter(p => p.status !== '已完成' && (status === '全部状态' || p.status === status) && projectSearchMatch(p)), [monthProjects, status, query, tasks]);
    const completed = monthProjects.filter(p => p.status === '已完成' && (status==='全部状态'||status==='已完成') && projectSearchMatch(p));
    const taskMonth=taskMonths[section]||'';
    const unsplitReviews=projects.filter(p=>projectSearchMatch(p)&&matchesStartMonth(p.start_date,taskMonth)&&p.reviewer_id===me?.id&&p.progress_task_count===0&&p.status!=='已完成'&&(myMode!=='review'||matchesReviewWindow(p.draft_date||p.final_date,reviewWindow,today)));
    const visibleTasks = useMemo(() => { let v = tasks.filter(taskSearchMatch); if (section === '我的任务')
        v = v.filter(t => myMode==='review' ? t.is_review_assigned&&matchesReviewWindow(t.review_planned_at,reviewWindow,today) : t.is_review_assigned||taskAssignedTo(t,me?.id) || t.owner_id === me?.id || projects.find(p=>p.id===t.project_id)?.owner_id===me?.id); if(urgentOnly)v=v.filter(t=>!!t.is_urgent); if (section === '修改任务') v = v.filter(t => taskKind(t)==='revision'); if(section==='加修任务')v=v.filter(t=>taskKind(t)==='rework'); if(section==='待审核') v=v.filter(t=>t.can_review&&['待审核','已完成'].includes(t.status)); return ['我的任务','修改任务','加修任务'].includes(section)?v.filter(t=>matchesStartMonth(t.scheduled_at,taskMonth)):v; }, [tasks, section, me, projects,myMode,reviewWindow,today,taskMonth,query,urgentOnly]);
    const days = useMemo(() => { const valid = projects.flatMap(p => [p.start_date, p.final_date]).filter(Boolean).map(date); const start = valid.length ? new Date(Math.min(...valid.map(Number))) : new Date(); const end = valid.length ? new Date(Math.max(...valid.map(Number))) : new Date(); end.setDate(end.getDate() + 3); const out: Date[] = []; for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1))
        out.push(new Date(d)); return out.slice(0, 45); }, [projects]);
    const openProject = (p?: Project) => { setForm(p ? { ...p, dbId:p.id, expected_executor_quantities:p.executor_quantities,expected_allocation_version:p.allocation_version,project_tasks:tasks.filter(t=>t.project_id===p.id&&(p.can_allocate||taskAssignedTo(t,me?.id))),new_tasks:[],deleted_task_ids:[] } : { ...blankProject, project_tasks:[],new_tasks:[],deleted_task_ids:[],owner_id:me?.id||0,owner:me?.name||'',code: nextProjectCode(projects) }); setModal('项目'); }, openTask = (t?: Task) => { setForm(t ? { ...t, edit_completed:t.status==='已完成', dbId: t.id, expected_assignee_quantities:t.assignee_quantities, assignee_quantities:isSharedTask(t)?t.assignee_quantities:(/^\d+(\.\d{1,2})?$/.test(t.quantity||'')?{[t.assignee_id]:t.quantity}:{}), is_urgent: Boolean(t.is_urgent), task_kind:taskKind(t), assignee_emails: t.assignee_emails?.length?t.assignee_emails:t.assignee_email ? [t.assignee_email] : [] } : { ...blankTask, ...projectAllocationDefaults(selected||projects[0],members) }); setModal('任务'); }, openMember = (m?: Member) => { setForm(m ? { ...m } : { name: '', email: '', role: 'employee' }); setModal('员工'); };
    const openUrgentTask = () => { setForm({ ...blankTask, project_code: '', is_urgent: false, task_kind:'revision' }); setModal('任务'); };
    const openReworkTask=()=>{setForm({...blankTask,is_rework:true,task_kind:'rework'});setModal('任务');};
    const deleteMember = async () => { try { if(await requestMemberRemoval(me,members.find(m=>m.id===form.id),message=>confirm(message),sync))setModal(''); } catch(error) { alert(error instanceof Error?error.message:'删除人员失败，请重试'); } };
    const save = async () => { const action = modal === '项目' ? 'project.save' : modal === '任务' ? (form.edit_completed?'task.amend':'task.save') : form.id ? 'member.save' : 'member.create'; try { await sync({ action, [modal === '项目' ? 'project' : modal === '任务' ? 'task' : 'member']: form.edit_completed?{dbId:form.dbId,expected_version:form.completed_edit_version,additional_assignee_ids:form.additional_assignee_ids||[],title:form.title,quantity:form.quantity,scheduled_at:form.scheduled_at,due_at:form.due_at,notes:form.notes,assignee_quantities:isSharedTask(form)||form.additional_assignee_ids?.length?form.assignee_quantities:{}}:form }); setModal(''); } catch (error) { alert(error instanceof Error ? error.message : '保存失败，请稍后重试'); } };
    const deleteTask = async () => { if (!form.dbId || !confirm(`确认删除任务“${form.title}”？删除后无法恢复。`)) return; try{await sync({ action: 'task.delete', id: form.dbId }); setModal('');}catch(e){alert((e as Error).message);} };
    const remove = async (p: Project) => { if (confirm(`确认删除“${p.name}”？关联任务也会删除。`))
        await sync({ action: 'project.delete', id: p.id, code: p.code }); };
    const exportExcel = () => { const head = ['项目编号', '项目名称', '客户', '总张数', '项目负责人', '优先级', '项目状态', '项目执行人', '开始时间', '一稿时间', 'Final时间', '备注']; const rows = [...active,...completed].map(p => [p.code, p.name, p.client, quantityDisplay(p.total_count), p.owner, p.priority, p.status, p.executors, p.start_date, p.draft_date, p.final_date, p.notes]); const esc = exportCell; const csv = '\ufeff' + [head, ...rows].map(r => r.map(esc).join(',')).join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `C2CLAB项目_${projectMonth||'全部月份'}_${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href); };
    const rows = (items: Project[]) => items.map(p => <tr key={p.id} className={[selected?.id === p.id?'selected':'',p.progress_task_count===0?'project-unsplit':'',deadlineWarning(p)?'deadline-risk':''].join(' ')} onClick={() => setSelected(p)}><td><strong>{p.name}</strong><small>{p.code}{p.progress_task_count===0?' · 未拆分任务':''}</small></td><td>{quantityDisplay(p.total_count)}{p.quantity_warning&&<small className="quantity-warning-note">{p.quantity_warning}</small>}<small className="project-quantity-summary">{p.quantity_check?.confirmed?'负责人已核对':'待负责人核对'}</small>{deadlineWarning(p)&&<small className="deadline-note">{deadlineWarning(p)}</small>}</td><td>{p.owner || '未分配'}</td><td><span className={'priority ' + p.priority}>{p.priority}</span></td><td><span className={'status ' + p.status}>{p.status}</span></td><td><div className="people">{p.executors.split(/[、,]/).filter(Boolean).map((x,i) => <span key={x}>{x}{p.executor_quantities?.[p.executor_ids[i]]!==undefined?` · ${quantityDisplay(p.executor_quantities[p.executor_ids[i]])} 张`:''}</span>)}</div></td><td>{p.start_date}</td><td>{p.draft_date}</td><td>{p.can_see_final?p.final_date:'仅负责人可见'}{p.completion_preview_url && <div><a href={p.completion_preview_url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}>打开完成小图 ↗</a></div>}</td><td className="row-actions"><button onClick={e=>{e.stopPropagation();openProject(p);}}>{p.can_allocate?'编辑':'查看我的任务'}</button>{hasRole(me,'admin')&&<button className="delete" onClick={e => { e.stopPropagation(); remove(p); }}>删除</button>}{p.can_link&&<button onClick={async e=>{e.stopPropagation();const link=prompt('填写完成小图链接（不会自动完结项目）',p.completion_preview_url||'');if(link!==null)try{await sync({action:'project.link',id:p.id,link});}catch(e){alert((e as Error).message);}}}>填写小图链接</button>}{canClose(me)&&p.status!=='已完成'&&<button onClick={async e=>{e.stopPropagation();if(confirm('确认该项目最终交付并归档？需所有任务审核通过且已填写小图链接。'))try{await sync({action:'project.complete',id:p.id});}catch(e){alert((e as Error).message);}}}>确认项目完成</button>}</td></tr>);
    return <>
    {refreshError&&<div className="workflow-sync"><span role="status">{refreshError}</span><button onClick={()=>sync().catch(e=>setRefreshError((e as Error).message))}>刷新状态</button></div>}
    {feedback&&<div className="workflow-feedback" role="status">{feedback}<button aria-label="关闭操作提示" onClick={()=>setFeedback('')}>关闭</button></div>}
    <div hidden={!adminEntry||!testMembers.length} style={{background:'#fff3cd',padding:'10px 20px',color:'#523b00'}}>
      <label>本机测试身份（非正式登录） <select aria-label="本机测试身份" disabled={switchingIdentity} value={testIdentity} onChange={async e => {
          const next=e.target.value; setSwitchingIdentity(true); setModal(''); setSelected(null);
          try { await sync(undefined,next); setTestIdentity(next); setSection(next ? '我的任务' : '项目管理'); }
          catch { alert('切换失败，当前身份未改变'); } finally { setSwitchingIdentity(false); }
      }}><option value="">管理员测试视角</option>{testMembers.map(m=><option key={m.id} value={String(m.id)}>{m.name} · {roleName(m.role)}</option>)}</select></label>
      <span>　仅管理员可切换查看身份。</span>
    </div><main className="app-shell">
  <aside className="sidebar"><div className="brand"><img src="/c2clab-logo.png" alt="C2CLAB"/><div>C2CLAB<small>PROJECT WORKSPACE</small></div></div><nav>{(['项目管理','时间排期', ...(canViewExecutionLoad(me)?['员工负荷']:[]), ...(hasRole(me,'admin','coordinator','supervisor')?['全部任务']:[]), '我的任务','我的绩效', ...(showUrgentNavigation(me)?['修改任务']:[]), ...(hasRole(me,'admin','coordinator','supervisor')?['加修任务']:[]), ...(hasRole(me,'admin','reviewer')||projects.some(p=>p.can_allocate)?['待审核']:[]), ...(hasRole(me,'admin')?['微信协作','团队管理']:[])]).map((x, i) => <button key={x} className={section === x ? 'active' : ''} onClick={() => setSection(x)}><b>{{'项目管理':'▦','时间排期':'▤','员工负荷':'▥','全部任务':'✓','我的任务':'◉','我的绩效':'▥','加修任务':'＋','修改任务':'改','待审核':'审','微信协作':'⌁','团队管理':'♙'}[x]}</b>{x==='我的绩效'&&canPlan(me)?'员工绩效':x}{x === '修改任务' && <em>{tasks.filter(t => taskKind(t)==='revision' && t.status !== '已完成').length}</em>}</button>)}</nav><div className="team"><small>当前登录</small><strong>{me?.name || '正在识别账号'}</strong><span className="role">{roleName(me?.role || '')}</span><form action="/logout" method="post"><button type="submit">退出登录</button></form></div></aside>
  <section className="workspace"><header><div><h1>{section==='我的绩效'&&canPlan(me)?'员工绩效':section}</h1><p>{section === '时间排期' ? '查看项目执行周期和团队档期，判断能否插入新项目' : section === '我的任务' ? '仅显示当前登录账号每天需要完成的任务' : section === '团队管理' ? '内部员工与外包协作人员的花名册、权限与绩效' : section === '微信协作' ? '企业微信登录、任务卡片和每日提醒配置' : 'C2CLAB 项目与执行任务管理'}</p></div><div className="header-actions"><label className="search">⌕<input value={query} onChange={e => setQuery(e.target.value)} type="search" aria-label="搜索项目、任务、人员或备注" placeholder="搜索项目、任务、人员、备注"/></label>{section === '项目管理' && canPlan(me) && <button className="ghost" onClick={exportExcel}>⇩ 导出 Excel</button>}{hasRole(me,'admin','coordinator','supervisor')&&(section==='加修任务'?<button className="primary" onClick={openReworkTask}>＋ 新增加修任务</button>:section==='修改任务'?<button className="primary urgent-create" onClick={openUrgentTask}>＋ 新增修改任务</button>:canPlan(me)?<><button className="ghost" onClick={()=>openProject(selected||undefined)}>编辑项目与分配任务</button><button className="primary" onClick={()=>openProject()}>＋ 记录新项目</button></>:null)}<div className="user">{me?.name?.slice(0, 1) || '我'}</div></div></header>
  {linkedTaskId!==null&&<section className="linked-task-panel" aria-label="链接中的任务"><header><h2>任务详情</h2><button type="button" className="ghost" onClick={closeLinkedTask}>返回工作台</button></header>{loading?<p>正在打开任务…</p>:refreshError?<p role="alert">任务暂时无法加载，请检查网络后刷新。</p>:tasks.some(t=>t.id===linkedTaskId)?<InnerTaskList tasks={tasks.filter(t=>t.id===linkedTaskId)} projects={projects} sync={sync} editTask={mayManageTasks?openTask:undefined} showDue/>:<p role="alert">任务不存在或你没有查看权限，请联系项目负责人。</p>}</section>}
  {['我的任务','修改任务','加修任务'].includes(section)&&<StartMonthFilter value={taskMonth} onChange={value=>setTaskMonths(v=>({...v,[section]:value}))} label="任务开始月份" help={section==='修改任务'?'按修改任务开始月份筛选，包含已完成归档；修改保留记录，不计修图数量绩效。':'按任务开始月份核对绩效，包含该月已完成归档；加修按任务开始月份，不按旧项目日期计入。执行绩效请核对执行人列。'}/>}
  {section==='我的任务'&&hasRole(me,'reviewer','admin')&&<section className="review-schedule-tools">
    <div><button className={myMode==='all'?'active':''} onClick={()=>setMyMode('all')}>全部我的任务</button><button className={myMode==='review'?'active':''} onClick={()=>setMyMode('review')}>我的审图安排</button>{myMode==='review'&&<select aria-label="审图日期范围" value={reviewWindow} onChange={e=>setReviewWindow(e.target.value)}><option value="all">全部日期</option><option value="today">今天及逾期</option><option value="upcoming">接下来</option><option value="undated">未排期</option></select>}</div>
    {myMode==='review'&&<p>审图安排按任务截止日期筛选，正式提交后自动进入“待审核”。</p>}
    {!!unsplitReviews.length&&<div className="unsplit-review-list"><strong>已安排审图 · 尚未拆分任务</strong>{unsplitReviews.map(p=><article key={p.id}><b>{p.name}</b><small>等待统筹拆分，不进入待审核</small></article>)}</div>}
  </section>}
  {['全部任务','我的任务','修改任务','加修任务','待审核'].includes(section)&&<label className="urgent-priority-filter"><input type="checkbox" checked={urgentOnly} onChange={e=>setUrgentOnly(e.target.checked)}/>只看加急</label>}
  {loading ? <div className="empty">正在载入 C2CLAB 项目…</div> : section === '项目管理' ? <><StartMonthFilter value={projectMonth} onChange={setProjectMonth} label="项目开始月份" help="主表、已完成项目和项目导出跟随开始月份筛选；总览指标仍为全部数据。"/><ProjectOverview projects={projects} tasks={tasks} members={members} sync={sync} editTask={mayManageTasks?openTask:undefined} openProject={revealProject}/><div className="bar"><div className="view-tabs"><button className="active">项目主表</button><button onClick={() => setSection('时间排期')}>时间排期</button></div><select value={status} onChange={e => setStatus(e.target.value)}><option>全部状态</option><option>进行中</option><option>待审图</option><option>待客户反馈</option><option>修改中</option><option>加急</option><option>待开始</option><option>已完成</option></select></div><ProjectTable>{rows(active)}</ProjectTable><button className="completed-fold" onClick={() => setShowDone(!showDone)}><span>{showDone ? '▾' : '▸'} 已完成项目</span><b>{completed.length}</b><small>{showDone ? '点击收起' : '默认折叠'}</small></button>{showDone && <ProjectTable>{rows(completed)}</ProjectTable>}{selected && [...active,...completed].some(p=>p.id===selected.id) && <section className="project-detail" ref={projectDetailRef}><div className="detail-head"><div><span className="eyebrow">当前项目</span><h2>{selected.name}</h2><p>{selected.code} · {selected.start_date}{selected.can_see_final?` — ${selected.final_date}`:''} · {selected.executors}</p></div><button className="primary" onClick={() => openProject(selected)}>{selected.can_allocate?'编辑项目与任务':'查看我的任务'}</button></div><TaskList tasks={tasks.filter(t=>t.project_code===selected.code&&taskSearchMatch(t))} projects={projects} sync={sync} editTask={mayManageTasks?openTask:undefined} showDue/></section>}</> : section === '员工负荷' && canViewExecutionLoad(me) ? <ExecutionLoad members={members} tasks={tasks} projects={projects}/> : section === '时间排期' ? <Timeline projects={projects.filter(p => p.status !== '已完成'&&projectSearchMatch(p))} days={days}/> : section === '微信协作' ? <WeComCenter members={members} tasks={tasks}/> : section === '我的绩效' ? <PerformanceView key={me?.id} me={me} identity={testIdentity} adminEntry={adminEntry} sync={sync}/> : section === '团队管理' ? <StaffRoster members={members} projects={projects} tasks={tasks} me={me} sync={sync} openMember={openMember}/> : <TaskList key={section} tasks={visibleTasks} projects={projects} sync={sync} editTask={mayManageTasks ? openTask : undefined} sortable={section === '全部任务'} showDue={section === '修改任务'||section==='加修任务'} lanes={section==='我的任务'||section==='全部任务'}/>}</section>
  {modal && <Modal hideSave={modal==='项目'&&((!!form.dbId&&!form.can_allocate)||projectDraftOpen)} title={modal === '项目' ? (form.dbId ? (form.can_allocate?'编辑项目':'项目与我的任务') : '新建项目') : modal === '任务' ? (form.edit_completed?'编辑已完成任务资料':form.dbId ? '编辑任务' : '新增'+taskKindName(form)+'任务') : form.id ? '设置员工账号' : '添加员工'} close={() => setModal('')} save={save} remove={modal === '任务' && form.dbId && form.can_delete_task ? deleteTask : modal==='员工'&&canRemoveMember(me,members.find(m=>m.id===form.id))?deleteMember:undefined} removeLabel={modal==='员工'?'删除人员':'删除任务'} disabled={modal === '项目' ? (!form.name||projectSaving) : modal === '任务' ? !form.title || !form.assignee_name : !form.email || !form.name}>{modal === '项目' ? <ProjectForm disabled={projectSaving} form={form} setForm={setForm} readonly={!!form.dbId&&!form.can_allocate} taskSection={<ProjectTasks onDraftChange={setProjectDraftOpen} onSavingChange={setProjectSaving} form={form} setForm={setForm} project={projects.find(p=>p.id===form.dbId)||form} tasks={tasks.filter(t=>t.project_id===form.dbId&&(form.can_allocate||taskAssignedTo(t,me?.id)))} members={members.filter(m=>m.active===1)} me={me} editable={!form.dbId||!!form.can_allocate} sync={sync} makeDraft={()=>({...blankTask,...taskProjectDefaults(form),task_kind:form.status==='已完成'?'rework':'normal',is_rework:form.status==='已完成',title:form.name+'修图',scheduled_at:(form.start_date||today).slice(0,10)+'T09:00',due_at:form.draft_date?form.draft_date+'T18:00':''})} renderDraft={(draft,setDraft)=><ProjectTaskDraft draft={draft} setDraft={setDraft} members={members.filter(m=>m.active===1)}/>} renderActions={t=><TaskActions task={{...(tasks.find(current=>current.id===t.id)||t),can_manage_rework:false,can_delete_urgent:false,can_delete_task:false}} sync={sync} editTask={undefined}/>}/>} members={members.filter(m=>m.active===1)} canChangeOwner={canAllocate(me)} canEditFinal={hasRole(me,'admin','coordinator')||(!!form.dbId?!!form.can_see_final:form.owner_id===me?.id)}/> : modal === '任务' ? <TaskForm form={form} setForm={setForm} projects={projects.filter(p=>p.can_allocate)} members={members.filter(m=>m.active===1)}/> : <MemberForm form={form} setForm={setForm}/>}</Modal>}
 </main></>;
}
function StartMonthFilter({value,onChange,label,help}:{value:string;onChange:(v:string)=>void;label:string;help:string}){
 return <section className="start-month-filter"><div><label>{label}<input type="month" aria-label={label} value={value==='undated'?'':value} onChange={e=>onChange(e.target.value)}/></label><button className={!value?'active':''} onClick={()=>onChange('')}>全部月份</button><button className={value==='undated'?'active':''} onClick={()=>onChange('undated')}>未填开始时间</button><strong>{value==='undated'?'未填开始时间':value||'全部月份'}</strong></div><p>{help}</p></section>;
}
function ProjectOverview({projects,tasks,members,sync,editTask,openProject}:{projects:Project[];tasks:Task[];members:Member[];sync:(b:object)=>Promise<void>;editTask?: (t:Task)=>void;openProject:(p:Project)=>void}){
 const [expanded,setExpanded]=useState<OverviewKind|null>(null);
 const labels={ongoing:'进行中项目',pending:'待完成任务',urgent:'加急优先'};
 const items=expanded?overviewItems(expanded,projects,tasks):null;
 const tile=(kind:OverviewKind,hint:string)=><article><button type="button" className="summary-open" aria-expanded={expanded===kind} aria-controls="overview-expanded" onClick={()=>setExpanded(v=>v===kind?null:kind)}><span>{labels[kind]}</span><b className={kind==='urgent'?'danger':''}>{overviewItems(kind,projects,tasks).count}</b><small>{hint} · {expanded===kind?'点击收起':'点击展开'}</small></button></article>;
 return <><div className="summary">{tile('ongoing','团队实时项目')}{tile('pending','个人任务与团队共同任务')}<article><span>团队成员</span><b>{members.filter(m=>m.active===1).length}/40</b><small>管理 {members.filter(m=>m.active===1&&memberGroup(m)==='管理').length} · 内部 {members.filter(m=>m.active===1&&memberGroup(m)==='内部员工').length} · 线上 {members.filter(m=>m.active===1&&memberGroup(m)==='线上团队').length} · 外包 {members.filter(m=>m.active===1&&memberGroup(m)==='外包协作').length}</small></article>{tile('urgent','优先处理')}</div>{expanded&&items&&<section id="overview-expanded" className="overview-expanded"><header><div><h2>{labels[expanded]} · {items.count}</h2><p>全部可见数据，与上方数字一致；不受月份和搜索筛选影响。</p></div><button onClick={()=>setExpanded(null)}>收起</button></header>{items.projects.map(({project:p,tasks:ts})=><details key={p.id} className="overview-project"><summary><strong>{p.name}</strong><span>{p.code} · {ts.length} 项未完成任务</span></summary><div className="overview-project-body"><p>负责人：{p.owner||'未分配'} · 执行人：{p.executors||'未分配'}</p><button onClick={()=>openProject(p)}>打开项目详情</button>{ts.length?<TaskList tasks={ts} projects={projects} sync={sync} editTask={editTask} showDue={expanded==='urgent'}/>:<p>暂无未完成任务；可打开项目详情查看或拆分任务。</p>}</div></details>)}{!!items.standalone.length&&<details className="overview-project" open><summary><strong>未关联项目的任务</strong><span>{items.standalone.length} 项</span></summary><TaskList tasks={items.standalone} projects={projects} sync={sync} editTask={editTask} showDue={expanded==='urgent'}/></details>}{!items.count&&<p className="overview-empty">暂无{labels[expanded]}</p>}</section>}</>;
}

function ProjectTable({ children }: {
    children: React.ReactNode;
}) { return <div className="table-wrap"><table><thead><tr><th>项目名称</th><th>总张数</th><th>负责人</th><th>优先级</th><th>状态</th><th>执行人</th><th>开始时间</th><th>一稿时间</th><th>Final时间</th><th>操作</th></tr></thead><tbody>{children}</tbody></table></div>; }
function Timeline({ projects, days }: {
    projects: Project[];
    days: Date[];
}) { const scrollRef=useRef<HTMLDivElement>(null); const first = days[0]; const col = (s: string) => Math.max(0, Math.round((date(s).getTime() - first.getTime()) / 86400000)); return <section className="timeline"><div className="timeline-top"><div><b>团队总排期</b><small>横向查看项目执行周期与交付重叠</small></div><div className="timeline-legend"><span>进行中</span><span>待开始</span><span>加急</span></div></div><div className="timeline-scroll-tools"><span>左侧项目／执行人固定，日历可左右滑动</span><button type="button" aria-label="日历向左滚动" onClick={()=>scrollRef.current?.scrollBy({left:-440,behavior:'smooth'})}>← 向前</button><button type="button" aria-label="日历向右滚动" onClick={()=>scrollRef.current?.scrollBy({left:440,behavior:'smooth'})}>向后 →</button></div><div className="gantt-scroll" ref={scrollRef} tabIndex={0} role="region" aria-label="项目时间排期，可左右滚动"><div className="gantt-head" style={{ gridTemplateColumns: `190px repeat(${days.length},44px)` }}><b>项目 / 执行人</b>{days.map(d => <span key={d.toISOString()} className={d.getDay() === 0 || d.getDay() === 6 ? 'weekend' : ''}>{d.getMonth() + 1}/{d.getDate()}<small>{'日一二三四五六'[d.getDay()]}</small></span>)}</div>{projects.map(p => { const start = col(p.start_date || days[0].toISOString().slice(0, 10)); const end = col(p.final_date || p.start_date); return <div className={'gantt-row '+(p.progress_task_count===0?'project-unsplit':'')} key={p.id} style={{ gridTemplateColumns: `190px repeat(${days.length},44px)` }}><div className="gantt-name"><b>{p.name}{p.progress_task_count===0?' · 未拆分任务':''}</b><small>{p.executors || '未分配'} · {quantityDisplay(p.total_count)}</small></div>{days.map(d => <i key={d.toISOString()} className={d.getDay() === 0 || d.getDay() === 6 ? 'weekend' : ''}/>)}{p.can_see_final&&<button className={'gantt-bar ' + p.status} style={{ gridColumn: `${start + 2} / span ${Math.max(1, end - start + 1)}` }} title={`${p.start_date} 至 ${p.final_date}`}><span>{p.status}</span></button>}{!p.can_see_final&&<span style={{gridColumn:'2 / -1',gridRow:1,fontSize:14,padding:8}}>项目周期仅负责人、统筹及管理员可见</span>}</div>; })}</div><div className="capacity-tip"><b>插单判断</b><span>同一时间重叠项目越多，团队负荷越高；加急项目用红色显示，可优先检查执行人是否重复。</span></div></section>; }
function PerformanceView({me,identity,adminEntry,sync}:{me:Member|null;identity:string;adminEntry:boolean;sync:(body:object)=>Promise<void>}){
 const [data,setData]=useState<{members:Member[];projects:Project[];tasks:Task[]}|null>(null),[error,setError]=useState('');
 useEffect(()=>{let alive=true;const controller=new AbortController();const refresh=async()=>{if(document.visibilityState==='hidden')return;try{const response=await fetch('/api/data',{method:'POST',headers:{'content-type':'application/json',...(adminEntry&&identity?{'x-c2clab-test-member':identity}:{})},body:JSON.stringify({action:'performance.read'}),signal:controller.signal});const result=await response.json() as {message?:string;members:Member[];projects:Project[];tasks:Task[]};if(!response.ok)throw Error(result.message||'绩效读取失败');if(alive){setData(result);setError('');}}catch(error){if(alive)setError((error as Error).message);}};refresh();const timer=window.setInterval(refresh,10000);return()=>{alive=false;controller.abort();window.clearInterval(timer);};},[me?.id,identity,adminEntry]);
 if(error)return <p role="alert">{error}</p>;
 if(!data)return <p>正在读取绩效…</p>;
 return <StaffRoster performanceOnly members={data.members} projects={data.projects} tasks={data.tasks} me={me} sync={sync} openMember={()=>{}}/>;
}
function StaffRoster({ members, projects, tasks, me, sync, openMember,performanceOnly=false }: {
    performanceOnly?:boolean;
    members: Member[];
    projects: Project[];
    tasks: Task[];
    me: Member | null;
    sync: (b: object) => Promise<void>;
    openMember: (m?: Member) => void;
}) {
    members=canPlan(me)?members:members.filter(m=>m.id===me?.id);
    const [personId, setPersonId] = useState<number>(members[0]?.id || 0);
    const [month, setMonth] = useState(chinaDay(new Date().toISOString()).slice(0, 7));
    const [picked, setPicked] = useState<number[]>([]);
    const [handoverTo,setHandoverTo]=useState('');
    const [resetOpen,setResetOpen]=useState(false);
    const [nextPassword,setNextPassword]=useState('');
    const [nextPasswordAgain,setNextPasswordAgain]=useState('');
    const person = members.find(m => m.id === personId) || members[0];
    const personTasks = tasks.filter(t => person && taskAssignedTo(t,person.id));
    const performanceTasks = personTasks.filter(countsForPerformance);
    const monthTasks = monthlyExecution(performanceTasks,person?.id||0,month);
    const undatedTasks = performanceTasks.filter(t => !t.scheduled_at);
    const excludedMonthCount = personTasks.filter(t=>!countsForPerformance(t)&&(t.scheduled_at||'').startsWith(month)).length;
    const standaloneTasks = monthTasks.filter(t => !projects.some(p => p.code === t.project_code));
    const reviewItems = reviewProjects(person?.id||0,projects,tasks.filter(countsForPerformance),month);
    const missingReviewDates=reviewProjects(person?.id||0,projects,tasks.filter(countsForPerformance),'').length;
    const monthProjects = projects.filter(p => monthTasks.some(t => t.project_id === p.id)||reviewItems.some(r=>r.id===p.id));
    const monthProjectKey = monthProjects.map(p => p.id).join(',');
    useEffect(() => { setPicked(monthProjectKey ? monthProjectKey.split(',').map(Number) : []); }, [personId, month, monthProjectKey]);
    useEffect(() => { setResetOpen(false); setNextPassword(''); setNextPasswordAgain(''); }, [personId]);
    const exportTasks = monthTasks;
    const exportPerformance = () => {
        const head = ['绩效类别', '员工', '开始月份', '项目编号', '项目名称', '任务编号', '任务名称', '任务类型', '负责人', '个人实际数量', '任务状态', '开始时间', '截止时间', '备注', '共同任务总量', '共同执行人员'];
        const rows = exportTasks.map(t => {
            const p = projects.find(p => p.code === t.project_code);
            return [isSharedTask(t)?'线上共同任务':'执行任务', person.name, month, t.project_code, p?.name || '临时任务（不关联项目）', t.id, t.title, taskKindName(t)+(t.is_urgent?' · 加急':''), t.owner_name || p?.owner || '', quantityDisplay(personalQuantity(t,person.id)), t.status, t.scheduled_at, t.due_at, t.notes,isSharedTask(t)?quantityDisplay(t.quantity):'',isSharedTask(t)?t.assignee_name:''];
        });
        for(const p of reviewItems) rows.push(['审图项目',person.name,month,p.code,p.name,'','项目审图','审图项目',p.owner,quantityDisplay(p.total_count),p.status,p.start_date,p.final_date,p.notes]);
        const esc = (v: unknown) => {
            const value = String(v ?? '');
            const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
            return '"' + safe.replaceAll('"', '""') + '"';
        };
        const csv = '\ufeff' + [head, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `C2CLAB_${person.name}_${month}_绩效任务明细.csv`; a.click(); URL.revokeObjectURL(a.href);
    };
    const removeMember = async (m: Member) => { const online=memberGroup(m)==='线上团队'; if (confirm(m.active ? (online?`删除线上人员“${m.name}”？将移入历史人员档案，不再可分配新任务；项目、任务和绩效保留，未完成工作需单独交接，可恢复。`:`停用“${m.name}”的访问权限？历史数据保留，未完成工作需单独交接。`) : `恢复“${m.name}”的人员档案？`)) try{await sync({ action: m.active&&online?'member.delete':'member.active', id: m.id,active:!m.active });}catch(e){alert((e as Error).message);} };
    return <section className="staff-console"><div className="roster-head"><div><b>{performanceOnly?(canPlan(me)?'员工月度绩效':'我的月度绩效'):'员工花名册'}</b><small>{performanceOnly?(canPlan(me)?'可按人员和月份查看、导出':'仅显示本人任务与绩效'):`${members.filter(m=>m.active===1).length}/40 人 · 管理员可增减及设置权限`}</small></div>{(hasRole(me,'admin')&&!performanceOnly) && members.filter(m=>m.active===1).length < 40 && <button className="primary" onClick={() => openMember()}>＋ 添加员工</button>}</div><div className={canPlan(me)?"staff-layout":"staff-layout self-performance"}>{canPlan(me)&&<StaffGroups members={members} tasks={tasks} personId={person?.id} select={setPersonId}/>}{person && <div className="staff-detail"><div className="staff-profile"><div><h2>{person.name}</h2><p>{person.email.endsWith('@c2clab.internal') ? (hasRole(person,'team')?'线上人员档案（未开通登录）':'待绑定真实登录邮箱') : person.email} · {roleName(person.role)}</p></div>{(hasRole(me,'admin')&&!performanceOnly) && <div><button className="ghost" onClick={() => openMember(person)}>编辑</button><button className="ghost" type="button" onClick={()=>{setResetOpen(true);setNextPassword('');setNextPasswordAgain('');}}>重置密码</button>{person.active===1&&<button className="danger-button" disabled={!canRemoveMember(me,person)} title={person.id===me?.id?'不能删除当前登录的自己':'移入历史人员档案，保留项目和任务'} onClick={async()=>{try{await requestMemberRemoval(me,person,message=>confirm(message),sync);}catch(error){alert(error instanceof Error?error.message:'删除人员失败，请重试');}}}>删除人员</button>}{(!person.active||memberGroup(person)!=='线上团队')&&<button className="danger-button" disabled={person.id===me?.id} onClick={() => removeMember(person)}>{person.active?'停用账号':'恢复人员'}</button>}</div>}</div>{resetOpen&&<form className="performance-bar" onSubmit={async event=>{event.preventDefault();if(nextPassword.length<12||nextPassword.length>128){alert('密码需要 12 到 128 个字符');return;}if(nextPassword!==nextPasswordAgain){alert('两次输入的密码不一致');return;}try{await sync({action:'member.resetPassword',id:person.id,password:nextPassword});setResetOpen(false);setNextPassword('');setNextPasswordAgain('');alert(person.id===me?.id?'密码已重置。当前登录已失效，请用新密码重新登录。':'密码已重置。对方需要用新密码重新登录。');}catch(error){alert(error instanceof Error?error.message:'重置密码失败，请重试');}}}><label>新密码<input type="password" autoComplete="new-password" value={nextPassword} minLength={12} maxLength={128} onChange={event=>setNextPassword(event.target.value)}/></label><label>再次输入<input type="password" autoComplete="new-password" value={nextPasswordAgain} minLength={12} maxLength={128} onChange={event=>setNextPasswordAgain(event.target.value)}/></label><button className="primary" type="submit">确认重置</button><button className="ghost" type="button" onClick={()=>setResetOpen(false)}>取消</button></form>}{(hasRole(me,'admin')&&!performanceOnly)&&<div className="performance-bar"><label>交接未完成任务<select value={handoverTo} onChange={e=>setHandoverTo(e.target.value)}><option value="">选择接手人员</option>{members.filter(m=>m.active===1&&m.id!==person.id).map(m=><option key={m.id} value={m.id}>{m.name} · #{m.id}</option>)}</select></label><button className="ghost" disabled={!handoverTo} onClick={async()=>{if(confirm('只转交此人未完成的执行任务；待审核任务需接手人重新提交。已完成任务和历史绩效不变。'))try{await sync({action:'member.handover',from_id:person.id,to_id:Number(handoverTo)});setHandoverTo('');}catch(e){alert((e as Error).message);}}}>确认交接</button></div>}<div className="performance-bar"><label>开始月份<input type="month" value={month} onChange={e => setMonth(e.target.value)}/></label><div><b>{monthProjects.length}</b><small>参与项目</small></div><div><b>{monthTasks.length}</b><small>执行任务</small></div><div><b>{monthTasks.filter(t => t.status === '已完成').length}</b><small>执行已完成</small></div><div><b>{reviewItems.length}</b><small>审图项目</small></div><button className="primary" disabled={!exportTasks.length&&!reviewItems.length} onClick={exportPerformance}>导出绩效 Excel</button></div><p className="field-help">按任务开始月份计入，跨月完成不改变归属。未填开始时间：{undatedTasks.length} 条，待补充后计入；本月临时任务：{standaloneTasks.length} 条，自动包含在导出中。普通修图和加修按任务开始月份计入；加急不改变绩效规则。本月修改任务 {excludedMonthCount} 条，保留工作记录，不计入修图数量绩效。</p><p className="field-help">线上共同任务按个人实际数量导出，未填为待填写，不按任务总量重复计个人绩效。审图绩效按项目开始月份计入，同一项目只计一次；导出中与执行任务分行标记，未完成项目保留真实状态。缺少开始日期的审图项目：{missingReviewDates} 个，暂不计入月份。</p><div className="performance-projects"><div className="performance-title"><b>本月计入绩效的项目</b><small>全部计入 {monthProjects.length} 个项目</small></div>{monthProjects.length ? monthProjects.map(p => { const ts = monthTasks.filter(t => t.project_code === p.code); return <label key={p.id}><input type="checkbox" checked disabled aria-label="本月项目自动计入绩效"/><div><b>{p.name}</b><small>{p.code} · Final {p.final_date}</small></div><span>{ts.length>0?`${ts.filter(t => t.status === '已完成').length}/${ts.length} 执行完成`:''}{reviewItems.some(r=>r.id===p.id)?` · 审图项目 · ${p.status}`:''}</span></label>; }) : <div className="no-record">该员工本月暂无项目记录</div>}</div><div className="all-person-tasks"><b>{person.name} 的全部任务</b>{personTasks.map(t => <article key={t.id}><span className={t.status === '已完成' ? 'task-done' : ''}>{t.status === '已完成' ? '✓' : '○'}</span><div><strong>{t.title}{taskKind(t)!=='normal'?' · '+taskKindName(t):''}</strong><small>{projects.find(p => p.code === t.project_code)?.name || t.project_code}</small></div><time>{t.scheduled_at ? `开始：${t.scheduled_at.replace('T', ' ')}` : '开始时间待补充（未计入绩效）'}</time></article>)}</div></div>}</div></section>;
}
function WeComCenter({ members: roster, tasks }: { members: Member[]; tasks: Task[] }) {
    // Same live roster as team management; historical archives stay out of access lists.
    const members = roster.filter(m => m.active === 1);
    const internal = members.filter(m => m.role !== 'vendor');
    const vendors = members.filter(m => m.role === 'vendor');
    const pending = tasks.filter(t => t.status !== '已完成');
    return <section className="wecom-console">
      <div className="wecom-hero"><div className="wecom-mark">企</div><div><span>C2CLAB × 企业微信</span><h2>微信协作中心</h2><p>让内部员工和外包人员从企业微信进入工作台，并接收与自己有关的任务。</p></div><span className="connection pending">待接入企业参数</span></div>
      <div className="wecom-stats"><article><span>内部成员</span><b>{internal.length}</b><small>扫码登录 · 完整协作</small></article><article><span>外包协作</span><b>{vendors.length}</b><small>仅查看被分配任务</small></article><article><span>今日待发送</span><b>{pending.length}</b><small>接入后自动生成任务卡片</small></article><article><span>通知异常</span><b>0</b><small>失败记录会集中显示</small></article></div>
      <div className="wecom-grid"><div className="wecom-panel"><div className="panel-title"><div><b>企业微信接入</b><small>管理员完成一次配置，成员即可扫码登录</small></div><button className="primary" disabled>配置企业参数</button></div>{[['1','创建企业微信自建应用','获取 CorpID、AgentID 与 Secret'],['2','设置可信域名','绑定 work.ohcolours.com 与授权回调'],['3','同步通讯录身份','将企业微信 UserID 与花名册人员对应'],['4','开启任务通知','新建、加急、临期和超期自动提醒']].map(x => <article className="setup-step" key={x[0]}><i>{x[0]}</i><div><b>{x[1]}</b><small>{x[2]}</small></div><span>{x[0] === '1' ? '待配置' : '未开始'}</span></article>)}</div>
      <div className="wecom-panel"><div className="panel-title"><div><b>默认通知规则</b><small>任务只通知执行人，避免泄露其他项目</small></div><span className="rule-tag">建议配置</span></div>{[['新建任务','立即发送给执行人'],['加急标记','建议优先通知执行人'],['截止提醒','截止前 24 小时提醒'],['每日清单','工作日 09:30 汇总'],['超期任务','执行人 + Cindy 同时收到']].map(x => <label className="notify-rule" key={x[0]}><span className="fake-switch on"></span><div><b>{x[0]}</b><small>{x[1]}</small></div></label>)}</div></div>
      <div className="wecom-panel member-matrix"><div className="panel-title"><div><b>成员接入矩阵</b><small>内部与外包使用不同的数据范围</small></div><button className="ghost" onClick={() => window.print()}>导出接入清单</button></div><div className="matrix-head"><span>成员</span><span>身份</span><span>登录方式</span><span>可见范围</span><span>企业微信</span></div>{members.map(m => <div className="matrix-row" key={m.id}><span><i>{m.name.slice(0,1)}</i><b>{m.name}</b></span><span>{roleName(m.role)}</span><span>企业微信扫码</span><span>{m.role === 'admin' ? '全部项目与人员' : m.role === 'vendor' ? '仅自己的任务' : '自己的任务和参与项目'}</span><em>待绑定 UserID</em></div>)}</div>
    </section>;
}
function TaskList(props: {
    tasks: Task[];
    projects: Project[];
    sync: (b: object) => Promise<void>;
    editTask?: (task: Task) => void;
    sortable?: boolean;
    showDue?: boolean;
    lanes?: boolean;
}) {
    const [showArchived, setShowArchived] = useState(false);
    const [view,setView]=useState<'cards'|'table'>('cards');
    const pendingTasks = props.tasks.filter(task => task.status !== '已完成');
    const archivedTasks = props.tasks.filter(task => task.status === '已完成');
    return <>
      <div className="task-view-switch" role="group" aria-label="任务呈现方式"><button aria-pressed={view==='cards'} className={view==='cards'?'active':''} onClick={()=>setView('cards')}>卡片</button><button aria-pressed={view==='table'} className={view==='table'?'active':''} onClick={()=>setView('table')}>简表</button><span>待处理 {pendingTasks.length} · 已完成 {archivedTasks.length} · 共 {props.tasks.length} 条</span></div>
      {view==='cards'?(props.lanes?<TaskLanes {...props} tasks={pendingTasks}/>:<InnerTaskList {...props} tasks={pendingTasks}/>):<SimpleTaskTable {...props} tasks={pendingTasks}/>}
      {!props.tasks.length&&<p className="empty-task-archive">当前筛选条件下暂无任务</p>}
      <button className="task-archive-toggle" onClick={() => setShowArchived(value => !value)}>
        <span>{showArchived ? '▾' : '▸'} 已完成归档</span>
        <b>{archivedTasks.length}</b>
        <small>{showArchived ? '点击收起' : '点击展开'}</small>
      </button>
      {showArchived && <section className="completed-task-archive">
        {archivedTasks.length
          ? (view==='cards'?<InnerTaskList {...props} tasks={archivedTasks}/>:<SimpleTaskTable {...props} tasks={archivedTasks}/>)
          : <div className="empty-task-archive">暂无已完成任务</div>}
      </section>}
    </>;
}

function TaskLanes(props:{tasks:Task[];projects:Project[];sync:(b:object)=>Promise<void>;editTask?:(t:Task)=>void;sortable?:boolean;showDue?:boolean}){
 const [order,setOrder]=useState<'asc'|'desc'>('asc');
 const today=chinaDay(new Date().toISOString());
 const lanes=[{key:'today',label:'今日待办',hint:'今天及逾期待办 · 未排期'},{key:'ongoing',label:'进行中',hint:'已开始执行 · 待审核 · 待修改'},{key:'urgent',label:'加急优先',hint:'优先处理的未完成任务'}] as const;
 const future=props.tasks.filter(t=>taskLane(t,today)==='upcoming');
 return <><div className="lane-toolbar"><p>按当前任务状态自动归类，每条任务只出现一次；加急优先归入加急列。</p>{props.sortable&&<select aria-label="看板按截止时间排序" value={order} onChange={e=>setOrder(e.target.value as 'asc'|'desc')}><option value="asc">截止时间：从近到远</option><option value="desc">截止时间：从远到近</option></select>}</div><div className="task-lanes">{lanes.map(l=>{const items=props.tasks.filter(t=>taskLane(t,today)===l.key);return <section className={'task-lane lane-'+l.key} key={l.key}><header><div><h2>{l.label}<span>{items.length}</span></h2><p>{l.hint}</p></div></header>{items.length?<InnerTaskList {...props} tasks={items} sortable={false} forcedOrder={order}/>:<p className="lane-empty">暂无{l.label}</p>}{l.key==='today'&&future.length>0&&<details className="upcoming-tasks"><summary>后续待办 · {future.length} 项</summary><InnerTaskList {...props} tasks={future} sortable={false} forcedOrder={order}/></details>}</section>;})}</div></>;
}

function SimpleTaskTable({tasks,projects,sync,editTask,sortable=false,showDue=false}:{tasks:Task[];projects:Project[];sync:(b:object)=>Promise<void>;editTask?:(t:Task)=>void;sortable?:boolean;showDue?:boolean}){
 const [expanded,setExpanded]=useState<number|null>(null);
 const [order,setOrder]=useState<'asc'|'desc'>('asc');
 const sorted=[...tasks].sort((a,b)=>{
  if(!a.due_at)return b.due_at?1:0;
  if(!b.due_at)return -1;
  const delta=new Date(a.due_at).getTime()-new Date(b.due_at).getTime();
  return order==='asc'?delta:-delta;
 });
 const date=(value?:string|null)=>value?.replace('T',' ')||'未填写';
 return <section className="simple-task-view">
  {sortable&&<div className="task-board-tools"><select aria-label="简表按截止时间排序" value={order} onChange={e=>setOrder(e.target.value as 'asc'|'desc')}><option value="asc">截止时间：从近到远</option><option value="desc">截止时间：从远到近</option></select></div>}
  <div className="simple-task-scroll"><table className="simple-task-table"><thead><tr><th scope="col">任务 / 项目</th><th scope="col">执行人</th><th scope="col">负责人</th><th scope="col">审图人</th><th scope="col">数量</th><th scope="col">开始时间</th><th scope="col">状态</th><th scope="col">{showDue?'截止时间':'一稿时间'}</th><th scope="col">操作</th></tr></thead><tbody>
  {sorted.map(t=>{const p=projects.find(p=>p.code===t.project_code);return <Fragment key={t.id}>
   <tr className={[t.status==='待审核'?'simple-review-pending':t.status==='待修改'?'simple-review-rejected':'',deadlineWarning(p,t)?'deadline-risk':''].join(' ')}>
    <td><strong>{t.title}</strong>{deadlineWarning(p,t)&&<small className="deadline-note">{deadlineWarning(p,t)}</small>}{(taskKind(t)!=='normal'||!!t.is_urgent)&&<small className="simple-kind">{[taskKind(t)!=='normal'?taskKindName(t):'',t.is_urgent?'加急':''].filter(Boolean).join(' · ')}</small>}<small>{p?.name||'独立任务'}</small><div className="simple-inline-notes"><b>备注</b><p>{t.notes||'暂无备注'}</p></div></td><td>{isSharedTask(t)?'共同执行':t.assignee_name||'未分配'}<TeamQuantities task={t} sync={sync}/></td><td>{t.owner_name||p?.owner||'未设置'}</td><td>{t.effective_reviewer_name||'未指定'}</td><td>{quantityDisplay(t.quantity,'未填写')}</td><td>{date(t.scheduled_at)}</td><td><span className={'task-state '+t.status}>{t.status}</span></td><td>{date((showDue||taskKind(t)!=='normal')?t.due_at:p?.draft_date)}</td>
    <td><button aria-expanded={expanded===t.id} aria-controls={'task-detail-'+t.id} onClick={()=>setExpanded(expanded===t.id?null:t.id)}>{expanded===t.id?'收起':'展开'}</button>{editTask&&t.can_edit_task&&t.status!=='待审核'&&<button aria-label={'编辑任务：'+t.title} onClick={()=>editTask(t)}>{t.status==='已完成'?'编辑资料':'编辑'}</button>}</td>
   </tr>
   {expanded===t.id&&<tr id={'task-detail-'+t.id} className="simple-task-detail"><td colSpan={9}><div className="simple-detail-content"><div>{t.review_note&&<div className="review-note"><b>审核意见 · {t.reviewed_by}</b><p>{t.review_note}</p></div>}</div></div><TaskActions task={t} sync={sync} editTask={editTask}/></td></tr>}
  </Fragment>;})}
  </tbody></table></div>
 </section>;
}

function InnerTaskList({ tasks, projects, sync, editTask, sortable = false, showDue = false, forcedOrder }: {
    tasks: Task[];
    projects: Project[];
    sync: (b: object) => Promise<void>;
    editTask?: (task: Task) => void;
    sortable?: boolean;
    showDue?: boolean;
    forcedOrder?: 'asc'|'desc';
}) { const [timeSort, setTimeSort] = useState<"asc" | "desc">("asc"); const orderedTasks = useMemo(() => [...tasks].sort((a, b) => { if (!a.due_at && !b.due_at) return 0; if (!a.due_at) return 1; if (!b.due_at) return -1; const difference = new Date(a.due_at).getTime() - new Date(b.due_at).getTime(); return (forcedOrder??timeSort) === "asc" ? difference : -difference; }), [tasks, timeSort, forcedOrder]); return <><div className="task-head"><div><button className="active">任务看板</button></div><div className="task-board-tools"><span>{tasks.filter(t => t.status !== '已完成').length} 项待处理 · 共 {tasks.length} 项</span>{sortable && <select value={timeSort} onChange={e => setTimeSort(e.target.value as "asc" | "desc")} aria-label="按截止时间排序"><option value="asc">截止时间：从近到远</option><option value="desc">截止时间：从远到近</option></select>}</div></div><div className="task-board">{orderedTasks.map(t => { const p = projects.find(x => x.code === t.project_code); return <article key={t.id} className={[t.status === '已完成' ? 'done' : t.status==='待审核'?'review-pending':t.status==='待修改'?'review-rejected':'',deadlineWarning(p,t)?'deadline-risk':''].join(' ')}><div className="task-card-head"><span className="check" aria-label={t.status}>{t.status === '已完成' ? '✓' : t.status === '待审核' ? '审' : t.status === '待修改' ? '改' : '○'}</span><div><h3>{t.title}{taskKind(t)!=='normal'&&<em>{taskKindName(t)}</em>}{!!t.is_urgent&&<em>加急</em>}</h3><p>{p?.name || (taskKindName(t)+'任务 · 未关联项目')}</p>{deadlineWarning(p,t)&&<small className="deadline-note">{deadlineWarning(p,t)}</small>}</div>{editTask && t.can_edit_task && t.status!=='待审核' ? <button className="more" title="编辑任务" aria-label={`编辑任务：${t.title}`} onClick={() => editTask(t)}>•••</button> : null}</div><div className="task-card-fields"><div><span>执行人员</span><b>{isSharedTask(t)?`共同执行 · ${t.assignee_ids.length} 人`:t.assignee_name || '未分配'}</b></div><div><span>负责人</span><b>{t.owner_name || p?.owner || '未设置'}</b></div><div><span>审图人</span><b>{t.effective_reviewer_name||'未指定'}</b></div><div><span>开始时间</span><b>{t.scheduled_at?.replace('T',' ')||'未填写'}</b></div><div><span>任务数量</span><b>{quantityDisplay(t.quantity,'未填写')}</b></div><div><span>{(showDue||taskKind(t)!=='normal') ? '截止时间' : '一稿时间'}</span><b>{(showDue||taskKind(t)!=='normal') ? (t.due_at?.replace('T', ' ') || '未设置') : (p?.draft_date || '—')}</b></div></div><TeamQuantities task={t} sync={sync}/><div className="task-note"><span>备注</span><p>{t.notes||'暂无备注'}</p></div>{t.review_note&&<div className="review-note"><b>审核意见 · {t.reviewed_by}</b><p>{t.review_note}</p></div>}<TaskActions task={t} sync={sync} editTask={editTask}/></article>; })}</div></>; }
function TeamQuantities({task:t,sync}:{task:Task;sync:(b:object)=>Promise<void>}){
 const [values,setValues]=useState<Record<string,string>>(t.assignee_quantities||{});
 const [base,setBase]=useState<Record<string,string>>(t.assignee_quantities||{});
 const [dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const serialized=JSON.stringify(t.assignee_quantities||{});
 useEffect(()=>{if(!dirty){setValues(t.assignee_quantities||{});setBase(t.assignee_quantities||{});}},[serialized,dirty]);
 if(!isSharedTask(t))return null;
 const members=t.assignee_members||[];
 return <details className="team-quantities task-team"><summary>共同执行 · {members.length} 人 · 个人实际数量</summary><p>共同任务总量：{quantityDisplay(t.quantity,'未填写')}。绩效仅计各人填写的实际数量。</p>{members.map(m=><label key={m.id}><span>{m.name}</span>{t.can_manage_quantities?<input type="number" min="0" step="1" inputMode="numeric" aria-label={m.name+'实际完成数量'} placeholder="待填写" value={values[m.id]??''} disabled={busy} onChange={e=>{setDirty(true);setValues({...values,[m.id]:e.target.value});}}/>:<b>{quantityDisplay(personalQuantity(t,m.id))}</b>}</label>)}{t.can_manage_quantities&&<div><button type="button" disabled={!dirty||busy} onClick={async()=>{setBusy(true);setError('');try{await sync({action:'task.quantities',id:t.id,quantities:values,expected_quantities:base});setDirty(false);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{busy?'保存中…':'保存个人数量'}</button>{dirty&&<button type="button" disabled={busy} onClick={()=>{setDirty(false);setError('');}}>取消修改／读取最新</button>}</div>}{error&&<p role="alert">{error}</p>}</details>;
}
function TaskActions({task:t,sync,editTask}:{task:Task;sync:(b:object)=>Promise<void>;editTask?:(t:Task)=>void}){
 const [busy,setBusy]=useState(false);
 const act=async(body:object)=>{setBusy(true);try{await sync(body);}catch(e){alert((e as Error).message);}finally{setBusy(false);}};
 return <div className="review-actions">
 <TaskShareButton task={t}/>
 {isSharedTask(t)&&t.can_manage_quantities&&<button className="ghost" disabled={busy} onClick={()=>{if(confirm("按已填写的个人整数数量拆为独立任务，保留原审核状态；个人数量合计必须等于原任务总量。确认拆分？"))act({action:"task.split",id:t.id,expected_version:t.split_version});}}>拆为个人任务</button>}
 {t.status==='已完成'&&t.can_edit_task&&editTask&&<button className="ghost" disabled={busy} onClick={()=>editTask(t)}>编辑资料</button>}
 {t.can_edit_task&&editTask&&t.status!=='已完成'&&<button className="ghost" disabled={busy} onClick={()=>{if(t.status==='待审核'&&!confirm('保存修改后需重新提交审核，是否继续？'))return;editTask(t);}}>编辑{taskKindName(t)}任务</button>}
 {t.can_delete_task&&<button className="danger-button" disabled={busy} onClick={()=>{if(confirm('确认删除“'+t.title+'”？'+(t.project_id?'关联项目保留，可在项目编辑中恢复。':'此独立任务暂没有界面恢复入口。')))act({action:'task.delete',id:t.id});}}>删除任务</button>}
 {t.can_submit&&['待完成','进行中','待修改'].includes(t.status)&&<button className="primary" disabled={busy} onClick={()=>act({action:'task.submit',id:t.id})}>{busy?'提交中…':t.status==='待修改'?'修改完成，重新提交审核':'提交审核'}</button>}
 {t.status==='待审核'&&<strong className="review-badge">待审核 · 审核通过后才完结</strong>}
 {t.status==='待修改'&&<strong className="revision-badge">待修改 · 请按审核意见修改</strong>}
 {t.can_recall&&t.status==='已完成'&&<button disabled={busy} className="danger-button" onClick={()=>{const reason=prompt('撤回后任务恢复为待审核，不再计为已完成。请填写撤回原因：');if(reason!==null){if(!reason.trim()){alert('请填写撤回原因');return;}act({action:'task.recall',id:t.id,reason});}}}>撤回审核通过</button>}
 {!!t.recall_history?.length&&<details className="recall-history"><summary>审核撤回记录（{t.recall_history.length}）</summary>{t.recall_history.map(r=><p key={r.id}>{r.actor_name} · {new Date(r.created_at).toLocaleString()}<br/>{r.reason}</p>)}</details>}
 {t.can_review&&t.status==='待审核'&&<><button disabled={busy} className="primary" onClick={()=>{if(confirm('确认此任务审核通过？'))act({action:'task.review',id:t.id,decision:'approve',note:''});}}>审核通过</button><button disabled={busy} className="danger-button" onClick={()=>{const note=prompt('填写退回修改意见（必填）');if(note!==null)act({action:'task.review',id:t.id,decision:'reject',note});}}>退回修改</button></>}
 </div>;
}
function Modal({ title, children, close, save, remove, removeLabel='删除任务', disabled, hideSave=false }: {
    title: string;
    children: React.ReactNode;
    close: () => void;
    save: () => void;
    remove?: () => void;
    removeLabel?: string;
    disabled: boolean;
    hideSave?:boolean;
}) { return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget)
    close(); }}><div className="modal"><div className="modal-title"><div><small>C2CLAB</small><h2>{title}</h2></div><button onClick={close}>×</button></div>{children}<div className="modal-actions">{remove && <button className="modal-delete" onClick={remove}>{removeLabel}</button>}<button onClick={close}>取消</button>{!hideSave&&<button className="primary" disabled={disabled} onClick={save}>保存</button>}</div></div></div>; }
function StaffGroups({members,tasks,personId,select}:{members:Member[];tasks:Task[];personId?:number;select:(id:number)=>void}){
 const personButton=(m:Member)=><button key={m.id} className={personId===m.id?'active':''} onClick={()=>select(m.id)}><span>{m.name.slice(0,1)}</span><div><b>{m.name}{!m.active?'（已移除）':''}</b><small>#{m.id} · {roleName(m.role)}</small></div><em>{tasks.filter(t=>taskAssignedTo(t,m.id)&&t.status!=='已完成').length}</em></button>;
 const inactive=members.filter(m=>!m.active);
 const [collapsed,setCollapsed]=useState<string[]>([]);
 return <aside className="staff-list grouped-staff">{groupMembers(members.filter(m=>m.active===1)).map(g=><section key={g.label}><h3><button className="staff-group-toggle" type="button" aria-expanded={!collapsed.includes(g.label)} aria-controls={'roster-group-'+g.label} onClick={()=>setCollapsed(v=>v.includes(g.label)?v.filter(x=>x!==g.label):[...v,g.label])}><span aria-hidden="true">{collapsed.includes(g.label)?'▸':'▾'}</span>{g.label}<b>{g.members.length}</b></button></h3><div id={'roster-group-'+g.label} className="staff-group-members" hidden={collapsed.includes(g.label)}>{g.members.length?g.members.map(personButton):<p>暂无成员</p>}</div></section>)}{!!inactive.length&&<details className="historical-staff"><summary>历史人员档案 · {inactive.length}</summary><p>保留历史任务与绩效，可查看或恢复。</p>{inactive.map(personButton)}</details>}</aside>;
}
function GroupedMemberOptions({members}:{members:Member[]}){
 return <>{groupMembers(members).filter(g=>g.members.length).map(g=><optgroup key={g.label} label={g.label}>{g.members.map(m=><option key={m.id} value={m.id}>{m.name} · #{m.id}</option>)}</optgroup>)}</>;
}
function GroupedMemberPicker({members,selected,toggle,executionOnly=false}:{members:Member[];selected:(m:Member)=>boolean;toggle:(m:Member)=>void;executionOnly?:boolean}){
 return <div className="grouped-picker">{(executionOnly?executionGroups(members):groupMembers(members)).map(g=><details key={g.label} className="picker-group"><summary>{g.label}<span>已选 {g.members.filter(selected).length} / {g.members.length}</span></summary><div className="member-picker">{g.members.length?g.members.map(m=><button type="button" key={m.id} aria-pressed={selected(m)} className={selected(m)?'selected':''} onClick={()=>toggle(m)}><span>{selected(m)?'✓':'+'}</span>{m.name}</button>):<small>暂无成员，请在团队管理中添加</small>}</div>{g.label==='线上团队'&&<small>选中的成员共同执行一条任务，可再次点击取消；收起不影响已选人员。</small>}</details>)}</div>;
}

function AllocationFields({members,values,onChange,title,help}:{members:Member[];values:Record<string,string>;onChange:(values:Record<string,string>)=>void;title:string;help:string}){
 if(!members.length)return null;
 const filled=members.filter(m=>values[m.id]!==undefined&&values[m.id]!=='');
 const total=Math.round(filled.reduce((sum,m)=>sum+(Number(values[m.id])||0),0)*100)/100;
 return <fieldset className="wide team-quantities allocation-fields"><legend>{title}</legend><p>{help}</p><div className="allocation-summary"><b>已选 {members.length} 人</b><span>已填写 {filled.length} 人 · 合计 {total} 张</span></div><div className="allocation-rows">{members.map(m=><label key={m.id}><span>{m.name}<small>{memberGroup(m)}</small></span><input aria-label={title+'：'+m.name} type="number" min="0" step="1" inputMode="numeric" placeholder="待填写" value={values[m.id]??''} onChange={e=>onChange({...values,[m.id]:e.target.value})}/></label>)}</div></fieldset>;
}

function ProjectForm({form,setForm,members,canEditFinal,canChangeOwner=true,taskSection,readonly=false,disabled=false}:{disabled?:boolean;form:any;setForm:(value:any)=>void;members:Member[];canEditFinal:boolean;canChangeOwner?:boolean;taskSection:React.ReactNode;readonly?:boolean}){
 if(readonly)return <div className="project-readonly"><div className="project-readonly-summary"><div><small>项目编号 / 名称</small>{form.code} · {form.name}</div><div><small>备注</small>{form.notes||'暂无备注'}</div><div><small>负责人</small>{form.owner}</div><div><small>项目总数</small>{form.total_count||'待负责人填写'}</div><div><small>一稿时间</small>{form.draft_date||'未排期'}</div></div>{taskSection}</div>;
 const hasTasks=!!(form.project_tasks?.length||form.new_tasks?.length||form.deleted_task_ids?.length);
 const field=(key:string,value:string)=>setForm({...form,[key]:value});
 return <><fieldset disabled={disabled} className="compact-project-form">
  {form.status==='已完成'&&<p className="compact-project-notice">补充归档资料，保留完成及审核记录。</p>}
  <div className="project-identity-row"><label>项目编号<input value={form.code} onChange={e=>field('code',e.target.value)}/></label><label>项目名称<input value={form.name} onChange={e=>field('name',e.target.value)}/></label></div>
  <label>备注<textarea rows={2} value={form.notes||''} onChange={e=>field('notes',e.target.value)}/></label>
  <div className="project-meta-row"><label>客户<input value={form.client||''} onChange={e=>field('client',e.target.value)}/></label><label>总张数<input type="number" min="0" step="1" inputMode="numeric" placeholder="待负责人补填" value={form.total_count||''} onChange={e=>field('total_count',e.target.value)}/></label><label>项目负责人<select disabled={!canChangeOwner} value={form.owner_id||0} onChange={e=>setForm({...form,owner_id:Number(e.target.value),owner:members.find(m=>m.id===Number(e.target.value))?.name||''})}><option value={0}>请选择</option><GroupedMemberOptions members={members}/></select></label><label>审图人员<select value={form.reviewer_id||0} onChange={e=>setForm({...form,reviewer_id:Number(e.target.value)})}><option value={0}>未指定</option><GroupedMemberOptions members={members.filter(m=>hasRole(m,'reviewer','admin'))}/></select></label><label>优先级<select value={form.priority} onChange={e=>field('priority',e.target.value)}><option>低</option><option>中</option><option>高</option></select></label></div>
  <div className="project-dates-row">{[['开始时间','start_date'],['一稿时间','draft_date'],...(canEditFinal?[['Final时间','final_date']]:[])].map(([label,key])=><label key={key}>{label}<input type="date" value={form[key]||''} onInput={e=>field(key,e.currentTarget.value)} onChange={e=>field(key,e.target.value)}/></label>)}</div>
  <div className="project-output-row"><label>完成小图链接<input type="url" placeholder="https://…" value={form.completion_preview_url||''} onChange={e=>field('completion_preview_url',e.target.value)}/></label></div>
  <p className="project-executors-line">执行人员：{form.executors||'随任务自动汇总'}{hasTasks?' · 总张数须由负责人两次确认后汇总':''}</p>
 </fieldset>{taskSection}</>;
}
function TaskForm({ form, setForm, projects, members, lockProject=false }: {
    lockProject?:boolean;
    form: any;
    setForm: (x: any) => void;
    projects: Project[];
    members: Member[];
}) { if(form.edit_completed)return <CompletedTaskForm form={form} setForm={setForm} projects={projects} members={members}/>; const selectedEmails: string[] = form.assignee_emails || (form.assignee_email ? [form.assignee_email] : []); const toggleAssignee = (m: Member) => { const next = selectedEmails.includes(m.email) ? selectedEmails.filter(x => x !== m.email) : [...selectedEmails, m.email]; const first = members.find(x => x.email === next[0]); setForm({ ...form, assignee_emails: next, assignee_email: first?.email || '', assignee_name: first?.name || '' }); }; return <div className="form"><TaskKindField value={form} onChange={patch=>setForm({...form,...patch})}/><label>所属项目<select disabled={lockProject} value={form.project_code} onChange={e => {const p=projects.find(p=>p.code===e.target.value);setForm(form.dbId?{...form,project_code:e.target.value}:{...form,...projectAllocationDefaults(p,members)});}}><option value="">不关联项目（临时任务）</option>{projects.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label><label>任务名称<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })}/></label><label>负责人<select value={form.owner_id || 0} onChange={e => setForm({ ...form, owner_id:Number(e.target.value), owner_name:members.find(m=>m.id===Number(e.target.value))?.name||'' })}><option value={0}>未设置</option>{<GroupedMemberOptions members={members}/>}</select></label><label className="wide">执行人（可多选）<GroupedMemberPicker executionOnly members={members} selected={m=>selectedEmails.includes(m.email)} toggle={toggleAssignee}/><small className="field-help">已选择 {selectedEmails.length} 人，将保留／生成 {assignmentGroups(members.filter(m=>selectedEmails.includes(m.email))).length} 条任务（每位执行人各一条）</small></label><AllocationFields members={members.filter(m=>selectedEmails.includes(m.email))} values={form.assignee_quantities||{}} onChange={values=>setForm({...form,assignee_quantities:values})} title="个人任务数量" help="逐人填写整数张数，每位执行人生成一条任务，单独提交审核和统计绩效。"/><label>审图人员<select value={form.reviewer_id||0} onChange={e=>setForm({...form,reviewer_id:Number(e.target.value)})}><option value={0}>未指定（任务可沿用项目审图人）</option>{<GroupedMemberOptions members={members.filter(m=>hasRole(m,'reviewer','admin'))}/>}</select></label><label>任务状态<input readOnly value={form.status || '待完成'}/><small>由提交和审图操作更新</small></label><label>开始时间<input type="datetime-local" value={form.scheduled_at} onInput={e=>setForm({...form,scheduled_at:e.currentTarget.value})} onChange={e => setForm({ ...form, scheduled_at: e.target.value })}/></label><label>截止时间<input type="datetime-local" value={form.due_at} onInput={e=>setForm({...form,due_at:e.currentTarget.value})} onChange={e => setForm({ ...form, due_at: e.target.value })}/></label><label className="urgent-check"><input type="checkbox" checked={!!form.is_urgent} onChange={e=>setForm({...form,is_urgent:e.target.checked})}/> 标记加急（优先处理）</label><p className="field-help wide">{taskKind(form)==='revision'?'修改只记录已有图片的调整，不计修图数量绩效。':'普通修图、加修按本任务开始月份计入执行人绩效。'}</p><label className="wide">任务备注<textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })}/></label></div>; }
function CompletedTaskForm({form,setForm,projects,members}:{form:any;setForm:(value:any)=>void;projects:Project[];members:Member[]}){
 const project=projects.find(p=>p.id===form.project_id);
 const added:number[]=form.additional_assignee_ids||[];
 const originals=form.assignee_members||[];
 const originalIds=originals.map((m:{id:number})=>m.id);
 const shared=isSharedTask(form)||added.length>0;
 const participants=[...originals,...members.filter(m=>added.includes(m.id))];
 return <div className="form">
  <p className="field-help wide">补充已完成任务的记录，不重新生成任务，也不改变完成状态、进度和审核记录。可补录漏记的参与人员并填写实际数量，原人员不移除；关联项目及审核记录保留。此处只补录历史参与，不用于重新派工。</p>
  <label>所属项目<input readOnly value={project?.name||'未关联项目'}/></label>
  <label>任务名称<input maxLength={500} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
  <label>执行人员<input readOnly value={form.assignee_name||'历史人员'}/></label>
  <div className="wide"><b>补录参与人员</b><GroupedMemberPicker executionOnly members={members.filter(m=>m.active===1&&!originalIds.includes(m.id))} selected={m=>added.includes(m.id)} toggle={m=>{const next=added.includes(m.id)?added.filter(id=>id!==m.id):[...added,m.id];const quantities={...form.assignee_quantities};if(!next.includes(m.id))delete quantities[m.id];setForm({...form,additional_assignee_ids:next,assignee_quantities:quantities});}}/><p className="field-help">只增加漏记人员，保留一条已完成任务。每位新增人员须填写实际完成数量；原人员数量不会自动平分。</p></div>
  <label>负责人<input readOnly value={form.owner_name||project?.owner||'未设置'}/></label>
  <label>审图人<input readOnly value={form.effective_reviewer_name||'未指定'}/></label>
  <label>{shared?'共同任务总量':'任务数量'}<input type="number" min="0" step="1" inputMode="numeric" value={form.quantity||''} onChange={e=>setForm({...form,quantity:e.target.value})}/></label>
  {shared&&<fieldset className="wide team-quantities"><legend>个人实际完成数量</legend>{participants.map((m:{id:number;name:string})=><label key={m.id}><span>{m.name}</span><input type="number" min="0" step="1" inputMode="numeric" aria-label={m.name+'实际完成数量'} value={form.assignee_quantities?.[m.id]??''} onChange={e=>setForm({...form,assignee_quantities:{...form.assignee_quantities,[m.id]:e.target.value}})}/></label>)}</fieldset>}
  {([['开始时间','scheduled_at'],['截止时间','due_at']] as const).map(([label,key])=><label key={key}>{label}<input type="datetime-local" value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
  <p className="field-help wide">修改数量会同步到绩效；修改开始时间会调整绩效所属月份。一稿时间在所属项目中编辑。</p>
  <label className="wide">任务备注<textarea maxLength={10000} value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
 </div>;
}
function MemberForm({ form, setForm }: {
    form: any;
    setForm: (x: any) => void;
}) { return <div className="form"><label>员工/团队名称<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label>{hasRole(form,'team')?'档案标识（不用于登录）':'登录邮箱'}<input readOnly={hasRole(form,'team')&&String(form.email).endsWith('@c2clab.internal')} type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/></label><fieldset className="wide"><legend>权限角色（内部角色可兼任）</legend>{Object.entries(roleLabels).map(([role,label])=><label key={role} style={{display:'inline-flex',margin:'8px',gap:8}}><input type="checkbox" checked={String(form.role||'').split(',').includes(role)} onChange={e=>{const current=String(form.role||'').split(',').filter(Boolean); const next=e.target.checked?(['vendor','team'].includes(role)?[role]:[...current.filter(r=>!['vendor','team'].includes(r)),role]):current.filter(r=>r!==role);setForm({...form,role:next.join(',')||'employee'});}}/>{label}</label>)}<p>分组随角色同步：管理员／主管／统筹归管理，员工／审图人归内部，线上团队为固定成员，外包协作为偶尔合作人员。预留线上成员可改名，暂不开放登录；负责人和审图人仍需在项目或任务中指定。</p></fieldset></div>; }
