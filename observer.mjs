// Local, bounded, read-only evidence extraction. Never store command/output/message text.
const KINDS=['command','test','build','change','tool','agent','plan'];
const OUTCOMES=['ok','fail','unknown','recorded'];
const safeTime=v=>{const n=Date.parse(v);return Number.isFinite(n)?new Date(n).toISOString():null};
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
function commandKind(command){
 let raw=command;
 // The Windows host records shell argv. Unwrap only the known single-script command form.
 if(Array.isArray(raw)&&typeof raw[0]==='string'&&/(?:^|[\\/])(?:powershell|pwsh)(?:\.exe)?$/i.test(raw[0])){const i=raw.findIndex(x=>typeof x==='string'&&/^-(?:command|c)$/i.test(x));if(i>=1&&i===raw.length-2)raw=raw[i+1];}
 const s=(Array.isArray(raw)&&raw.every(x=>typeof x==='string')?raw.join(' '):typeof raw==='string'?raw:'').trim();
 // Only simple, direct command invocations, not scripts, echoes, shell wrappers or compound expressions.
 if(!s||s.length>2048||/[;|&\r\n<>]/.test(s))return 'command';
 const direct=s.replace(/^["']?(?:[^\s"']*[\\/])?([\w.-]+)(?:\.exe|\.cmd|\.bat)?["']?(?=\s|$)/i,(_,name)=>name.replace(/\.(?:exe|cmd|bat)$/i,''));
 if(/^(?:node\s+--test\b|(?:python|python3|py)\s+-m\s+pytest\b|(?:pytest|vitest|jest|ctest)\b|(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test\b|(?:cargo|dotnet|flutter|go|gradle|gradlew)\s+test\b)/i.test(direct))return 'test';
 if(/^(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?build\b|(?:cargo|dotnet|flutter|go)\s+build\b|cmake\s+--build\b|(?:gradle|gradlew)\s+assemble\b)/i.test(direct))return 'build';
 return 'command';
}
function testSummary(output){
 if(typeof output!=='string')return null;
 const lines=output.slice(-32768).split(/\r?\n/).map(x=>x.trim());
 // Only preserve exact numeric terminal summary lines; never retain stdout.
 let nums={};for(const line of lines){const m=line.match(/^(?:#|ℹ)\s+(tests|pass|fail)\s+(\d{1,8})$/u);if(m){if(m[1]==='tests')nums={};nums[m[1]]=Number(m[2]);}}
 if(Number.isInteger(nums.tests)&&Number.isInteger(nums.pass)&&Number.isInteger(nums.fail)&&nums.pass+nums.fail<=nums.tests)
  return {framework:'node',total:nums.tests,passed:nums.pass,failed:nums.fail};
 // pytest's final summary is explicitly labeled, may include skips/warnings.
 for(let i=lines.length-1;i>=0;i--){const m=lines[i].match(/^=+\s*((?:\d+\s+(?:passed|failed|skipped|xfailed|xpassed|deselected|errors?|warnings?)(?:,\s*)?)+)\s+in\s+[\d.]+s\s*=+$/i);if(!m)continue;const fields={};for(const x of m[1].matchAll(/(\d+)\s+(\w+)/g))fields[x[2]]=Number(x[1]);const passed=fields.passed||0,failed=(fields.failed||0)+(fields.error||fields.errors||0),total=passed+failed+(fields.skipped||0)+(fields.xfailed||0)+(fields.xpassed||0);if(total>0&&total<=1e8)return {framework:'pytest',total,passed,failed};}
 return null;
}
function outcome(item){
 const code=item.exit_code;
 if(item.status==='failed'||item.status==='declined'||item.status==='cancelled'||(Number.isInteger(code)&&code!==0))return 'fail';
 if(item.type==='CommandExecution')return item.status==='completed'&&code===0?'ok':'unknown';
 return item.status==='completed'?'ok':'unknown';
}
export function observation(record){
 const p=record?.payload||{},at=safeTime(record?.timestamp);if(!at)return null;
 let kind,result,key,summary=null;
 if(record.type==='event_msg'&&p.type==='item_completed'){
  const item=p.item||{};
  if(item.type==='CommandExecution'){kind=commandKind(item.command);result=outcome(item);summary=testSummary(item.aggregated_output);}
  else if(item.type==='FileChange'){kind='change';result=outcome(item);}
  else if(item.type==='McpToolCall'){kind='tool';result='recorded';}
  else if(item.type==='SubAgentActivity'){kind='agent';result='recorded';}
  else return null;
  key=typeof item.id==='string'?'item:'+item.id:null;
 }else if(record.type==='response_item'&&['function_call_output','custom_tool_call_output'].includes(p.type)){
  // A tool reply is not a successful command or a completed product task.
  kind='tool';result='recorded';key=typeof p.call_id==='string'?'reply:'+p.call_id:null;
 }else if(record.type==='event_msg'&&['plan','plan_update'].includes(p.type)&&Array.isArray(p.plan)){
  kind='plan';result='recorded';key=null;
 }else return null;
 return {at,kind,result,key,summary};
}
export class PassiveObserver{
 constructor(){this.since=null;this.lastAt=null;this.recent=[];this.testSummaries=[];this.seen=new Set();this.counts=Object.fromEntries(KINDS.map(k=>[k,{ok:0,fail:0,unknown:0,recorded:0}]));}
 accept(record){
  const event=observation(record);if(!event)return;
  if(event.key){if(this.seen.has(event.key))return;this.seen.add(event.key);if(this.seen.size>4096)this.seen.delete(this.seen.values().next().value)}
  const {at,kind,result}=event;this.since=!this.since||at<this.since?at:this.since;this.lastAt=!this.lastAt||at>this.lastAt?at:this.lastAt;
  this.counts[kind][result]++;if(event.summary){this.testSummaries.push({at,...event.summary});this.testSummaries.sort((a,b)=>a.at.localeCompare(b.at));if(this.testSummaries.length>5)this.testSummaries.shift();}this.recent.push({at,kind,result});this.recent.sort((a,b)=>a.at.localeCompare(b.at));if(this.recent.length>10)this.recent.shift();
 }
 snapshot(){return sanitizeActivity({since:this.since,lastAt:this.lastAt,counts:this.counts,recent:this.recent,testSummaries:this.testSummaries});}
}
export function sanitizeActivity(v={}){
 if(!v||typeof v!=='object')v={};
 return {since:safeTime(v.since),lastAt:safeTime(v.lastAt),testSummaries:(Array.isArray(v.testSummaries)?v.testSummaries:[]).filter(x=>['node','pytest'].includes(x?.framework)&&safeTime(x?.at)&&[x.total,x.passed,x.failed].every(n=>Number.isSafeInteger(n)&&n>=0)&&x.passed+x.failed<=x.total).slice(-5).map(x=>({at:safeTime(x.at),framework:x.framework,total:x.total,passed:x.passed,failed:x.failed})),counts:Object.fromEntries(KINDS.map(k=>[k,Object.fromEntries(OUTCOMES.map(o=>[o,count(v.counts?.[k]?.[o])]))])),recent:(Array.isArray(v.recent)?v.recent:[]).filter(x=>KINDS.includes(x?.kind)&&OUTCOMES.includes(x?.result)&&safeTime(x?.at)).slice(-10).map(x=>({at:safeTime(x.at),kind:x.kind,result:x.result}))};
}
