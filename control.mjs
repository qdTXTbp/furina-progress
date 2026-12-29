import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readReport} from './model.mjs';import {QuotaMonitor,evaluate,settings} from './quota.mjs';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))}catch{return d}};
export const preferences=v=>({layout:['overview','workbench'].includes(v?.layout)?v.layout:'overview',theme:['system','light','dark'].includes(v?.theme)?v.theme:'system'});
export function loadControl(root){const v=read(path.join(root,'control-state.json'),{});return {revision:Number.isSafeInteger(v.revision)?v.revision:0,order:Array.isArray(v.order)?v.order:[],projects:v.projects&&typeof v.projects==='object'?v.projects:{},preferences:preferences(v.preferences)}}
export function projectControl(state,id){const v=Object.hasOwn(state.projects,id)?state.projects[id]:{};return {mode:v.mode==='pause'?'pause':'run',requestId:v.requestId||null,requestedAt:v.requestedAt||null,ackAt:v.ackAt||null,priorities:v.priorities&&typeof v.priorities==='object'?v.priorities:{},launch:v.launch||null}}
function atomic(file,data){const tmp=file+'.'+crypto.randomUUID()+'.tmp';try{fs.writeFileSync(tmp,JSON.stringify(data,null,2),'utf8');fs.renameSync(tmp,file)}finally{try{fs.unlinkSync(tmp)}catch{}}}
export function transaction(root,fn){const file=path.join(root,'control-state.json'),lock=file+'.lock';let fd;try{fd=fs.openSync(lock,'wx');const state=loadControl(root);const result=fn(state);state.revision++;atomic(file,state);return {state,result};}finally{if(fd!==undefined){fs.closeSync(fd);try{fs.unlinkSync(lock)}catch{}}}}
export function orderProjects(projects,state){const known=new Map(projects.map(p=>[p.id,p])),out=[];for(const id of state.order){if(known.has(id)){out.push(known.get(id));known.delete(id)}}return out.concat([...known.values()])}
const own=(o,k)=>Object.hasOwn(o,k);
export function applyControl(root,projects,command,context={}){
 if(!command||typeof command!=='object'||Array.isArray(command))throw Error('无效操作');
 const ids=projects.map(p=>p.id),p=projects.find(x=>x.id===command.project),action=command.action;
 return transaction(root,s=>{
  if(command.revision!==s.revision)throw Error('看板已有更新，请刷新后重试');
  if(action==='preferences'){if(command.layout===undefined&&command.theme===undefined)throw Error('缺少界面偏好');if(command.layout!==undefined&&!['overview','workbench'].includes(command.layout))throw Error('无效布局');if(command.theme!==undefined&&!['system','light','dark'].includes(command.theme))throw Error('无效主题');s.preferences=preferences({...s.preferences,...(command.layout===undefined?{}:{layout:command.layout}),...(command.theme===undefined?{}:{theme:command.theme})});return '界面偏好已保存';}
  if(action==='reorder'){
   if(!Array.isArray(command.order)||command.order.length!==ids.length||new Set(command.order).size!==ids.length||command.order.some(x=>!ids.includes(x)))throw Error('排序必须包含所有已登记项目');
   s.order=command.order;return '排序已保存';
  }
  if(action==='threshold'){
   if(process.env.FURINA_PROGRESS_STOP_PERCENT!==undefined)throw Error('环境变量已覆盖阈值，请先解除覆盖');
   if(!Number.isInteger(command.percent)||command.percent<0||command.percent>100)throw Error('额度阈值必须为 0–100 的整数');
   if(command.confirm!==true)throw Error('请确认额度阈值');
   atomic(path.join(root,'quota-settings.json'),{...read(path.join(root,'quota-settings.json'),{}),stopPercent:command.percent});return '安全额度已保存';
  }
  if(!p)throw Error('未知项目');
  const old=projectControl(s,p.id), c={...old,priorities:{...old.priorities}};
  if(action==='priority'){
   const task=(p.report?.tasks??p.native?.plan??[]).find(x=>x.id===command.task);
   if(!task||task.status==='done')throw Error('只允许调整未完成任务');
   if(!['urgent','high','normal','low'].includes(command.priority))throw Error('无效优先级');
   if(command.priority==='normal')delete c.priorities[task.id];else Object.defineProperty(c.priorities,task.id,{value:command.priority,writable:true,enumerable:true,configurable:true});
   s.projects[p.id]=c;return '优先级已保存，等会话下个检查点读取';
  }
  if(command.confirm!==true)throw Error('请确认操作');
  if(action==='pause'){
   if(c.mode==='pause')throw Error('暂停请求已存在');
   c.mode='pause';c.requestId=crypto.randomUUID();c.requestedAt=new Date().toISOString();c.ackAt=null;
   s.projects[p.id]=c;return '暂停请求已保存；会话将在安全检查点停止';
  }
  if(action==='continue'){
   if(context.quota?.gate!=='continue')throw Error('额度低于安全阈值或快照未知，不能从看板启动/恢复');
   c.mode='run';c.requestId=null;c.requestedAt=null;c.ackAt=null;
   s.projects[p.id]=c;return '继续许可已保存';
  }
  throw Error('未知操作');
 });
}
export function ackPause(root,id,requestId,report){
 return transaction(root,s=>{const c=projectControl(s,id);if(c.mode!=='pause'||c.requestId!==requestId)throw Error('暂停请求已经改变');
  if(!report?.updatedAt||Date.parse(report.updatedAt)<Date.parse(c.requestedAt))throw Error('先保存最新报告和恢复步骤');
  s.projects[id]={...c,ackAt:new Date().toISOString()};return '已确认安全检查点';});
}
export function checkControl(root,id,q){
 const state=loadControl(root),c=projectControl(state,id),report=readReport(path.join(root,'reports',id+'.json'));
 const tasks=(report?.tasks??[]).filter(t=>t.status!=='done').map(t=>({id:t.id,title:t.title,status:t.status,priority:own(c.priorities,t.id)?c.priorities[t.id]:'normal'}));
 const rank={urgent:0,high:1,normal:2,low:3};tasks.sort((a,b)=>rank[a.priority]-rank[b.priority]);
 return {project:id,control:c,gate:c.mode==='pause'||q.gate==='pause'?'pause':q.gate,quota:q,tasks};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{const args=process.argv.slice(2),val=k=>args.includes(k)?args[args.indexOf(k)+1]:undefined,id=val('--project'),ps=read(path.join(ROOT,'projects.json'),[]);
 if(!ps.some(p=>p.id===id))throw Error('未知项目，请使用 --project 已登记ID');
 if(args.includes('--ack')){const r=ackPause(ROOT,id,val('--ack'),readReport(path.join(ROOT,'reports',id+'.json')));console.log(JSON.stringify({ok:true,message:r.result}));}
 else{const q=evaluate(new QuotaMonitor().poll(),settings(ROOT)),v=checkControl(ROOT,id,q);console.log(JSON.stringify(v,null,2));if(args.includes('--check'))process.exitCode=v.gate==='pause'?2:v.gate==='unknown'?3:0;}
 }catch(e){console.error(e.message);process.exitCode=1}
}