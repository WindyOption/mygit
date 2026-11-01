import {taskKind} from './task-performance';
export default function TaskKindField({value,onChange,label='任务类型'}:{value:any;onChange:(patch:any)=>void;label?:string}){
 return <label>{label}<select aria-label={label} value={taskKind(value)} onChange={e=>onChange({task_kind:e.target.value,is_rework:e.target.value==='rework'})}><option value="normal">普通修图</option><option value="rework">加修（新增修图）</option><option value="revision">修改（已有图片调整）</option></select></label>;
}
