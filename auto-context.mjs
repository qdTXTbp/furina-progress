import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
export function identify(root,sessionId){
 if(typeof sessionId!=='string'||!sessionId.trim()||sessionId.length>100)return null;
 try{const f=path.join(root,'projects.json');if(fs.statSync(f).size>256*1024)return null;const ps=JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));if(!Array.isArray(ps))return null;const hit=ps.filter(p=>p?.thread===sessionId&&/^[a-z][a-z0-9-]{1,39}$/.test(p.id));return hit.length===1?hit[0].id:null;}catch{return null}
}
export function hookContext(root,input){
 const event=input?.hook_event_name;if(!['SessionStart','UserPromptSubmit'].includes(event))return null;
 const id=identify(root,input?.session_id);if(!id)return null;
 // Only the exact configured root conversation is matched. Never read prompt or transcript text.
 const cmd=path.join(root,'control.mjs');
 return {hookSpecificOutput:{hookEventName:event,additionalContext:'Furina Progress：当前是已登记项目 '+id+'。多阶段开发任务自动使用 $furina-progress，无需用户复制提示词；开始、任务交接、重要测试或停工前运行 node "'+cmd+'" --project '+id+' --check，按用户优先级与安全额度处理。看板默认纯本地增量观察，日常不额外主动上报；仅明确计划新增或变更、关键验收、重大阻塞、安全停工或用户要求时用 report.mjs 保存真实证据和恢复步骤，在同一次必要上报中附 currentPhase 与 development/repair/test 三阶段独立 stageTasks，不额外调用模型。不改其他会话，不强杀进程。默认开发顺序：先完成功能,再修复问题和bug,再集中测试；保留必要的局部验证，立即处理阻塞或安全问题；额度与暂停保护优先，用户本轮明确指定的顺序优先。'}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 if(process.argv.includes('--current')){const p=identify(ROOT,process.env.CODEX_THREAD_ID);console.log(JSON.stringify({matched:!!p,project:p}));}
 else{try{const chunks=[];let size=0;for await(const c of process.stdin){size+=c.length;if(size>8*1024*1024)process.exit(0);chunks.push(c);}const data=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));const v=hookContext(ROOT,data);if(v)console.log(JSON.stringify(v));}catch{/* no output: never block or leak context */}}
}