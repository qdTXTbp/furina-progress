import fs from 'node:fs'; import path from 'node:path';
import {PassiveObserver} from './observer.mjs';
const MiB=1024*1024;
const active=['task_started'],ended=['task_complete','task_completed','turn_aborted','turn_failed'];
// Recover the last explicit lifecycle record before the initial incremental-read window.
// Read only bounded chunks, inspect complete JSONL records, and never infer running from text.
export function lifecycleBefore(file,before,size,maxBack=512*MiB){
 if(before<=0)return null;
 const lower=Math.max(0,before-maxBack),overlap=MiB,chunkSize=8*MiB,keys=[...active,...ended];let fd;
 try{fd=fs.openSync(file,'r');let end=Math.min(size,before+overlap);
  while(end>lower){const start=Math.max(lower,end-chunkSize);const b=Buffer.alloc(end-start),n=fs.readSync(fd,b,0,b.length,start),buf=b.subarray(0,n);let cursor=buf.length;
   while(cursor>0){const pos=Math.max(...keys.map(k=>buf.lastIndexOf(k,cursor-1)));if(pos<0)break;cursor=pos;const prev=buf.lastIndexOf(10,pos),next=buf.indexOf(10,pos);if((prev<0&&start>0)||next<0||next-prev>MiB||start+prev+1>before)continue;
    try{const line=buf.subarray(prev+1,next),r=JSON.parse(line.toString('utf8')),p=r.payload||{};if(r.type==='event_msg'&&keys.includes(p.type)&&typeof(p.turn_id||p.turnId)==='string'&&Number.isFinite(Date.parse(r.timestamp)))return Buffer.from(line);}catch{}
   }
   if(start===lower)break;end=start+overlap;
  }
 }catch{}finally{if(fd!==undefined)fs.closeSync(fd)}
 return null;
}

