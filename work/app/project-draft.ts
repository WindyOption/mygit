
import {wholeQuantity} from './quantity.ts';
export const quantityAmount=(value:unknown):bigint|null=>{
 const text=wholeQuantity(value);
 if(text===null)return null;
 const [whole,fraction='']=text.split('.');
 return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
};
export const quantityText=(value:bigint)=>`${value/100n}${value%100n?'.'+(value%100n).toString().padStart(2,'0').replace(/0$/,''):''}`;

/** One confirmation saves the current project and its new assignments in one transaction. */
export function projectWithNewTask(form:any,draft:any,members:{id:number;name:string;email:string;role:string;active?:number}[]){
 if(!String(form.name||'').trim())throw Error('请先填写项目名称');
 if(!String(draft.title||'').trim())throw Error('请填写任务名称');
 const emails:string[]=draft.assignee_emails||[];
 const people=members.filter(m=>m.active!==0&&emails.includes(m.email));
 if(!people.length||new Set(emails).size!==people.length)throw Error('请选择有效执行人员');
 if(!draft.scheduled_at)throw Error('请填写任务开始时间');
 const normalized={...draft,title:String(draft.title).trim(),assignee_emails:people.map(m=>m.email)};
 const quantities:Record<string,string>=draft.assignee_quantities||{};
 for(const person of people)if(quantityAmount(quantities[person.id])===null)throw Error(`请填写${person.name}的分图张数`);
 return {...form,new_tasks:[...(form.new_tasks||[]),normalized]};
}

export function compareProjectQuantities(declared:unknown,allocated:unknown){
 const target=quantityAmount(declared),actual=quantityAmount(allocated);
 if(String(declared??'').trim()==='')return {warning:'项目总张数未填写，请负责人补填后核对',mismatch:true};
 if(target===null||actual===null)return {warning:'有数量格式需要补正，暂不能核对汇总',mismatch:true};
 const diff=actual-target;
 return {warning:diff===0n?'':`数量不一致：项目登记 ${quantityText(target)} 张，任务合计 ${quantityText(actual)} 张，${diff>0n?'多':'少'} ${quantityText(diff<0n?-diff:diff)} 张`,mismatch:diff!==0n};
}
