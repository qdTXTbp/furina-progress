import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const ROOT=path.dirname(fileURLToPath(import.meta.url)),MiB=1024*1024;
export function settings(root=ROOT){
 let cfg={};try{cfg=JSON.parse(fs.readFileSync(path.join(root,'quota-settings.json'),'utf8').replace(/^\uFEFF/,''))}catch{}
 const threshold=Number(process.env.FURINA_PROGRESS_STOP_PERCENT??cfg.stopPercent??2),maxAge=Number(cfg.maxAgeMinutes??15);
 return {stopPercent:Number.isFinite(threshold)&&threshold>=0&&threshold<=100?threshold:2,maxAgeMinutes:Number.isFinite(maxAge)&&maxAge>=1&&maxAge<=120?maxAge:15};
}
export function parseQuota(line){
 if(!line.includes('"rate_limits"')||!line.includes('"token_count"'))return null;
 let r;try{r=JSON.parse(line)}catch{return null;}
 const p=r.payload,limits=p?.rate_limits,t=Date.parse(r.timestamp);
 if(r.type!=='event_msg'||p?.type!=='token_count'||limits?.limit_id!=='codex'||!Number.isFinite(t))return null;
 const windows=[];
 for(const key of ['primary','secondary']){
  const a=limits[key];if(!a||typeof a.used_percent!=='number'||!Number.isFinite(a.used_percent)||a.used_percent<0||a.used_percent>100||!Number.isInteger(a.window_minutes)||a.window_minutes<=0)continue;
  windows.push({key,usedPercent:a.used_percent,remainingPercent:100-a.used_percent,windowMinutes:a.window_minutes,resetAt:Number.isFinite(a.resets_at)&&a.resets_at>0?a.resets_at*1000:null});
 }
 if(!windows.length)return null;
 return {observedAt:t,windows};
}
export function readTail(file,max=4*MiB){
 let fd;try{
 const st=fs.statSync(file),n=Math.min(st.size,max);if(!n)return null;fd=fs.openSync(file,'r');const b=Buffer.alloc(n);const count=fs.readSync(fd,b,0,n,st.size-n);
 let s=b.subarray(0,count).toString('utf8');if(st.size>n){const i=s.indexOf('\n');if(i<0)return null;s=s.slice(i+1)}
 const lines=s.split('\n');if(!s.endsWith('\n'))lines.pop();
 let latest=null;for(let i=lines.length-1;i>=0;i--){const x=parseQuota(lines[i]);if(x&&(!latest||latest.observedAt<x.observedAt))latest=x;}
 return latest;
 }catch{return null}finally{if(fd!==undefined)fs.closeSync(fd)}
}
export function recentFiles(home,now=Date.now()){
 const dates=new Set();
 for(let i=0;i<4;i++){const v=new Date(now-i*86400000);dates.add([v.getFullYear(),String(v.getMonth()+1).padStart(2,'0'),String(v.getDate()).padStart(2,'0')].join('/'));dates.add(v.toISOString().slice(0,10).replaceAll('-','/'));}
 const list=[];for(const date of dates){const dir=path.join(home,'sessions',...date.split('/'));let items;try{items=fs.readdirSync(dir,{withFileTypes:true})}catch{continue}
 for(const item of items){if(!item.isFile()||!/^rollout-.*\.jsonl$/i.test(item.name))continue;const file=path.join(dir,item.name);try{const s=fs.statSync(file);list.push({file,mtime:s.mtimeMs,size:s.size})}catch{}}
 }return list.sort((a,b)=>b.mtime-a.mtime).slice(0,12);
}
export class QuotaMonitor{
 constructor(home=process.env.CODEX_HOME||path.join(os.homedir(),'.codex')){this.home=home;this.snap=null;this.cache=new Map();}
 poll(now=Date.now()){
 const files=recentFiles(this.home,now);const active=new Set(files.map(f=>f.file));for(const k of this.cache.keys())if(!active.has(k))this.cache.delete(k);
 for(const f of files){const key=f.mtime+':'+f.size;let c=this.cache.get(f.file);if(!c||c.key!==key){const x=readTail(f.file);const prior=c?.snapshot;const snap=x&&(!prior||x.observedAt>=prior.observedAt)?x:prior||null;c={key,snapshot:snap};this.cache.set(f.file,c)}
 if(c.snapshot&&c.snapshot.observedAt<=now+60000&&(!this.snap||c.snapshot.observedAt>this.snap.observedAt))this.snap=c.snapshot;
 }return this.snap;
 }
}
export function evaluate(snapshot,cfg=settings(),now=Date.now()){
 const base={source:'local-codex-log-snapshot',checkedAt:new Date(now).toISOString(),stopPercent:cfg.stopPercent,maxAgeMinutes:cfg.maxAgeMinutes};
 if(!snapshot)return {...base,status:'unknown',gate:'unknown',observedAt:null,windows:[],reason:'没有可核实的本地额度记录'};
 const age=Math.max(0,(now-snapshot.observedAt)/1000);
 const old=age>cfg.maxAgeMinutes*60||snapshot.observedAt>now+60000;
 const windows=snapshot.windows.map(w=>({...w,status:old?'stale':w.resetAt&&w.resetAt<=now?'expired':'fresh',remainingPercent:Math.round(w.remainingPercent*100)/100,resetAt:w.resetAt?new Date(w.resetAt).toISOString():null,resetInSeconds:w.resetAt?Math.max(0,Math.ceil((w.resetAt-now)/1000)):null}));
 const stale=windows.some(w=>w.status!=='fresh'),low=snapshot.windows.some((w,i)=>windows[i].status==='fresh'&&w.remainingPercent<=cfg.stopPercent+1e-8);
 const gate=low?'pause':stale?'unknown':'continue';
 return {...base,status:stale?'stale':'fresh',gate,observedAt:new Date(snapshot.observedAt).toISOString(),ageSeconds:Math.floor(age),windows,reason:low?'仍有效的额度窗口已达到预留阈值，请在安全阶段保存进度并结束本轮':stale?'部分或全部历史快照，不能确认当前额度或重置':'额度高于预留阈值'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const cfg=settings(),q=evaluate(new QuotaMonitor().poll(),cfg);
 console.log(JSON.stringify(q,null,2));if(process.argv.includes('--check'))process.exitCode=q.gate==='pause'?2:q.gate==='unknown'?3:0;
}