export class SessionState {
 constructor(){this.file=null;this.offset=0;this.buffer=Buffer.alloc(0);this.drop=false;this.turn=null;this.status='unknown';this.startedAt=null;this.endedAt=null;this.lastLogAt=null;this.plan=[];this.planAt=null;this.error=null;this.observer=new PassiveObserver();this.pendingPlans=new Map();this.planSequence=0;this.lastPlanSequence=0;}
 accept(line){
 if(!line.includes('task_started')&&!line.includes('task_complete')&&!line.includes('turn_aborted')&&!line.includes('turn_failed')&&!line.includes('plan_update')&&!line.includes('update_plan')&&!line.includes('"plan"')&&!line.includes('item_completed')&&!line.includes('function_call_output')&&!line.includes('custom_tool_call_output'))return;
 let r;try{r=JSON.parse(line.toString('utf8'));}catch{return;}this.observer.accept(r);const p=r.payload||{},t=p.type,turn=p.turn_id||p.turnId;
 if(r.type==='event_msg'&&active.includes(t)){
 if(turn&&turn!==this.turn){this.turn=turn;this.status='running';this.startedAt=r.timestamp;this.endedAt=null;this.plan=[];this.planAt=null;this.pendingPlans.clear();this.planSequence=0;this.lastPlanSequence=0;}return;
 }
 if(turn&&this.turn&&turn!==this.turn)return;
 if(r.type==='event_msg'&&ended.includes(t)){/* A bounded tail can include a genuine terminal event but not its start. */if(turn){if(!this.turn){this.turn=turn;this.startedAt=Number.isFinite(p.started_at)?new Date(p.started_at*1000).toISOString():null;}this.status=t==='turn_aborted'||t==='turn_failed'||p.error||['failed','cancelled','canceled','incomplete'].includes(p.status)?'terminated':'completed';this.endedAt=r.timestamp||null;}return;}
 if(!this.turn||this.status!=='running')return;
 let values;
 // A canonical plan event is authoritative; an outbound request is not completion.
 if(r.type==='event_msg'&&['plan','plan_update'].includes(t)&&Array.isArray(p.plan)){values=p.plan;this.lastPlanSequence=++this.planSequence;this.pendingPlans.clear();}
 if(r.type==='response_item'&&['function_call','custom_tool_call'].includes(t)&&p.name==='update_plan'&&typeof p.call_id==='string'){
  try{const requested=JSON.parse(p.arguments||p.input||'{}').plan;if(Array.isArray(requested)){this.pendingPlans.set(p.call_id,{plan:requested,seq:++this.planSequence});if(this.pendingPlans.size>64)this.pendingPlans.delete(this.pendingPlans.keys().next().value)}}catch{}
 }
 if(r.type==='response_item'&&['function_call_output','custom_tool_call_output'].includes(t)&&typeof p.call_id==='string'){
  const pending=this.pendingPlans.get(p.call_id);this.pendingPlans.delete(p.call_id);
  // Strict, known positive acknowledgement only; arbitrary outputs, failures and tail-only receipts are not plans.
  const accepted=typeof p.output==='string'&&/^Plan updated\.?$/.test(p.output.trim());
  if(pending&&accepted&&pending.seq>this.lastPlanSequence){values=pending.plan;this.lastPlanSequence=pending.seq;}
 }
 if(Array.isArray(values)){this.plan=values.slice(0,200).map((x,i)=>({id:'native-'+i,title:String(x.step||x.content||'任务').slice(0,180),status:x.status==='completed'?'done':/in.?progress/i.test(x.status)?'running':'pending',evidence:''}));this.planAt=r.timestamp;}
 }
 poll(file,maxInitial=32*MiB){
  if(!file){this.error='尚无本机活动日志';return;}
  try{const st=fs.statSync(file),size=st.size;
  if(this.file!==file||size<this.offset){Object.assign(this,new SessionState());this.file=file;this.offset=Math.max(0,size-maxInitial);this.drop=this.offset>0;if(this.offset>0){const seed=lifecycleBefore(file,this.offset,size);if(seed)this.accept(seed);}}
  this.lastLogAt=st.mtime.toISOString();
  if(size>this.offset){let fd=fs.openSync(file,'r');try{let budget=32*MiB;const buf=Buffer.alloc(MiB);
   while(this.offset<size&&budget>0){const n=fs.readSync(fd,buf,0,Math.min(buf.length,size-this.offset,budget),this.offset);if(!n)break;this.offset+=n;budget-=n;const chunk=buf.subarray(0,n);let i=0;
    while(i<n){const nl=chunk.indexOf(10,i);if(nl<0)break;const part=chunk.subarray(i,nl);
     if(!this.drop&&this.buffer.length+part.length<=MiB)this.accept(this.buffer.length?Buffer.concat([this.buffer,part]):part);
     this.buffer=Buffer.alloc(0);this.drop=false;i=nl+1;
    }
    const tail=chunk.subarray(i);if(!this.drop){if(this.buffer.length+tail.length<=MiB)this.buffer=Buffer.concat([this.buffer,tail]);else{this.buffer=Buffer.alloc(0);this.drop=true;}}
   }
  }finally{fs.closeSync(fd)}}
  this.error=null;this.catchingUp=this.offset<size;
  }catch{this.error='暂时无法读取会话日志';}
 }
 snapshot(now=Date.now()){const staleRun=this.status==='running'&&(!this.lastLogAt||now-Date.parse(this.lastLogAt)>10*60*1000);return {status:this.error?'unknown':this.catchingUp?'indexing':staleRun?'unknown':this.status,startedAt:this.startedAt,endedAt:this.endedAt,lastLogAt:this.lastLogAt,plan:this.plan,planAt:this.planAt,activity:this.observer.snapshot(),error:this.error|| (staleRun?'较长时间没有新日志，不能确认仍在运行':null)};}
}
export function discover(home,projects){
 const found=new Map(),root=path.join(home,'sessions');let entries=[];try{entries=fs.readdirSync(root,{recursive:true})}catch{return found;}
 for(const relative of entries){
 if(!/rollout-.*\.jsonl$/i.test(relative))continue;
 const candidate=projects.find(p=>path.basename(relative).includes(p.thread));if(!candidate)continue;
 const file=path.join(root,relative);let fd;
 try{const st=fs.statSync(file),b=Buffer.alloc(128*1024);fd=fs.openSync(file,'r');const n=fs.readSync(fd,b,0,b.length,0);const e=b.subarray(0,n).indexOf(10);if(e<0)continue;const meta=JSON.parse(b.subarray(0,e).toString('utf8').replace(/^\uFEFF/,''));if(meta.type!=='session_meta'||meta.payload?.id!==candidate.thread)continue;
 if(!found.has(candidate.id)||found.get(candidate.id).mtime<st.mtimeMs)found.set(candidate.id,{file,mtime:st.mtimeMs});
 }catch{}finally{if(fd!==undefined)fs.closeSync(fd)}
 }return found;
}