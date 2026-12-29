import fs from 'node:fs'; import path from 'node:path';
const MiB=1024*1024;
const active=['task_started'],ended=['task_complete','task_completed','turn_aborted','turn_failed'];
export class SessionState {
 constructor(){this.file=null;this.offset=0;this.buffer=Buffer.alloc(0);this.drop=false;this.turn=null;this.status='unknown';this.startedAt=null;this.lastLogAt=null;this.plan=[];this.planAt=null;this.error=null;}
 accept(line){
 if(!line.includes('task_started')&&!line.includes('task_complete')&&!line.includes('turn_aborted')&&!line.includes('turn_failed')&&!line.includes('plan_update')&&!line.includes('update_plan')&&!line.includes('"plan"'))return;
 let r;try{r=JSON.parse(line.toString('utf8'));}catch{return;}const p=r.payload||{},t=p.type,turn=p.turn_id||p.turnId;
 if(r.type==='event_msg'&&active.includes(t)){
 if(turn!==this.turn){this.turn=turn||null;this.status='running';this.startedAt=r.timestamp;this.plan=[];this.planAt=null;}return;
 }
 if(turn&&this.turn&&turn!==this.turn)return;
 if(r.type==='event_msg'&&ended.includes(t)){if(this.turn)this.status=t==='turn_aborted'||t==='turn_failed'||p.error||['failed','cancelled','canceled','incomplete'].includes(p.status)?'terminated':'completed';return;}
 if(!this.turn||this.status!=='running')return;
 let values;if(r.type==='event_msg'&&['plan','plan_update'].includes(t))values=p.plan;
 if(r.type==='response_item'&&['function_call','custom_tool_call'].includes(t)&&String(p.name||'').endsWith('update_plan')){try{values=JSON.parse(p.arguments||p.input||'{}').plan}catch{}}
 if(Array.isArray(values)){this.plan=values.slice(0,200).map((x,i)=>({id:'native-'+i,title:String(x.step||x.content||'任务').slice(0,180),status:x.status==='completed'?'done':/in.?progress/i.test(x.status)?'running':'pending',evidence:''}));this.planAt=r.timestamp;}
 }
 poll(file,maxInitial=256*MiB){
  if(!file){this.error='尚无本机活动日志';return;}
  try{const st=fs.statSync(file),size=st.size;
  if(this.file!==file||size<this.offset){Object.assign(this,new SessionState());this.file=file;this.offset=Math.max(0,size-maxInitial);this.drop=this.offset>0;}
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
 snapshot(){return {status:this.catchingUp?'indexing':this.status,startedAt:this.startedAt,lastLogAt:this.lastLogAt,plan:this.plan,planAt:this.planAt,error:this.error};}
}
export function discover(home,projects){
 const found=new Map(),root=path.join(home,'sessions');let entries=[];try{entries=fs.readdirSync(root,{recursive:true})}catch{return found;}
 for(const relative of entries){
 if(!/rollout-.*\.jsonl$/i.test(relative))continue;
 const candidate=projects.find(p=>typeof p.thread==="string"&&p.thread.length===36&&path.basename(relative).includes(p.thread));if(!candidate)continue;
 const file=path.join(root,relative);let fd;
 try{const st=fs.statSync(file),b=Buffer.alloc(128*1024);fd=fs.openSync(file,'r');const n=fs.readSync(fd,b,0,b.length,0);const e=b.subarray(0,n).indexOf(10);if(e<0)continue;const meta=JSON.parse(b.subarray(0,e).toString('utf8').replace(/^\uFEFF/,''));if(meta.type!=='session_meta'||meta.payload?.id!==candidate.thread)continue;
 if(!found.has(candidate.id)||found.get(candidate.id).mtime<st.mtimeMs)found.set(candidate.id,{file,mtime:st.mtimeMs});
 }catch{}finally{if(fd!==undefined)fs.closeSync(fd)}
 }return found;
}