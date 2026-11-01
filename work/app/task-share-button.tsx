import {useEffect,useRef,useState} from 'react';
import {taskNotice,taskUrl} from './task-links';
import './task-links.css';

export default function TaskShareButton({task}:{task:any}){
 const [copied,setCopied]=useState(false),[manual,setManual]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const input=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{setCopied(false);setManual('');},[task.id,task.title,task.due_at,task.task_kind,task.is_urgent]);
 useEffect(()=>{if(manual){input.current?.focus();input.current?.select();}},[manual]);
 return <div className="task-share-control"><button type="button" className="ghost" disabled={busy} title="复制任务名称、截止时间与直达链接" onClick={async()=>{
  setBusy(true);setCopied(false);setError('');
  try{const text=taskNotice(task,window.location.href);try{if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable');await navigator.clipboard.writeText(text);setCopied(true);}catch{setManual(text);}}
  catch(e){setError(e instanceof Error?e.message:'暂时无法复制，请刷新后重试');}finally{setBusy(false);}
 }}>{busy?'复制中…':'复制链接'}</button>
 {copied&&<><small className="task-copy-result" role="status">已复制任务信息和链接，可粘贴发送。</small><a className="task-open-link" href={taskUrl(task,window.location.href)}>打开任务</a></>}
 {error&&<small role="alert">{error}</small>}
 {manual&&<div className="task-copy-manual" role="dialog" aria-label="手动复制任务通知"><label>请复制以下任务信息<textarea ref={input} readOnly value={manual} aria-label="任务信息和链接" onFocus={e=>e.currentTarget.select()}/></label><button type="button" className="ghost" onClick={()=>input.current?.select()}>全选</button><button type="button" className="ghost" onClick={()=>setManual('')}>关闭</button></div>}
 </div>;
}
