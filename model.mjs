import fs from 'node:fs';
import path from 'node:path';
import {STAGES,validateStageTasks} from './stage-progress.mjs';
export const statuses = ['pending','running','done','blocked'];
const tidy=(v,max=600)=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,max);
export function validateReport(v) {
 if(!v||typeof v!=='object'||Array.isArray(v)||!Array.isArray(v.tasks)||v.tasks.length>200)throw Error('需要 tasks 数组，最多 200 项');
 const ids=new Set();
 const tasks=v.tasks.map((x,i)=>{
   if(!x||typeof x!=='object')throw Error('无效任务 '+i);
   const id=tidy(x.id,80),title=tidy(x.title,180),status=x.status;
   if(!id||!title||ids.has(id)||!statuses.includes(status))throw Error('任务 ID、标题或状态无效：'+i);
   ids.add(id);
   const evidence=tidy(x.evidence,500);
   if(status==='done'&&!evidence)throw Error('完成步骤必须填写可验证依据：'+title);
   if(x.phase!==undefined&&!STAGES.includes(x.phase))throw Error('无效任务阶段：'+title);return {id,title,status,evidence,...(x.phase?{phase:x.phase}:{})};
 });
 const tests=(Array.isArray(v.tests)?v.tests:[]).slice(0,30).map(x=>{
   if(!x||!tidy(x.name,150)||!['pass','fail','pending','blocked'].includes(x.status))throw Error('测试状态无效');
   const evidence=tidy(x.evidence,500);
   if(x.status==='pass'&&!evidence)throw Error('通过的测试必须有依据');
   return {name:tidy(x.name,150),status:x.status,evidence};
 });
 const blockers=(Array.isArray(v.blockers)?v.blockers:[]).slice(0,20).map(x=>tidy(x,300)).filter(Boolean);
 const stageTasks=validateStageTasks(v.stageTasks);if(v.currentPhase!==undefined&&!STAGES.includes(v.currentPhase))throw Error('无效当前阶段');return {milestone:tidy(v.milestone,200),summary:tidy(v.summary,600),tasks,tests,blockers,...(stageTasks!==undefined?{stageTasks}:{}),...(v.currentPhase?{currentPhase:v.currentPhase}:{}),...(v.stageUpdatedAt&&typeof v.stageUpdatedAt==='object'?{stageUpdatedAt:Object.fromEntries(STAGES.filter(k=>Number.isFinite(Date.parse(v.stageUpdatedAt[k]))).map(k=>[k,new Date(v.stageUpdatedAt[k]).toISOString()]))}:{})};
}
export function progress(tasks){const t=Array.isArray(tasks)?tasks:[];const total=t.length,done=t.filter(v=>v.status==='done'||v.status==='completed').length;return {total,done,percent:total?Math.round(done/total*100):null,running:t.filter(x=>x.status==='running'||x.status==='inProgress'||x.status==='in_progress').length,blocked:t.filter(x=>x.status==='blocked').length};}
export function readReport(file){try{const stat=fs.statSync(file);if(stat.size>256*1024)return null; const r=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));return {...validateReport(r),updatedAt:r.updatedAt,revision:r.revision};}catch{return null;}}
export function writeReport(dir,id,input,expectedRevision){
 if(!/^[a-z][a-z0-9-]{1,39}$/.test(id))throw Error('无效项目 ID');
 const value=validateReport(input);fs.mkdirSync(dir,{recursive:true});
 const file=path.join(dir,id+'.json'),lock=file+'.lock',temp=file+'.'+process.pid+'.tmp';
 let fd;try{fd=fs.openSync(lock,'wx');const current=readReport(file),revision=Number(current?.revision||0);
 if(expectedRevision!==undefined&&Number(expectedRevision)!==revision)throw Error('版本冲突，先重新读取当前报告');
 const now=new Date().toISOString(),prior=new Map((current?.tasks??[]).map(t=>[t.id,t]));for(const t of value.tasks){const old=prior.get(t.id);if(!t.phase&&old?.phase&&old.title===t.title)t.phase=old.phase;}const stageTasks={...(current?.stageTasks??{}),...(value.stageTasks??{})},stageUpdatedAt={...(current?.stageUpdatedAt??{})};for(const k of STAGES)if(value.stageTasks&&Object.hasOwn(value.stageTasks,k))stageUpdatedAt[k]=now;const out={...value,...(Object.keys(stageTasks).length?{stageTasks,stageUpdatedAt}:{}),...(value.currentPhase?{currentPhase:value.currentPhase}:{}),updatedAt:now,revision:revision+1};
 fs.writeFileSync(temp,JSON.stringify(out,null,2),'utf8');fs.renameSync(temp,file);return out;
 } finally{if(fd!==undefined){fs.closeSync(fd);try{fs.unlinkSync(lock)}catch{};try{fs.unlinkSync(temp)}catch{}}}
}