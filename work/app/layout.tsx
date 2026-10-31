import type {Metadata} from 'next';
import './globals.css';
import './task-sort.css';
import './task-archive.css';
import './review.css';
export const metadata:Metadata={title:'C2CLAB 项目运营台',description:'C2CLAB 团队共享的项目排期、执行任务与员工权限后台'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="zh-CN"><body><div style={{background:'#a33b13',color:'white',padding:'10px',textAlign:'center'}}>本地测试副本 · 数据截至 2026-09-06 · 操作不会同步正式工作台</div>{children}</body></html>}
