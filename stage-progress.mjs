// Independent stage accounting: explicit stage lists always win; legacy attribution is limited and labeled.
export const STAGES=['development','repair','test'];
const STATES=['pending','running','done','blocked','unknown'];
const clean=(v,n)=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,n);
export function validateStageTasks(raw){
 if(raw===undefined)return undefined;
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!STAGES.includes(k)))throw Error('阶段清单只能包含 development、repair、test');
 const out={};
 for(const k of STAGES)if(Object.hasOwn(raw,k)){
  const arr=raw[k];if(!Array.isArray(arr)||arr.length>200)throw Error('每阶段最多 200 个任务');const ids=new Set();
  out[k]=arr.map((v,i)=>{if(!v||typeof v!=='object')throw Error('无效阶段任务');const id=clean(v.id,80),title=clean(v.title,180),status=v.status,evidence=clean(v.evidence,500);if(!id||!title||ids.has(id)||!STATES.includes(status))throw Error('阶段任务 ID、标题或状态无效：'+k+'/'+i);if(status==='done'&&!evidence)throw Error('阶段完成必须有依据：'+title);ids.add(id);return {id,title,status,evidence};});
 }
 return out;
}
function legacyStage(t){
 if(STAGES.includes(t?.phase))return {stage:t.phase,source:'tagged'};
 const title=String(t?.title||''),evidence=String(t?.evidence||'');
 // Explicit phase tags from the existing reporter, not keyword scans of arbitrary evidence.
 const tag=title.match(/(?:^|[\s·｜|])(?:\[|【)?(开发|修复|测试)(?:\]|】)?\s*[·：:｜|]/);
 const posted=evidence.match(/^(开发交付|修复交付|测试交付|测试验收)\s*[·：:｜|]/);
 const label=tag?.[1]||posted?.[1]?.slice(0,2);
 if(label)return {stage:{开发:'development',修复:'repair',测试:'test'}[label],source:'tagged'};
 // Legacy titles that themselves describe an explicit prototype/feature-first delivery, or a standalone verification task.
 // These entries are a partial categorization only: never interpret mere activity as a done state.
 if(/(?:首版|Demo|可玩演示)$|(?:首版|Demo)(?:\s|、|与)/i.test(title))return {stage:'development',source:'legacy'};
 if(/^(?:集中测试|完整回归|全量回归|回归测试|测试验收|实操截图|交互用户流录屏)|(?:全回归、安装版冒烟|同帧截图、MP4、性能和原版回归|万首库、休眠及设备回归)/.test(title))return {stage:'test',source:'legacy'};
 if(/^(?:修复|Bug 修复|缺陷修复)\s*[:：·]/i.test(title))return {stage:'repair',source:'legacy'};
 return null;
}
const statusFor=t=>t?.status==='completed'?'done':t?.status==='in_progress'?'running':STATES.includes(t?.status)?t.status:'unknown';
function summarize(items,source,updatedAt){
 const s={total:items.length,done:0,running:0,pending:0,blocked:0,unknown:0,percent:null,source,updatedAt:updatedAt||null,items:[]};
 for(const item of items){const status=statusFor(item);s[status]++;s.items.push({id:clean(item.id,80),title:clean(item.title,180),status})}
 if(s.total)s.percent=Math.round(s.done/s.total*100);return s;
}
export function phaseProgress(report,nativePlan=[]){
 const base=report?.tasks??nativePlan??[],group=Object.fromEntries(STAGES.map(k=>[k,[]])),sources=Object.fromEntries(STAGES.map(k=>[k,'none']));let unclassified=0;
 for(const t of base){const m=legacyStage(t);if(!m){unclassified++;continue;}group[m.stage].push(t);if(m.source==='legacy')sources[m.stage]='legacy';else if(sources[m.stage]==='none')sources[m.stage]='tagged';}
 const implementationEvidence=base.filter(t=>statusFor(t)!=='done'&&/(?:已接入|已提交|已有入口|路径核对完成|已核验源码|源码已备)/.test(String(t.evidence||''))).length;const res={current:STAGES.includes(report?.currentPhase)?report.currentPhase:null,unclassified,implementationEvidence,stages:{}};
 if(!res.current){const m=String(report?.milestone||'');if(/进入(?:已登记)?(?:问题|缺陷|Bug)?修复|当前(?:只)?修复|修复阶段|问题修复中/i.test(m))res.current='repair';else if(/进入集中测试|正在集中测试|集中测试中|集中测试阶段|测试验收阶段/.test(m)&&!/等待|待放行|未放行/.test(m))res.current='test';else if(/开发交付|当前只补齐|功能实现阶段|功能开发阶段|正在开发/.test(m))res.current='development';}
 for(const k of STAGES){let items=group[k],source=sources[k],updatedAt=report?.updatedAt||null;
  if(report?.stageTasks&&Object.hasOwn(report.stageTasks,k)){items=report.stageTasks[k];source='explicit';updatedAt=report.stageUpdatedAt?.[k]??updatedAt;}
  // Reported named test records are useful but are not the full acceptance matrix.
  if(k==='test'&&source==='none'&&Array.isArray(report?.tests)&&report.tests.length){items=report.tests.map((t,i)=>({id:'test-record-'+i,title:t.name,status:t.status==='pass'?'done':t.status==='fail'?'blocked':t.status}));source='test_records';}
  res.stages[k]=summarize(items,source,updatedAt);
 }
 return res;
}

export function sanitizePhases(v){
 const out={current:STAGES.includes(v?.current)?v.current:null,unclassified:Number.isSafeInteger(v?.unclassified)&&v.unclassified>=0?v.unclassified:0,implementationEvidence:Number.isSafeInteger(v?.implementationEvidence)&&v.implementationEvidence>=0?v.implementationEvidence:0,stages:{}};
 for(const k of STAGES){const a=v?.stages?.[k],source=['explicit','tagged','legacy','test_records'].includes(a?.source)?a.source:'none';const items=Array.isArray(a?.items)?a.items.slice(0,200):[];out.stages[k]=summarize(items,source,Number.isFinite(Date.parse(a?.updatedAt))?new Date(a.updatedAt).toISOString():null);}
 return out;
}