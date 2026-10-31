'use client';
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import {hasRole,canPlan,canAllocate,canClose,canLink,roleName,roleLabels} from './workflow';
import {chinaDay} from './task-progress';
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
import {countsForPerformance,showUrgentNavigation} from './task-performance';
import {projectMatchesSearch,taskMatchesSearch} from './workspace-search';
type Project = {
    id: number;
    code: string;
    owner_id:number;
    executor_ids:number[];
    executor_quantities:Record<string,string>;
    name: string;
    client: string;
    completion_preview_url: string;
    can_link?: boolean;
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
const blankTask = { owner_id:0,reviewer_id:0, project_code: '', title: '', assignee_name: '', assignee_email: '', assignee_emails: [] as string[], owner_name: '', quantity: '', is_urgent: false, is_rework:false, scheduled_at: '', due_at: '', notes: '' };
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
    const [testMembers, setTestMembers] = useState<Pick<Member,'id'|'name'|'role'>[]>([]);
    const [testIdentity, setTestIdentity] = useState('');
    const [switchingIdentity, setSwitchingIdentity] = useState(false);
    const [projectMonth,setProjectMonth]=useState('');
    const [taskMonths,setTaskMonths]=useState<Record<string,string>>({});
    const [myMode,setMyMode]=useState('all'),[reviewWindow,setReviewWindow]=useState('all');
    const today=chinaDay(new Date().toISOString());
    const [feedback,setFeedback]=useState(''),[refreshError,setRefreshError]=useState('');
    const syncVersion=useRef(0),writes=useRef(0);

    const projectDetailRef=useRef<HTMLElement>(null);
    const revealProject=(p:Project)=>{setSelected(p);setStatus('全部状态');setQuery('');setProjectMonth('');setShowDone(p.status==='已完成');requestAnimationFrame(()=>projectDetailRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));};
    const [section, setSection] = useState('项目管理'), [query, setQuery] = useState(''), [status, setStatus] = useState('全部状态'), [modal, setModal] = useState('');
    const [projects, setProjects] = useState<Project[]>([]), [tasks, setTasks] = useState<Task[]>([]), [members, setMembers] = useState<Member[]>([]), [me, setMe] = useState<Member | null>(null), [selected, setSelected] = useState<Project | null>(null), [form, setForm] = useState<any>(blankProject), [showDone, setShowDone] = useState(false), [loading, setLoading] = useState(true);
    const adminEntry=window.location.pathname==='/admin'||window.location.pathname==='/admin/';
    const sync = async (body?: object, identity = testIdentity) => {
        if(!body&&writes.current)return;
        const version=++syncVersion.current;
        if(body)writes.current++;
        try {
            const r=await fetch('/api/data',{method:body?'POST':'GET',headers:{'content-type':'application/json',...(adminEntry&&identity?{'x-c2clab-test-member':identity}:{})},...(body?{body:JSON.stringify(body)}:{})});
            const d=await r.json().catch(()=>({})) as {message?:string;projects:Project[];tasks:Task[];members:Member[];me:Member;sessionIsAdmin?:boolean;testMembers?:Pick<Member,'id'|'name'|'role'>[]};
            if(adminEntry&&d.sessionIsAdmin===false){window.location.replace('/');return;}
            if(!r.ok)throw new Error(d.message||'操作失败，请稍后重试');
            if(version!==syncVersion.current)return;
            setProjects(d.projects);setTasks(d.tasks);setMembers(d.members);setMe(d.me);setTestMembers(d.testMembers||[]);setRefreshError('');
            if(!hasRole(d.me,'admin','coordinator','supervisor'))setSection(s=>['项目管理','时间排期','我的任务', ...(showUrgentNavigation(d.me)?['加急任务']:[]),'待审核'].includes(s)?s:'我的任务');
            setSelected(s=>d.projects.find(p=>p.id===s?.id)||d.projects[0]||null);setLoading(false);
            const action=body as {action?:string;decision?:string;task?:{is_urgent?:boolean;status?:string}}|undefined;
            if(action?.action==='task.save'&&action.task?.is_urgent)setFeedback(['待审核','已完成'].includes(action.task.status||'')?'加急任务已更新，已恢复为待完成，请执行人重新提交审核。':'加急任务已保存。');
            if(action?.action==='task.amend')setFeedback('已完成任务资料已保存，完成状态和审核记录保持不变。');
            if(action?.action==='task.submit')setFeedback('已提交审核。任务尚未完结，等待审图人审核通过。');
            if(action?.action==='task.recall')setFeedback('已撤回审核通过，任务已从归档恢复为「待审核」，请重新审图。');
            if(action?.action==='task.delete')setFeedback('任务已删除，关联项目保留。');
            if(action?.action==='task.review')setFeedback(action.decision==='approve'?'审核已通过，任务已收入「已完成归档」。':'已退回修改，执行人修改后需再次提交审核。');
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
        v = v.filter(t => myMode==='review' ? t.is_review_assigned&&matchesReviewWindow(t.review_planned_at,reviewWindow,today) : t.is_review_assigned||taskAssignedTo(t,me?.id) || t.owner_id === me?.id || projects.find(p=>p.id===t.project_id)?.owner_id===me?.id); if (section === '加急任务') v = v.filter(t => t.is_urgent); if(section==='加修任务')v=v.filter(t=>t.is_rework); if(section==='待审核') v=v.filter(t=>t.can_review&&['待审核','已完成'].includes(t.status)); return ['我的任务','加急任务'].includes(section)?v.filter(t=>matchesStartMonth(t.scheduled_at,taskMonth)):v; }, [tasks, section, me, projects,myMode,reviewWindow,today,taskMonth,query]);
    const days = useMemo(() => { const valid = projects.flatMap(p => [p.start_date, p.final_date]).filter(Boolean).map(date); const start = valid.length ? new Date(Math.min(...valid.map(Number))) : new Date(); const end = valid.length ? new Date(Math.max(...valid.map(Number))) : new Date(); end.setDate(end.getDate() + 3); const out: Date[] = []; for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1))
        out.push(new Date(d)); return out.slice(0, 45); }, [projects]);
    const openProject = (p?: Project) => { setForm(p ? { ...p, dbId: p.id, expected_executor_quantities:p.executor_quantities } : { ...blankProject, code: nextProjectCode(projects) }); setModal('项目'); }, openTask = (t?: Task) => { setForm(t ? { ...t, edit_completed:t.status==='已完成', dbId: t.id, expected_assignee_quantities:t.assignee_quantities, assignee_quantities:isSharedTask(t)?t.assignee_quantities:(/^\d+(\.\d{1,2})?$/.test(t.quantity||'')?{[t.assignee_id]:t.quantity}:{}), is_urgent: Boolean(t.is_urgent), assignee_emails: t.assignee_emails?.length?t.assignee_emails:t.assignee_email ? [t.assignee_email] : [] } : { ...blankTask, ...projectAllocationDefaults(selected||projects[0],members) }); setModal('任务'); }, openMember = (m?: Member) => { setForm(m ? { ...m } : { name: '', email: '', role: 'employee' }); setModal('员工'); };
    const openUrgentTask = () => { setForm({ ...blankTask, project_code: '', is_urgent: true }); setModal('任务'); };
    const openReworkTask=()=>{setForm({...blankTask,is_rework:true});setModal('任务');};
    const deleteMember = async () => { try { if(await requestMemberRemoval(me,members.find(m=>m.id===form.id),message=>confirm(message),sync))setModal(''); } catch(error) { alert(error instanceof Error?error.message:'删除人员失败，请重试'); } };
    const save = async () => { const action = modal === '项目' ? 'project.save' : modal === '任务' ? (form.edit_completed?'task.amend':'task.save') : form.id ? 'member.save' : 'member.create'; try { await sync({ action, [modal === '项目' ? 'project' : modal === '任务' ? 'task' : 'member']: form.edit_completed?{dbId:form.dbId,expected_version:form.completed_edit_version,additional_assignee_ids:form.additional_assignee_ids||[],title:form.title,quantity:form.quantity,scheduled_at:form.scheduled_at,due_at:form.due_at,notes:form.notes,assignee_quantities:isSharedTask(form)||form.additional_assignee_ids?.length?form.assignee_quantities:{}}:form }); setModal(''); } catch (error) { alert(error instanceof Error ? error.message : '保存失败，请稍后重试'); } };
    const deleteTask = async () => { if (!form.dbId || !confirm(`确认删除任务“${form.title}”？删除后无法恢复。`)) return; try{await sync({ action: 'task.delete', id: form.dbId }); setModal('');}catch(e){alert((e as Error).message);} };
    const remove = async (p: Project) => { if (confirm(`确认删除“${p.name}”？关联任务也会删除。`))
        await sync({ action: 'project.delete', id: p.id, code: p.code }); };
    const exportExcel = () => { const head = ['项目编号', '项目名称', '客户', '总张数', '项目负责人', '优先级', '项目状态', '项目执行人', '开始时间', '一稿时间', 'Final时间', '进度', '备注']; const rows = [...active,...completed].map(p => [p.code, p.name, p.client, p.total_count, p.owner, p.priority, p.status, p.executors, p.start_date, p.draft_date, p.final_date, p.progress + '%', p.notes]); const esc = (v: any) => `"${String(v ?? '').replaceAll('"', '""')}"`; const csv = '\ufeff' + [head, ...rows].map(r => r.map(esc).join(',')).join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `C2CLAB项目_${projectMonth||'全部月份'}_${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href); };
    const rows = (items: Project[]) => items.map(p => <tr key={p.id} className={[selected?.id === p.id?'selected':'',p.progress_task_count===0?'project-unsplit':''].join(' ')} onClick={() => setSelected(p)}><td><strong>{p.name}</strong><small>{p.code}{p.progress_task_count===0?' · 未拆分任务':''}</small></td><td>{p.total_count}</td><td>{p.owner || '未分配'}</td><td><span className={'priority ' + p.priority}>{p.priority}</span></td><td><span className={'status ' + p.status}>{p.status}</span></td><td><div className="people">{p.executors.split(/[、,]/).filter(Boolean).map((x,i) => <span key={x}>{x}{p.executor_quantities?.[p.executor_ids[i]]!==undefined?` · ${p.executor_quantities[p.executor_ids[i]]} 张`:''}</span>)}</div></td><td>{p.start_date}</td><td>{p.draft_date}</td><td>{p.can_see_final?p.final_date:'仅负责人可见'}{p.completion_preview_url && <div><a href={p.completion_preview_url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}>打开完成小图 ↗</a></div>}</td><td><div className="progress"><i style={{ width: p.progress + '%' }}/><span>{p.progress}%</span></div>{p.progress_task_count>0&&<small>任务平均 · {p.progress_task_count} 项<br/>{p.progress_unreported_count>0?`${p.progress_unreported_count} 项未填（暂按 0% 计）`:''}<br/>{p.progress_stale_count>0?`${p.progress_stale_count} 项今日未更新`:'今日已更新'}</small>}</td><td className="row-actions">{canAllocate(me)&&<button onClick={e => { e.stopPropagation(); openProject(p); }}>编辑</button>}{hasRole(me,'admin')&&<button className="delete" onClick={e => { e.stopPropagation(); remove(p); }}>删除</button>}{p.can_link&&<button onClick={async e=>{e.stopPropagation();const link=prompt('填写完成小图链接（不会自动完结项目）',p.completion_preview_url||'');if(link!==null)try{await sync({action:'project.link',id:p.id,link});}catch(e){alert((e as Error).message);}}}>填写小图链接</button>}{canClose(me)&&p.status!=='已完成'&&<button onClick={async e=>{e.stopPropagation();if(confirm('确认该项目最终交付并归档？需所有任务审核通过且已填写小图链接。'))try{await sync({action:'project.complete',id:p.id});}catch(e){alert((e as Error).message);}}}>确认项目完成</button>}</td></tr>);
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
  <aside className="sidebar"><div className="brand"><img src="/c2clab-logo.png" alt="C2CLAB"/><div>C2CLAB<small>PROJECT WORKSPACE</small></div></div><nav>{(['项目管理','时间排期', ...(canPlan(me)?['员工负荷']:[]), ...(hasRole(me,'admin','coordinator','supervisor')?['全部任务']:[]), '我的任务', ...(showUrgentNavigation(me)?['加急任务']:[]), ...(hasRole(me,'admin','coordinator','supervisor')?['加修任务']:[]), ...(hasRole(me,'admin','reviewer')?['待审核']:[]), ...(hasRole(me,'admin')?['微信协作','团队管理']:[])]).map((x, i) => <button key={x} className={section === x ? 'active' : ''} onClick={() => setSection(x)}><b>{{'项目管理':'▦','时间排期':'▤','员工负荷':'▥','全部任务':'✓','我的任务':'◉','加修任务':'＋','加急任务':'⚡','待审核':'审','微信协作':'⌁','团队管理':'♙'}[x]}</b>{x}{x === '加急任务' && <em>{tasks.filter(t => t.is_urgent && t.status !== '已完成').length}</em>}</button>)}</nav><div className="team"><small>当前登录</small><strong>{me?.name || '正在识别账号'}</strong><span className="role">{roleName(me?.role || '')}</span><form action="/logout" method="post"><button type="submit">退出登录</button></form></div></aside>
  <section className="workspace"><header><div><h1>{section}</h1><p>{section === '时间排期' ? '查看项目执行周期和团队档期，判断能否插入新项目' : section === '我的任务' ? '仅显示当前登录账号每天需要完成的任务' : section === '团队管理' ? '内部员工与外包协作人员的花名册、权限与绩效' : section === '微信协作' ? '企业微信登录、任务卡片和每日提醒配置' : 'C2CLAB 项目与执行任务管理'}</p></div><div className="header-actions"><label className="search">⌕<input value={query} onChange={e => setQuery(e.target.value)} type="search" aria-label="搜索项目、任务、人员或备注" placeholder="搜索项目、任务、人员、备注"/></label>{section === '项目管理' && <button className="ghost" onClick={exportExcel}>⇩ 导出 Excel</button>}{section==='加修任务'&&hasRole(me,'admin','coordinator','supervisor')?<button className="primary" onClick={openReworkTask}>＋ 新增加修任务</button>:canAllocate(me) && (section === '加急任务' ? <button className="primary urgent-create" onClick={openUrgentTask}>＋ 新增加急任务</button> : <><button className="ghost" onClick={() => openTask()}>＋ 分配任务</button><button className="primary" onClick={() => openProject()}>＋ 新建项目</button></>)}<div className="user">{me?.name?.slice(0, 1) || '我'}</div></div></header>
  {['我的任务','加急任务'].includes(section)&&<StartMonthFilter value={taskMonth} onChange={value=>setTaskMonths(v=>({...v,[section]:value}))} label="任务开始月份" help="按任务开始月份核对绩效，包含该月已完成归档；不是按所属项目日期或完成日期。我的任务还包含负责与审图任务，执行绩效请核对执行人列。"/>}
  {section==='我的任务'&&hasRole(me,'reviewer','admin')&&<section className="review-schedule-tools">
    <div><button className={myMode==='all'?'active':''} onClick={()=>setMyMode('all')}>全部我的任务</button><button className={myMode==='review'?'active':''} onClick={()=>setMyMode('review')}>我的审图安排</button>{myMode==='review'&&<select aria-label="审图日期范围" value={reviewWindow} onChange={e=>setReviewWindow(e.target.value)}><option value="all">全部日期</option><option value="today">今天及逾期</option><option value="upcoming">接下来</option><option value="undated">未排期</option></select>}</div>
    {myMode==='review'&&<p>预计审图按任务截止时间，未填写则参考项目一稿时间。正式提交后自动进入“待审核”。</p>}
    {!!unsplitReviews.length&&<div className="unsplit-review-list"><strong>已安排审图 · 尚未拆分任务</strong>{unsplitReviews.map(p=><article key={p.id}><b>{p.name}</b><span>预计审图：{p.draft_date||p.final_date||'未排期'}</span><small>等待统筹拆分，不进入待审核</small></article>)}</div>}
  </section>}
  {loading ? <div className="empty">正在载入 C2CLAB 项目…</div> : section === '项目管理' ? <><StartMonthFilter value={projectMonth} onChange={setProjectMonth} label="项目开始月份" help="主表、已完成项目和项目导出跟随开始月份筛选；总览指标仍为全部数据。"/><ProjectOverview projects={projects} tasks={tasks} members={members} sync={sync} editTask={hasRole(me,'admin','coordinator','supervisor')?openTask:undefined} openProject={revealProject}/><div className="bar"><div className="view-tabs"><button className="active">项目主表</button><button onClick={() => setSection('时间排期')}>时间排期</button></div><select value={status} onChange={e => setStatus(e.target.value)}><option>全部状态</option><option>进行中</option><option>待审图</option><option>待客户反馈</option><option>修改中</option><option>加急</option><option>待开始</option><option>已完成</option></select></div><ProjectTable>{rows(active)}</ProjectTable><button className="completed-fold" onClick={() => setShowDone(!showDone)}><span>{showDone ? '▾' : '▸'} 已完成项目</span><b>{completed.length}</b><small>{showDone ? '点击收起' : '默认折叠'}</small></button>{showDone && <ProjectTable>{rows(completed)}</ProjectTable>}{selected && [...active,...completed].some(p=>p.id===selected.id) && <section className="project-detail" ref={projectDetailRef}><div className="detail-head"><div><span className="eyebrow">当前项目</span><h2>{selected.name}</h2><p>{selected.code} · {selected.start_date}{selected.can_see_final?` — ${selected.final_date}`:''} · {selected.executors}</p></div>{canAllocate(me) && selected.status!=='已完成' && <button className="primary" onClick={() => openTask()}>＋ 拆分个人任务</button>}</div><TaskList tasks={tasks.filter(t=>t.project_code===selected.code&&taskSearchMatch(t))} projects={projects} sync={sync} editTask={hasRole(me,'admin','coordinator','supervisor')?openTask:undefined} showDue/></section>}</> : section === '员工负荷' && canPlan(me) ? <ExecutionLoad members={members} tasks={tasks} projects={projects}/> : section === '时间排期' ? <Timeline projects={projects.filter(p => p.status !== '已完成'&&projectSearchMatch(p))} days={days}/> : section === '微信协作' ? <WeComCenter members={members} tasks={tasks}/> : section === '团队管理' ? <StaffRoster members={members} projects={projects} tasks={tasks} me={me} sync={sync} openMember={openMember}/> : <TaskList key={section} tasks={visibleTasks} projects={projects} sync={sync} editTask={hasRole(me,'admin','coordinator','supervisor') ? openTask : undefined} sortable={section === '全部任务'} showDue={section === '加急任务'||section==='加修任务'} lanes={section==='我的任务'||section==='全部任务'}/>}</section>
  {modal && <Modal title={modal === '项目' ? (form.dbId ? '编辑项目' : '新建项目') : modal === '任务' ? (form.edit_completed?'编辑已完成任务资料':form.dbId ? '编辑任务' : '拆分个人任务') : form.id ? '设置员工账号' : '添加员工'} close={() => setModal('')} save={save} remove={modal === '任务' && form.dbId && (hasRole(me,'admin')||(form.is_rework&&hasRole(me,'coordinator','supervisor'))) ? deleteTask : modal==='员工'&&canRemoveMember(me,members.find(m=>m.id===form.id))?deleteMember:undefined} removeLabel={modal==='员工'?'删除人员':'删除任务'} disabled={modal === '项目' ? !form.name : modal === '任务' ? !form.title || !form.assignee_name : !form.email || !form.name}>{modal === '项目' ? <ProjectForm form={form} setForm={setForm} members={members.filter(m=>m.active===1)} canEditFinal={hasRole(me,'admin','coordinator')||(!!form.dbId?!!form.can_see_final:form.owner_id===me?.id)}/> : modal === '任务' ? <TaskForm form={form} setForm={setForm} projects={projects} members={members.filter(m=>m.active===1)}/> : <MemberForm form={form} setForm={setForm}/>}</Modal>}
 </main></>;
}
function StartMonthFilter({value,onChange,label,help}:{value:string;onChange:(v:string)=>void;label:string;help:string}){
 return <section className="start-month-filter"><div><label>{label}<input type="month" aria-label={label} value={value==='undated'?'':value} onChange={e=>onChange(e.target.value)}/></label><button className={!value?'active':''} onClick={()=>onChange('')}>全部月份</button><button className={value==='undated'?'active':''} onClick={()=>onChange('undated')}>未填开始时间</button><strong>{value==='undated'?'未填开始时间':value||'全部月份'}</strong></div><p>{help}</p></section>;
}
function ProjectOverview({projects,tasks,members,sync,editTask,openProject}:{projects:Project[];tasks:Task[];members:Member[];sync:(b:object)=>Promise<void>;editTask?: (t:Task)=>void;openProject:(p:Project)=>void}){
 const [expanded,setExpanded]=useState<OverviewKind|null>(null);
 const labels={ongoing:'进行中项目',pending:'待完成任务',urgent:'加急任务'};
 const items=expanded?overviewItems(expanded,projects,tasks):null;
 const tile=(kind:OverviewKind,hint:string)=><article><button type="button" className="summary-open" aria-expanded={expanded===kind} aria-controls="overview-expanded" onClick={()=>setExpanded(v=>v===kind?null:kind)}><span>{labels[kind]}</span><b className={kind==='urgent'?'danger':''}>{overviewItems(kind,projects,tasks).count}</b><small>{hint} · {expanded===kind?'点击收起':'点击展开'}</small></button></article>;
 return <><div className="summary">{tile('ongoing','团队实时项目')}{tile('pending','个人任务与团队共同任务')}<article><span>团队成员</span><b>{members.filter(m=>m.active===1).length}/40</b><small>管理 {members.filter(m=>m.active===1&&memberGroup(m)==='管理').length} · 内部 {members.filter(m=>m.active===1&&memberGroup(m)==='内部员工').length} · 线上 {members.filter(m=>m.active===1&&memberGroup(m)==='线上团队').length} · 外包 {members.filter(m=>m.active===1&&memberGroup(m)==='外包协作').length}</small></article>{tile('urgent','优先处理')}</div>{expanded&&items&&<section id="overview-expanded" className="overview-expanded"><header><div><h2>{labels[expanded]} · {items.count}</h2><p>全部可见数据，与上方数字一致；不受月份和搜索筛选影响。</p></div><button onClick={()=>setExpanded(null)}>收起</button></header>{items.projects.map(({project:p,tasks:ts})=><details key={p.id} className="overview-project"><summary><strong>{p.name}</strong><span>{p.code} · {ts.length} 项未完成任务</span></summary><div className="overview-project-body"><p>负责人：{p.owner||'未分配'} · 执行人：{p.executors||'未分配'}</p><button onClick={()=>openProject(p)}>打开项目详情</button>{ts.length?<TaskList tasks={ts} projects={projects} sync={sync} editTask={editTask} showDue={expanded==='urgent'}/>:<p>暂无未完成任务；可打开项目详情查看或拆分任务。</p>}</div></details>)}{!!items.standalone.length&&<details className="overview-project" open><summary><strong>未关联项目的任务</strong><span>{items.standalone.length} 项</span></summary><TaskList tasks={items.standalone} projects={projects} sync={sync} editTask={editTask} showDue={expanded==='urgent'}/></details>}{!items.count&&<p className="overview-empty">暂无{labels[expanded]}</p>}</section>}</>;
}

function ProjectTable({ children }: {
    children: React.ReactNode;
}) { return <div className="table-wrap"><table><thead><tr><th>项目名称</th><th>总张数</th><th>负责人</th><th>优先级</th><th>状态</th><th>执行人</th><th>开始时间</th><th>一稿时间</th><th>Final时间</th><th>进度</th><th>操作</th></tr></thead><tbody>{children}</tbody></table></div>; }
function Timeline({ projects, days }: {
    projects: Project[];
    days: Date[];
}) { const scrollRef=useRef<HTMLDivElement>(null); const first = days[0]; const col = (s: string) => Math.max(0, Math.round((date(s).getTime() - first.getTime()) / 86400000)); return <section className="timeline"><div className="timeline-top"><div><b>团队总排期</b><small>横向查看项目执行周期与交付重叠</small></div><div className="timeline-legend"><span>进行中</span><span>待开始</span><span>加急</span></div></div><div className="timeline-scroll-tools"><span>左侧项目／执行人固定，日历可左右滑动</span><button type="button" aria-label="日历向左滚动" onClick={()=>scrollRef.current?.scrollBy({left:-440,behavior:'smooth'})}>← 向前</button><button type="button" aria-label="日历向右滚动" onClick={()=>scrollRef.current?.scrollBy({left:440,behavior:'smooth'})}>向后 →</button></div><div className="gantt-scroll" ref={scrollRef} tabIndex={0} role="region" aria-label="项目时间排期，可左右滚动"><div className="gantt-head" style={{ gridTemplateColumns: `190px repeat(${days.length},44px)` }}><b>项目 / 执行人</b>{days.map(d => <span key={d.toISOString()} className={d.getDay() === 0 || d.getDay() === 6 ? 'weekend' : ''}>{d.getMonth() + 1}/{d.getDate()}<small>{'日一二三四五六'[d.getDay()]}</small></span>)}</div>{projects.map(p => { const start = col(p.start_date || days[0].toISOString().slice(0, 10)); const end = col(p.final_date || p.start_date); return <div className={'gantt-row '+(p.progress_task_count===0?'project-unsplit':'')} key={p.id} style={{ gridTemplateColumns: `190px repeat(${days.length},44px)` }}><div className="gantt-name"><b>{p.name}{p.progress_task_count===0?' · 未拆分任务':''}</b><small>{p.executors || '未分配'} · {p.total_count}</small></div>{days.map(d => <i key={d.toISOString()} className={d.getDay() === 0 || d.getDay() === 6 ? 'weekend' : ''}/>)}{p.can_see_final&&<button className={'gantt-bar ' + p.status} style={{ gridColumn: `${start + 2} / span ${Math.max(1, end - start + 1)}` }} title={`${p.start_date} 至 ${p.final_date}`}><span>{p.progress}%</span></button>}{!p.can_see_final&&<span style={{gridColumn:'2 / -1',gridRow:1,fontSize:14,padding:8}}>项目周期仅负责人、统筹及管理员可见</span>}</div>; })}</div><div className="capacity-tip"><b>插单判断</b><span>同一时间重叠项目越多，团队负荷越高；加急项目用红色显示，可优先检查执行人是否重复。</span></div></section>; }
function StaffRoster({ members, projects, tasks, me, sync, openMember }: {
    members: Member[];
    projects: Project[];
    tasks: Task[];
    me: Member | null;
    sync: (b: object) => Promise<void>;
    openMember: (m?: Member) => void;
}) {
    const [personId, setPersonId] = useState<number>(members[0]?.id || 0);
    const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
    const [picked, setPicked] = useState<number[]>([]);
    const [handoverTo,setHandoverTo]=useState('');
    const [resetOpen,setResetOpen]=useState(false);
    const [nextPassword,setNextPassword]=useState('');
    const [nextPasswordAgain,setNextPasswordAgain]=useState('');
    const person = members.find(m => m.id === personId) || members[0];
    const personTasks = tasks.filter(t => person && taskAssignedTo(t,person.id));
    const performanceTasks = personTasks.filter(countsForPerformance);
    const monthTasks = performanceTasks.filter(t => (t.scheduled_at || '').startsWith(month));
    const undatedTasks = performanceTasks.filter(t => !t.scheduled_at);
    const excludedMonthCount = personTasks.filter(t=>!countsForPerformance(t)&&(t.scheduled_at||'').startsWith(month)).length;
    const standaloneTasks = monthTasks.filter(t => !projects.some(p => p.code === t.project_code));
    const reviewItems = reviewProjects(person?.id||0,projects,tasks.filter(countsForPerformance),month);
    const missingReviewDates=reviewProjects(person?.id||0,projects,tasks.filter(countsForPerformance),'').length;
    const monthProjects = projects.filter(p => monthTasks.some(t => t.project_id === p.id)||reviewItems.some(r=>r.id===p.id));
    const monthProjectKey = monthProjects.map(p => p.id).join(',');
    useEffect(() => { setPicked(monthProjectKey ? monthProjectKey.split(',').map(Number) : []); }, [personId, month, monthProjectKey]);
    useEffect(() => { setResetOpen(false); setNextPassword(''); setNextPasswordAgain(''); }, [personId]);
    const exportTasks = monthTasks.filter(t => standaloneTasks.includes(t) || projects.some(p => p.code === t.project_code && picked.includes(p.id)));
    const exportPerformance = () => {
        const head = ['绩效类别', '员工', '开始月份', '项目编号', '项目名称', '任务编号', '任务名称', '任务类型', '负责人', '个人实际数量', '任务状态', '开始时间', '截止时间', '备注', '共同任务总量', '共同执行人员'];
        const rows = exportTasks.map(t => {
            const p = projects.find(p => p.code === t.project_code);
            return [isSharedTask(t)?'线上共同任务':'执行任务', person.name, month, t.project_code, p?.name || '临时任务（不关联项目）', t.id, t.title, t.is_rework?'加修任务':t.is_urgent ? '加急任务' : '普通任务', t.owner_name || p?.owner || '', personalQuantity(t,person.id)||'待填写', t.status, t.scheduled_at, t.due_at, t.notes,isSharedTask(t)?t.quantity:'',isSharedTask(t)?t.assignee_name:''];
        });
        for(const p of reviewItems.filter(p=>picked.includes(p.id))) rows.push(['审图项目',person.name,month,p.code,p.name,'','项目审图','审图项目',p.owner,p.total_count,p.status,p.start_date,p.final_date,p.notes]);
        const esc = (v: unknown) => {
            const value = String(v ?? '');
            const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
            return '"' + safe.replaceAll('"', '""') + '"';
        };
        const csv = '\ufeff' + [head, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `C2CLAB_${person.name}_${month}_绩效任务明细.csv`; a.click(); URL.revokeObjectURL(a.href);
    };
    const removeMember = async (m: Member) => { const online=memberGroup(m)==='线上团队'; if (confirm(m.active ? (online?`删除线上人员“${m.name}”？将移入历史人员档案，不再可分配新任务；项目、任务和绩效保留，未完成工作需单独交接，可恢复。`:`停用“${m.name}”的访问权限？历史数据保留，未完成工作需单独交接。`) : `恢复“${m.name}”的人员档案？`)) try{await sync({ action: m.active&&online?'member.delete':'member.active', id: m.id,active:!m.active });}catch(e){alert((e as Error).message);} };
    return <section className="staff-console"><div className="roster-head"><div><b>员工花名册</b><small>{members.filter(m=>m.active===1).length}/40 人 · 管理员可增减及设置权限</small></div>{hasRole(me,'admin') && members.filter(m=>m.active===1).length < 40 && <button className="primary" onClick={() => openMember()}>＋ 添加员工</button>}</div><div className="staff-layout"><StaffGroups members={members} tasks={tasks} personId={person?.id} select={setPersonId}/>{person && <div className="staff-detail"><div className="staff-profile"><div><h2>{person.name}</h2><p>{person.email.endsWith('@c2clab.internal') ? (hasRole(person,'team')?'线上人员档案（未开通登录）':'待绑定真实登录邮箱') : person.email} · {roleName(person.role)}</p></div>{hasRole(me,'admin') && <div><button className="ghost" onClick={() => openMember(person)}>编辑</button><button className="ghost" type="button" onClick={()=>{setResetOpen(true);setNextPassword('');setNextPasswordAgain('');}}>重置密码</button>{person.active===1&&<button className="danger-button" disabled={!canRemoveMember(me,person)} title={person.id===me?.id?'不能删除当前登录的自己':'移入历史人员档案，保留项目和任务'} onClick={async()=>{try{await requestMemberRemoval(me,person,message=>confirm(message),sync);}catch(error){alert(error instanceof Error?error.message:'删除人员失败，请重试');}}}>删除人员</button>}{(!person.active||memberGroup(person)!=='线上团队')&&<button className="danger-button" disabled={person.id===me?.id} onClick={() => removeMember(person)}>{person.active?'停用账号':'恢复人员'}</button>}</div>}</div>{resetOpen&&<form className="performance-bar" onSubmit={async event=>{event.preventDefault();if(nextPassword.length<12||nextPassword.length>128){alert('密码需要 12 到 128 个字符');return;}if(nextPassword!==nextPasswordAgain){alert('两次输入的密码不一致');return;}try{await sync({action:'member.resetPassword',id:person.id,password:nextPassword});setResetOpen(false);setNextPassword('');setNextPasswordAgain('');alert(person.id===me?.id?'密码已重置。当前登录已失效，请用新密码重新登录。':'密码已重置。对方需要用新密码重新登录。');}catch(error){alert(error instanceof Error?error.message:'重置密码失败，请重试');}}}><label>新密码<input type="password" autoComplete="new-password" value={nextPassword} minLength={12} maxLength={128} onChange={event=>setNextPassword(event.target.value)}/></label><label>再次输入<input type="password" autoComplete="new-password" value={nextPasswordAgain} minLength={12} maxLength={128} onChange={event=>setNextPasswordAgain(event.target.value)}/></label><button className="primary" type="submit">确认重置</button><button className="ghost" type="button" onClick={()=>setResetOpen(false)}>取消</button></form>}{hasRole(me,'admin')&&<div className="performance-bar"><label>交接未完成任务<select value={handoverTo} onChange={e=>setHandoverTo(e.target.value)}><option value="">选择接手人员</option>{members.filter(m=>m.active===1&&m.id!==person.id).map(m=><option key={m.id} value={m.id}>{m.name} · #{m.id}</option>)}</select></label><button className="ghost" disabled={!handoverTo} onClick={async()=>{if(confirm('只转交此人未完成的执行任务；待审核任务需接手人重新提交。已完成任务和历史绩效不变。'))try{await sync({action:'member.handover',from_id:person.id,to_id:Number(handoverTo)});setHandoverTo('');}catch(e){alert((e as Error).message);}}}>确认交接</button></div>}<div className="performance-bar"><label>开始月份<input type="month" value={month} onChange={e => setMonth(e.target.value)}/></label><div><b>{monthProjects.length}</b><small>参与项目</small></div><div><b>{monthTasks.length}</b><small>执行任务</small></div><div><b>{monthTasks.filter(t => t.status === '已完成').length}</b><small>执行已完成</small></div><div><b>{reviewItems.length}</b><small>审图项目</small></div><button className="primary" disabled={!exportTasks.length&&!reviewItems.some(p=>picked.includes(p.id))} onClick={exportPerformance}>导出绩效 Excel</button></div><p className="field-help">按任务开始月份计入，跨月完成不改变归属。未填开始时间：{undatedTasks.length} 条，待补充后计入；本月临时任务：{standaloneTasks.length} 条，自动包含在导出中。本月不计绩效的未关联项目加急任务：{excludedMonthCount} 条；仍保留在任务列表。</p><p className="field-help">线上共同任务按个人实际数量导出，未填为待填写，不按任务总量重复计个人绩效。审图绩效按项目开始月份计入，同一项目只计一次；导出中与执行任务分行标记，未完成项目保留真实状态。缺少开始日期的审图项目：{missingReviewDates} 个，暂不计入月份。</p><div className="performance-projects"><div className="performance-title"><b>选择计入绩效的项目</b><small>已选择 {picked.length}/{monthProjects.length}</small></div>{monthProjects.length ? monthProjects.map(p => { const ts = monthTasks.filter(t => t.project_code === p.code); return <label key={p.id}><input type="checkbox" checked={picked.includes(p.id)} onChange={() => setPicked(v => v.includes(p.id) ? v.filter(id => id !== p.id) : [...v, p.id])}/><div><b>{p.name}</b><small>{p.code} · Final {p.final_date}</small></div><span>{ts.length>0?`${ts.filter(t => t.status === '已完成').length}/${ts.length} 执行完成`:''}{reviewItems.some(r=>r.id===p.id)?` · 审图项目 · ${p.status}`:''}</span></label>; }) : <div className="no-record">该员工本月暂无项目记录</div>}</div><div className="all-person-tasks"><b>{person.name} 的全部任务</b>{personTasks.map(t => <article key={t.id}><span className={t.status === '已完成' ? 'task-done' : ''}>{t.status === '已完成' ? '✓' : '○'}</span><div><strong>{t.title}{!countsForPerformance(t)&&' · 不计绩效'}</strong><small>{projects.find(p => p.code === t.project_code)?.name || t.project_code}</small></div><time>{t.scheduled_at ? `开始：${t.scheduled_at.replace('T', ' ')}` : '开始时间待补充（未计入绩效）'}</time></article>)}</div></div>}</div></section>;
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
      <div className="wecom-panel"><div className="panel-title"><div><b>默认通知规则</b><small>任务只通知执行人，避免泄露其他项目</small></div><span className="rule-tag">建议配置</span></div>{[['新建任务','立即发送给执行人'],['加急任务','立即发送并标记红色'],['截止提醒','截止前 24 小时提醒'],['每日清单','工作日 09:30 汇总'],['超期任务','执行人 + Cindy 同时收到']].map(x => <label className="notify-rule" key={x[0]}><span className="fake-switch on"></span><div><b>{x[0]}</b><small>{x[1]}</small></div></label>)}</div></div>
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
 const lanes=[{key:'today',label:'今日待办',hint:'今天及逾期待办 · 未排期'},{key:'ongoing',label:'进行中',hint:'已开始执行 · 待审核 · 待修改'},{key:'urgent',label:'加急任务',hint:'优先处理的未完成任务'}] as const;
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
  <div className="simple-task-scroll"><table className="simple-task-table"><thead><tr><th scope="col">任务 / 项目</th><th scope="col">执行人</th><th scope="col">负责人</th><th scope="col">审图人</th><th scope="col">数量</th><th scope="col">开始时间</th><th scope="col">状态</th><th scope="col">{showDue?'截止时间':'一稿时间'}</th><th scope="col">进度</th><th scope="col">操作</th></tr></thead><tbody>
  {sorted.map(t=>{const p=projects.find(p=>p.code===t.project_code);return <Fragment key={t.id}>
   <tr className={t.status==='待审核'?'simple-review-pending':t.status==='待修改'?'simple-review-rejected':''}>
    <td><strong>{t.title}</strong>{!!(t.is_rework||t.is_urgent)&&<small className="simple-kind">{t.is_rework?'加修':'加急'}</small>}<small>{p?.name||'独立任务'}</small></td><td>{isSharedTask(t)?'共同执行':t.assignee_name||'未分配'}<TeamQuantities task={t} sync={sync}/></td><td>{t.owner_name||p?.owner||'未设置'}</td><td>{t.effective_reviewer_name||'未指定'}</td><td>{t.quantity?.trim()||'未填写'}</td><td>{date(t.scheduled_at)}</td><td><span className={'task-state '+t.status}>{t.status}</span></td><td>{date(showDue?t.due_at:p?.draft_date)}</td><td><span>{t.progress==null?'未更新':`${t.progress}%`}</span><progress max="100" value={t.progress??0} aria-label={t.title+'进度'}/></td>
    <td><button aria-expanded={expanded===t.id} aria-controls={'task-detail-'+t.id} onClick={()=>setExpanded(expanded===t.id?null:t.id)}>{expanded===t.id?'收起':'展开'}</button>{editTask&&t.can_edit_task&&t.status!=='待审核'&&<button aria-label={'编辑任务：'+t.title} onClick={()=>editTask(t)}>{t.status==='已完成'?'编辑资料':'编辑'}</button>}</td>
   </tr>
   {expanded===t.id&&<tr id={'task-detail-'+t.id} className="simple-task-detail"><td colSpan={10}><div className="simple-detail-content"><div><TaskProgressControl task={t} sync={sync}/>{t.is_review_assigned&&<p>预计审图：{date(t.review_planned_at)}</p>}</div><div><b>备注</b><p className="simple-notes">{t.notes||'暂无备注'}</p>{t.review_note&&<div className="review-note"><b>审核意见 · {t.reviewed_by}</b><p>{t.review_note}</p></div>}</div></div><TaskActions task={t} sync={sync} editTask={editTask}/></td></tr>}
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
}) { const [timeSort, setTimeSort] = useState<"asc" | "desc">("asc"); const orderedTasks = useMemo(() => [...tasks].sort((a, b) => { if (!a.due_at && !b.due_at) return 0; if (!a.due_at) return 1; if (!b.due_at) return -1; const difference = new Date(a.due_at).getTime() - new Date(b.due_at).getTime(); return (forcedOrder??timeSort) === "asc" ? difference : -difference; }), [tasks, timeSort, forcedOrder]); return <><div className="task-head"><div><button className="active">任务看板</button></div><div className="task-board-tools"><span>{tasks.filter(t => t.status !== '已完成').length} 项待处理 · 共 {tasks.length} 项</span>{sortable && <select value={timeSort} onChange={e => setTimeSort(e.target.value as "asc" | "desc")} aria-label="按截止时间排序"><option value="asc">截止时间：从近到远</option><option value="desc">截止时间：从远到近</option></select>}</div></div><div className="task-board">{orderedTasks.map(t => { const p = projects.find(x => x.code === t.project_code); const progress=t.progress; return <article key={t.id} className={t.status === '已完成' ? 'done' : t.status==='待审核'?'review-pending':t.status==='待修改'?'review-rejected':''}><div className="task-card-head"><span className="check" aria-label={t.status}>{t.status === '已完成' ? '✓' : t.status === '待审核' ? '审' : t.status === '待修改' ? '改' : '○'}</span><div><h3>{t.title}{t.is_rework?<em>加修</em>:t.is_urgent ? <em>加急</em> : null}</h3><p>{p?.name || (t.is_rework?'独立加修任务':'临时加急任务')}</p></div>{editTask && t.can_edit_task && t.status!=='待审核' ? <button className="more" title="编辑任务" aria-label={`编辑任务：${t.title}`} onClick={() => editTask(t)}>•••</button> : null}</div><div className="task-card-fields"><div><span>执行人员</span><b>{isSharedTask(t)?`共同执行 · ${t.assignee_ids.length} 人`:t.assignee_name || '未分配'}</b></div><div><span>负责人</span><b>{t.owner_name || p?.owner || '未设置'}</b></div><div><span>审图人</span><b>{t.effective_reviewer_name||'未指定'}</b></div>{t.is_review_assigned&&<div><span>预计审图</span><b>{t.review_planned_at?.replace('T',' ')||'未排期'}</b></div>}<div><span>开始时间</span><b>{t.scheduled_at?.replace('T',' ')||'未填写'}</b></div><div><span>任务数量</span><b>{t.quantity?.trim()||'未填写'}</b></div><div><span>{showDue ? '截止时间' : '一稿时间'}</span><b>{showDue ? (t.due_at?.replace('T', ' ') || '未设置') : (p?.draft_date || '—')}</b></div></div><TeamQuantities task={t} sync={sync}/><TaskProgressControl task={t} sync={sync}/>{t.notes?<details className="task-note"><summary>备注</summary><p>{t.notes}</p></details>:<div className="task-note empty-note">暂无备注</div>}{t.review_note&&<div className="review-note"><b>审核意见 · {t.reviewed_by}</b><p>{t.review_note}</p></div>}<TaskActions task={t} sync={sync} editTask={editTask}/></article>; })}</div></>; }
function TeamQuantities({task:t,sync}:{task:Task;sync:(b:object)=>Promise<void>}){
 const [values,setValues]=useState<Record<string,string>>(t.assignee_quantities||{});
 const [base,setBase]=useState<Record<string,string>>(t.assignee_quantities||{});
 const [dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const serialized=JSON.stringify(t.assignee_quantities||{});
 useEffect(()=>{if(!dirty){setValues(t.assignee_quantities||{});setBase(t.assignee_quantities||{});}},[serialized,dirty]);
 if(!isSharedTask(t))return null;
 const members=t.assignee_members||[];
 return <details className="team-quantities task-team"><summary>共同执行 · {members.length} 人 · 个人实际数量</summary><p>共同任务总量：{t.quantity||'未填写'}。绩效仅计各人填写的实际数量。</p>{members.map(m=><label key={m.id}><span>{m.name}</span>{t.can_manage_quantities?<input type="number" min="0" step="0.01" aria-label={m.name+'实际完成数量'} placeholder="待填写" value={values[m.id]??''} disabled={busy} onChange={e=>{setDirty(true);setValues({...values,[m.id]:e.target.value});}}/>:<b>{personalQuantity(t,m.id)||'待填写'}</b>}</label>)}{t.can_manage_quantities&&<div><button type="button" disabled={!dirty||busy} onClick={async()=>{setBusy(true);setError('');try{await sync({action:'task.quantities',id:t.id,quantities:values,expected_quantities:base});setDirty(false);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{busy?'保存中…':'保存个人数量'}</button>{dirty&&<button type="button" disabled={busy} onClick={()=>{setDirty(false);setError('');}}>取消修改／读取最新</button>}</div>}{error&&<p role="alert">{error}</p>}</details>;
}
function TaskProgressControl({task:t,sync}:{task:Task;sync:(b:object)=>Promise<void>}){
 const progressControlId=useId();
 const [value,setValue]=useState(t.progress??0),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const dirty=useRef(false),saving=useRef(false),version=useRef(t.progress_version);
 useEffect(()=>{if(!dirty.current&&!saving.current){setValue(t.progress??0);version.current=t.progress_version;}},[t.progress,t.progress_version,busy]);
 const save=async(next:number)=>{
  if(!t.can_update_progress||saving.current)return;
  saving.current=true;setBusy(true);setMessage('保存中…');
  try{await sync({action:'task.progress',id:t.id,progress:next,expected_version:version.current});setMessage('进度已保存');}
  catch(e){setMessage((e as Error).message);}
  finally{dirty.current=false;saving.current=false;setBusy(false);}
 };
 const today=chinaDay(new Date().toISOString()),updated=chinaDay(t.progress_updated_at)===today;
 return <section className="task-progress-editor">
  <div><label htmlFor={progressControlId}>任务进度</label><strong>{t.progress===null&&!dirty.current?'未更新':value+'%'}</strong></div>
  <input id={progressControlId} type="range" min="0" max="100" step="1" value={value} disabled={!t.can_update_progress||busy} aria-label={t.title+'的任务进度'} aria-valuetext={value+'%'} onChange={e=>{dirty.current=true;setValue(Number(e.target.value));setMessage('松开后保存');}} onPointerUp={e=>{if(dirty.current)void save(Number(e.currentTarget.value));}} onKeyUp={e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)&&dirty.current)void save(Number(e.currentTarget.value));}} onBlur={e=>{if(dirty.current)void save(Number(e.currentTarget.value));}}/>
  {t.can_update_progress&&<button className="ghost" disabled={busy} onClick={()=>save(value)}>保存今日进度</button>}
  <p className={updated?'progress-fresh':'progress-stale'}>{t.status==='已完成'?'已审核通过 · 进度锁定':updated?'今日已更新':'今日未更新'}{t.progress_updated_at&&<> · {t.progress_updated_by_name||'负责人'} · {new Date(t.progress_updated_at).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit'})}</>}</p>
  {!t.can_update_progress&&t.status!=='已完成'&&<details className="progress-permission"><summary>进度修改权限</summary><p>仅项目负责人、管理员、统筹可修改；独立任务由任务负责人更新。</p></details>}
  {value===100&&t.status!=='已完成'&&<p>进度 100% 不代表审核通过，仍需完成审核。</p>}
  <span role="status">{message}</span>
 </section>;
}
function TaskActions({task:t,sync,editTask}:{task:Task;sync:(b:object)=>Promise<void>;editTask?:(t:Task)=>void}){
 const [busy,setBusy]=useState(false);
 const act=async(body:object)=>{setBusy(true);try{await sync(body);}catch(e){alert((e as Error).message);}finally{setBusy(false);}};
 return <div className="review-actions">
 {t.status==='已完成'&&t.can_edit_task&&editTask&&<button className="ghost" disabled={busy} onClick={()=>editTask(t)}>编辑资料</button>}
 {t.can_manage_rework&&<>{t.status!=='已完成'&&<button className="ghost" disabled={busy} onClick={()=>{if(['待审核','已完成'].includes(t.status)&&!confirm('保存修改后需重新提交审核，是否继续？'))return;editTask?.(t);}}>编辑加修</button>}<button className="danger-button" disabled={busy} onClick={()=>{if(confirm('确认删除此加修任务？对应绩效记录也将移除。'))act({action:'task.delete',id:t.id});}}>删除加修</button></>}
 {t.can_edit_urgent&&editTask&&t.status!=='已完成'&&<button className="ghost" disabled={busy} onClick={()=>{if(['待审核','已完成'].includes(t.status)&&!confirm('编辑保存后，该加急任务将恢复为待完成，原审核结果不再有效，需要重新提交审核。是否继续编辑？'))return;editTask(t);}}>编辑加急任务</button>}
 {t.can_delete_urgent&&<button className="danger-button" disabled={busy} onClick={()=>{if(confirm(`确认删除加急任务“${t.title}”？\n这条任务及其绩效统计将被移除，关联项目保留。界面无法撤销此操作。`))act({action:'task.delete',id:t.id});}}>删除加急任务</button>}
 {t.can_submit&&['待完成','进行中','待修改'].includes(t.status)&&<button className="primary" disabled={busy} onClick={()=>act({action:'task.submit',id:t.id})}>{busy?'提交中…':t.status==='待修改'?'修改完成，重新提交审核':'提交审核'}</button>}
 {t.status==='待审核'&&<strong className="review-badge">待审核 · 审核通过后才完结</strong>}
 {t.status==='待修改'&&<strong className="revision-badge">待修改 · 请按审核意见修改</strong>}
 {t.can_recall&&t.status==='已完成'&&<button disabled={busy} className="danger-button" onClick={()=>{const reason=prompt('撤回后任务恢复为待审核，不再计为已完成。请填写撤回原因：');if(reason!==null){if(!reason.trim()){alert('请填写撤回原因');return;}act({action:'task.recall',id:t.id,reason});}}}>撤回审核通过</button>}
 {!!t.recall_history?.length&&<details className="recall-history"><summary>审核撤回记录（{t.recall_history.length}）</summary>{t.recall_history.map(r=><p key={r.id}>{r.actor_name} · {new Date(r.created_at).toLocaleString()}<br/>{r.reason}</p>)}</details>}
 {t.can_review&&t.status==='待审核'&&<><button disabled={busy} className="primary" onClick={()=>{if(confirm('确认此任务审核通过？'))act({action:'task.review',id:t.id,decision:'approve',note:''});}}>审核通过</button><button disabled={busy} className="danger-button" onClick={()=>{const note=prompt('填写退回修改意见（必填）');if(note!==null)act({action:'task.review',id:t.id,decision:'reject',note});}}>退回修改</button></>}
 </div>;
}
function Modal({ title, children, close, save, remove, removeLabel='删除任务', disabled }: {
    title: string;
    children: React.ReactNode;
    close: () => void;
    save: () => void;
    remove?: () => void;
    removeLabel?: string;
    disabled: boolean;
}) { return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget)
    close(); }}><div className="modal"><div className="modal-title"><div><small>C2CLAB</small><h2>{title}</h2></div><button onClick={close}>×</button></div>{children}<div className="modal-actions">{remove && <button className="modal-delete" onClick={remove}>{removeLabel}</button>}<button onClick={close}>取消</button><button className="primary" disabled={disabled} onClick={save}>保存</button></div></div></div>; }
function StaffGroups({members,tasks,personId,select}:{members:Member[];tasks:Task[];personId?:number;select:(id:number)=>void}){
 const personButton=(m:Member)=><button key={m.id} className={personId===m.id?'active':''} onClick={()=>select(m.id)}><span>{m.name.slice(0,1)}</span><div><b>{m.name}{!m.active?'（已移除）':''}</b><small>#{m.id} · {roleName(m.role)}</small></div><em>{tasks.filter(t=>taskAssignedTo(t,m.id)&&t.status!=='已完成').length}</em></button>;
 const inactive=members.filter(m=>!m.active);
 const [collapsed,setCollapsed]=useState<string[]>([]);
 return <aside className="staff-list grouped-staff">{groupMembers(members.filter(m=>m.active===1)).map(g=><section key={g.label}><h3><button className="staff-group-toggle" type="button" aria-expanded={!collapsed.includes(g.label)} aria-controls={'roster-group-'+g.label} onClick={()=>setCollapsed(v=>v.includes(g.label)?v.filter(x=>x!==g.label):[...v,g.label])}><span aria-hidden="true">{collapsed.includes(g.label)?'▸':'▾'}</span>{g.label}<b>{g.members.length}</b></button></h3><div id={'roster-group-'+g.label} className="staff-group-members" hidden={collapsed.includes(g.label)}>{g.members.length?g.members.map(personButton):<p>暂无成员</p>}</div></section>)}{!!inactive.length&&<details className="historical-staff"><summary>历史人员档案 · {inactive.length}</summary><p>保留历史任务与绩效，可查看或恢复。</p>{inactive.map(personButton)}</details>}</aside>;
}
function GroupedMemberOptions({members}:{members:Member[]}){
 return <>{groupMembers(members).filter(g=>g.members.length).map(g=><optgroup key={g.label} label={g.label}>{g.members.map(m=><option key={m.id} value={m.id}>{m.name} · #{m.id}</option>)}</optgroup>)}</>;
}
function GroupedMemberPicker({members,selected,toggle}:{members:Member[];selected:(m:Member)=>boolean;toggle:(m:Member)=>void}){
 return <div className="grouped-picker">{groupMembers(members).map(g=><details key={g.label} className="picker-group"><summary>{g.label}<span>已选 {g.members.filter(selected).length} / {g.members.length}</span></summary><div className="member-picker">{g.members.length?g.members.map(m=><button type="button" key={m.id} aria-pressed={selected(m)} className={selected(m)?'selected':''} onClick={()=>toggle(m)}><span>{selected(m)?'✓':'+'}</span>{m.name}</button>):<small>暂无成员，请在团队管理中添加</small>}</div>{g.label==='线上团队'&&<small>选中的成员共同执行一条任务，可再次点击取消；收起不影响已选人员。</small>}</details>)}</div>;
}

function AllocationFields({members,values,onChange,title,help}:{members:Member[];values:Record<string,string>;onChange:(values:Record<string,string>)=>void;title:string;help:string}){
 if(!members.length)return null;
 const filled=members.filter(m=>values[m.id]!==undefined&&values[m.id]!=='');
 const total=Math.round(filled.reduce((sum,m)=>sum+(Number(values[m.id])||0),0)*100)/100;
 return <fieldset className="wide team-quantities allocation-fields"><legend>{title}</legend><p>{help}</p><div className="allocation-summary"><b>已选 {members.length} 人</b><span>已填写 {filled.length} 人 · 合计 {total} 张</span></div><div className="allocation-rows">{members.map(m=><label key={m.id}><span>{m.name}<small>{memberGroup(m)}</small></span><input aria-label={title+'：'+m.name} type="number" min="0" step="0.01" placeholder="待填写" value={values[m.id]??''} onChange={e=>onChange({...values,[m.id]:e.target.value})}/></label>)}</div></fieldset>;
}

function ProjectForm({ form, setForm, members, canEditFinal }: {
    canEditFinal:boolean;
    form: any;
    setForm: (x: any) => void;
    members: Member[];
}) {
    const selectedPeople: number[] = form.executor_ids || [];
    const toggleExecutor = (id: number) => setForm({ ...form, executor_ids: selectedPeople.includes(id) ? selectedPeople.filter(x => x !== id) : [...selectedPeople,id] });
    return <div className="form">{form.status==='已完成'&&<p className="field-help wide">补充已完成项目资料，不改变归档状态或任务审核结果。</p>}{[['项目编号', 'code'], ['项目名称', 'name'], ['客户', 'client'], ['总张数', 'total_count']].map(([l, k]) => <label key={k}>{l}<input value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })}/></label>)}<label>项目负责人<select value={form.owner_id||0} onChange={e => setForm({ ...form, owner_id:Number(e.target.value),owner:members.find(m=>m.id===Number(e.target.value))?.name||'' })}><option value={0}>选择花名册人员</option>{<GroupedMemberOptions members={members}/>}</select></label><label>审图人员<select value={form.reviewer_id||0} onChange={e=>setForm({...form,reviewer_id:Number(e.target.value)})}><option value={0}>未指定（任务可沿用项目审图人）</option>{<GroupedMemberOptions members={members.filter(m=>hasRole(m,'reviewer','admin'))}/>}</select></label><label>优先级<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}><option>低</option><option>中</option><option>高</option></select></label><label className="wide">项目执行人<GroupedMemberPicker members={members} selected={m=>selectedPeople.includes(m.id)} toggle={m=>toggleExecutor(m.id)}/><small className="field-help">可多选，人员来自“团队管理”花名册</small></label><AllocationFields members={members.filter(m=>selectedPeople.includes(m.id))} values={form.executor_quantities||{}} onChange={values=>setForm({...form,executor_quantities:values})} title="项目分图数量" help="逐人填写计划张数；保存项目不会自动生成任务。新建拆分任务时带入，不覆盖已有任务。"/><label>状态<select disabled={form.status==='已完成'} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{form.status==='已完成'&&<option>已完成</option>}<option>待开始</option><option>进行中</option><option>待审图</option><option>待客户反馈</option><option>修改中</option><option>加急</option></select></label>{[['开始时间', 'start_date'], ['一稿时间', 'draft_date'], ...(canEditFinal?[['Final时间', 'final_date']]:[])].map(([l, k]) => <label key={k}>{l}<input type="date" value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })}/></label>)}<label className="wide">完成小图链接<input type="url" placeholder="https://…（填写现有网盘或图片链接）" value={form.completion_preview_url || ''} onChange={e => setForm({ ...form, completion_preview_url: e.target.value })}/></label><label>{form.progress_task_count?'项目进度（任务自动汇总）':'项目进度'}<input type="number" min="0" max="100" disabled={form.status==='已完成'||!!form.progress_task_count} value={form.progress} onChange={e => setForm({ ...form, progress: e.target.value })}/>{!!form.progress_task_count&&<small>请在任务卡片上更新进度</small>}</label><label className="wide">备注<textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })}/></label></div>;
}
function TaskForm({ form, setForm, projects, members }: {
    form: any;
    setForm: (x: any) => void;
    projects: Project[];
    members: Member[];
}) { if(form.edit_completed)return <CompletedTaskForm form={form} setForm={setForm} projects={projects} members={members}/>; const selectedEmails: string[] = form.assignee_emails || (form.assignee_email ? [form.assignee_email] : []); const toggleAssignee = (m: Member) => { const next = selectedEmails.includes(m.email) ? selectedEmails.filter(x => x !== m.email) : [...selectedEmails, m.email]; const first = members.find(x => x.email === next[0]); setForm({ ...form, assignee_emails: next, assignee_email: first?.email || '', assignee_name: first?.name || '' }); }; return <div className="form"><label>所属项目<select value={form.project_code} onChange={e => {const p=projects.find(p=>p.code===e.target.value);setForm(form.dbId?{...form,project_code:e.target.value}:{...form,...projectAllocationDefaults(p,members)});}}><option value="">不关联项目（临时任务）</option>{projects.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label><label>任务名称<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })}/></label><label>负责人<select value={form.owner_id || 0} onChange={e => setForm({ ...form, owner_id:Number(e.target.value), owner_name:members.find(m=>m.id===Number(e.target.value))?.name||'' })}><option value={0}>未设置</option>{<GroupedMemberOptions members={members}/>}</select></label><label className="wide">执行人（可多选）<GroupedMemberPicker members={members} selected={m=>selectedEmails.includes(m.email)} toggle={toggleAssignee}/><small className="field-help">已选择 {selectedEmails.length} 人，将保留／生成 {assignmentGroups(members.filter(m=>selectedEmails.includes(m.email))).length} 条任务（线上团队合并为一条，其他人员各一条）</small></label><AllocationFields members={members.filter(m=>!hasRole(m,'team')&&selectedEmails.includes(m.email))} values={form.assignee_quantities||{}} onChange={values=>setForm({...form,assignee_quantities:values})} title="个人分图数量" help="内部员工每人一条任务，分别填写张数；各自的任务和绩效按个人数量记录。外包协作同样可单独填写。"/><AllocationFields members={members.filter(m=>hasRole(m,'team')&&selectedEmails.includes(m.email))} values={form.assignee_quantities||{}} onChange={values=>setForm({...form,assignee_quantities:values})} title="线上团队 · 个人实际完成数量" help="共同任务仍为一张卡；可先留空，完成后由负责人、主管、统筹或管理员补填，不自动平均分配。"/><label>审图人员<select value={form.reviewer_id||0} onChange={e=>setForm({...form,reviewer_id:Number(e.target.value)})}><option value={0}>未指定（任务可沿用项目审图人）</option>{<GroupedMemberOptions members={members.filter(m=>hasRole(m,'reviewer','admin'))}/>}</select></label><label>{members.some(m=>hasRole(m,'team')&&selectedEmails.includes(m.email))?'线上共同任务总量':'默认数量（个人未填时使用）'}<input value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })}/></label><label>任务状态<input readOnly value={form.status || '待完成'}/><small>由提交和审图操作更新</small></label><label>开始时间<input type="datetime-local" value={form.scheduled_at} onChange={e => setForm({ ...form, scheduled_at: e.target.value })}/></label><label>截止时间<input type="datetime-local" value={form.due_at} onChange={e => setForm({ ...form, due_at: e.target.value })}/></label>{form.is_rework?<p className="field-help">加修任务 · 按开始月份计入每位执行人的绩效。</p>:<label className="urgent-check"><input type="checkbox" checked={form.is_urgent} onChange={e => setForm({ ...form, is_urgent: e.target.checked })}/> 标记加急</label>}{(!countsForPerformance({...form,project_id:0}))&&<p className="field-help wide">此临时加急任务未关联项目，不计入绩效；关联项目后自动计入。</p>}<label className="wide">任务备注<textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })}/></label></div>; }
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
  <div className="wide"><b>补录参与人员</b><GroupedMemberPicker members={members.filter(m=>m.active===1&&!originalIds.includes(m.id))} selected={m=>added.includes(m.id)} toggle={m=>{const next=added.includes(m.id)?added.filter(id=>id!==m.id):[...added,m.id];const quantities={...form.assignee_quantities};if(!next.includes(m.id))delete quantities[m.id];setForm({...form,additional_assignee_ids:next,assignee_quantities:quantities});}}/><p className="field-help">只增加漏记人员，保留一条已完成任务。每位新增人员须填写实际完成数量；原人员数量不会自动平分。</p></div>
  <label>负责人<input readOnly value={form.owner_name||project?.owner||'未设置'}/></label>
  <label>审图人<input readOnly value={form.effective_reviewer_name||'未指定'}/></label>
  <label>{shared?'共同任务总量':'任务数量'}<input maxLength={100} value={form.quantity||''} onChange={e=>setForm({...form,quantity:e.target.value})}/></label>
  {shared&&<fieldset className="wide team-quantities"><legend>个人实际完成数量</legend>{participants.map((m:{id:number;name:string})=><label key={m.id}><span>{m.name}</span><input type="number" min="0" step="0.01" aria-label={m.name+'实际完成数量'} value={form.assignee_quantities?.[m.id]??''} onChange={e=>setForm({...form,assignee_quantities:{...form.assignee_quantities,[m.id]:e.target.value}})}/></label>)}</fieldset>}
  {([['开始时间','scheduled_at'],['截止时间','due_at']] as const).map(([label,key])=><label key={key}>{label}<input type="datetime-local" value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
  <p className="field-help wide">修改数量会同步到绩效；修改开始时间会调整绩效所属月份。一稿时间在所属项目中编辑。</p>
  <label className="wide">任务备注<textarea maxLength={10000} value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
 </div>;
}
function MemberForm({ form, setForm }: {
    form: any;
    setForm: (x: any) => void;
}) { return <div className="form"><label>员工/团队名称<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label>{hasRole(form,'team')?'档案标识（不用于登录）':'登录邮箱'}<input readOnly={hasRole(form,'team')&&String(form.email).endsWith('@c2clab.internal')} type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/></label><fieldset className="wide"><legend>权限角色（内部角色可兼任）</legend>{Object.entries(roleLabels).map(([role,label])=><label key={role} style={{display:'inline-flex',margin:'8px',gap:8}}><input type="checkbox" checked={String(form.role||'').split(',').includes(role)} onChange={e=>{const current=String(form.role||'').split(',').filter(Boolean); const next=e.target.checked?(['vendor','team'].includes(role)?[role]:[...current.filter(r=>!['vendor','team'].includes(r)),role]):current.filter(r=>r!==role);setForm({...form,role:next.join(',')||'employee'});}}/>{label}</label>)}<p>分组随角色同步：管理员／主管／统筹归管理，员工／审图人归内部，线上团队为固定成员，外包协作为偶尔合作人员。预留线上成员可改名，暂不开放登录；负责人和审图人仍需在项目或任务中指定。</p></fieldset></div>; }
