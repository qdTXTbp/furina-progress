import fs from 'node:fs';import path from 'node:path';
export const URI='ui://furina-progress/dashboard-stages-v1.html',LEGACY_URI='ui://furina-progress/dashboard.html',PASSIVE_URI='ui://furina-progress/dashboard-passive-v2.html',MIME='text/html;profile=mcp-app';
const schema={type:'object',properties:{},additionalProperties:false};
const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
export const tools=[
 {name:'open_dashboard',title:'进度看板',icons:[{src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAB5klEQVR4nO2bMVLDMBBFv/+4o6MIvQ/BKaDiBFRwBBoqZhiOABUnSBXOoz4UXAGGIjNGyLa0UmytN69ybK/i9yXH8sQGTtimkRZuru6+URGfH28il0azdIkwmjWJS4LgWuVjj525DdTOlAOlhZoYc2FqgVaGnBi7Y824x/Oo/UJuhHIO8rEh+DRae39IuHv6Sro8EgrJkfdpYVT83wjYVD78S8r3XVsoICSf0+t9Wijs9bPLZ+x3f9ddXN+LvoNQKB9iv3tdTwAuIP8rPiSfE0KLI0uknKupvV6C9hiN9kX6y2NhjP3K++d71QG4kSlpKIxjXNsXCcBNiPjbx4KaS75YADG92F9euteLBuAEk5RQGEvIZwdQYoa2lHhWAK6iITx7AK6A/Pb9ZXDbze0D5oQlhnwp+ZjtiwbQeaKpQz5Wbs4QmFpwkNZ4vhe7GepWIl/t3eCcEMYhjEMYp80prmlCM/sI2FY2oZk1gG2FExophHEI4xDGIYxDGIcwDmEcwjiEcSgpip3n+/tJ62L/+5c8I0AImZIZ2i6tm5KTPiDR9D/U/pxQKdQ/JlcSwjgs8dqJJnxHwjj0V6x5FITcGLujdoacmFqgkTEXSgu1MOXA3AZqJubYm5QGzb44qSEMzSP1BBbkBwQv0nhRrQl7AAAAAElFTkSuQmCC',mimeType:'image/png',sizes:['64x64']}],description:'Open the local project dashboard in Codex global sidebar or current conversation side panel. Interactive local project dashboard. Actions require direct user confirmation.',inputSchema:schema,annotations,_meta:{ui:{resourceUri:URI,visibility:['model','app']},'openai/ui':{entrypoints:[{type:'global'},{type:'thread'}]}}},
 {name:'read_dashboard',title:'Refresh local dashboard',description:'Read the same local dashboard snapshot for its panel only. No model task or mutations.',inputSchema:schema,annotations,_meta:{ui:{visibility:['app']}}},
 {name:'control_dashboard',title:'Apply user dashboard control',description:'App-only user-selected local control. Do not call from model.',inputSchema:{type:'object',properties:{key:{type:'string'},revision:{type:'integer'},action:{enum:['reorder','priority','threshold','pause','continue','preferences']},layout:{enum:['overview','workbench']},theme:{enum:['system','light','dark']},project:{type:'string'},order:{type:'array',items:{type:'string'}},task:{type:'string'},priority:{enum:['urgent','high','normal','low']},percent:{type:'integer'},confirm:{type:'boolean'}},required:['key','revision','action'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:false},_meta:{ui:{visibility:['app']}}}
];
const resource={uri:URI,name:'Furina Progress',description:'Live local project and quota dashboard',mimeType:MIME,_meta:{ui:{csp:{connectDomains:[],resourceDomains:[]},prefersBorder:false}}};
export function buildWidget(root){
 const read=n=>fs.readFileSync(path.join(root,n),'utf8');
 const app=read('app.js').replace("const readSnapshot=async()=>{const r=await fetch('/api/projects',{cache:'no-store'});if(!r.ok)throw Error();return r.json();};","const readSnapshot=async()=>await fpRead();");
 const css=read('style.css');
 return read('index.html').replace('<link rel="stylesheet" href="/style.css">','<style>'+css+'</style>').replace('<script src="/app.js" defer></script>','<script type="module">'+read('panel-bridge.js')+'\n'+app+'</script>');
}
import {sanitizeActivity} from './observer.mjs';import {sanitizePhases} from './stage-progress.mjs';
function safeSnapshot(s){
 // Exclude thread IDs, paths/URLs and original report evidence: side panel receives only user-facing progress labels and counts.
 return {checkedAt:s.checkedAt,quota:s.quota,actionKey:s.actionKey,controlRevision:s.controlRevision,preferences:s.preferences,projects:s.projects.map(p=>({id:p.id,name:p.name,description:'本地项目',color:p.color,source:p.source,progress:p.progress,phaseProgress:sanitizePhases(p.phaseProgress),control:p.control,view:p.view,resumeReason:p.resumeReason,native:{status:p.native.status,startedAt:p.native.startedAt,endedAt:p.native.endedAt,lastLogAt:p.native.lastLogAt,planAt:p.native.planAt,activity:sanitizeActivity(p.native.activity),plan:(p.native.plan||[]).map(t=>({id:t.id,title:t.title,status:t.status,evidence:''})),error:p.native.error},report:p.report?{updatedAt:p.report.updatedAt,milestone:p.report.milestone,summary:'详细证据请在本地浏览器查看',tasks:(p.report.tasks||[]).map(t=>({id:t.id,title:t.title,status:t.status,evidence:''})),tests:(p.report.tests||[]).map(t=>({name:t.name,status:t.status,evidence:''})),blockers:(p.report.blockers||[]).map(()=> '存在阻塞，请查看本地报告')}:null}))};
}
export function dispatch(r,root,getSnapshot,applyAction){
 if(!r||r.jsonrpc!=='2.0'||typeof r.method!=='string')return {jsonrpc:'2.0',id:r?.id??null,error:{code:-32600,message:'Invalid Request'}};
 if(!Object.hasOwn(r,'id'))return null;
 const reply=result=>({jsonrpc:'2.0',id:r.id,result}),error=(code,message)=>({jsonrpc:'2.0',id:r.id,error:{code,message}});
 switch(r.method){
 case 'initialize':return reply({protocolVersion:['2025-03-26','2025-06-18','2025-11-25','2026-01-26'].includes(r.params?.protocolVersion)?r.params.protocolVersion:'2025-11-25',capabilities:{tools:{listChanged:false},resources:{listChanged:false}},serverInfo:{name:'furina-progress',title:'Furina Progress',version:'2.2.0',icons:[{src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAB5klEQVR4nO2bMVLDMBBFv/+4o6MIvQ/BKaDiBFRwBBoqZhiOABUnSBXOoz4UXAGGIjNGyLa0UmytN69ybK/i9yXH8sQGTtimkRZuru6+URGfH28il0azdIkwmjWJS4LgWuVjj525DdTOlAOlhZoYc2FqgVaGnBi7Y824x/Oo/UJuhHIO8rEh+DRae39IuHv6Sro8EgrJkfdpYVT83wjYVD78S8r3XVsoICSf0+t9Wijs9bPLZ+x3f9ddXN+LvoNQKB9iv3tdTwAuIP8rPiSfE0KLI0uknKupvV6C9hiN9kX6y2NhjP3K++d71QG4kSlpKIxjXNsXCcBNiPjbx4KaS75YADG92F9euteLBuAEk5RQGEvIZwdQYoa2lHhWAK6iITx7AK6A/Pb9ZXDbze0D5oQlhnwp+ZjtiwbQeaKpQz5Wbs4QmFpwkNZ4vhe7GepWIl/t3eCcEMYhjEMYp80prmlCM/sI2FY2oZk1gG2FExophHEI4xDGIYxDGIcwDmEcwjiEcSgpip3n+/tJ62L/+5c8I0AImZIZ2i6tm5KTPiDR9D/U/pxQKdQ/JlcSwjgs8dqJJnxHwjj0V6x5FITcGLujdoacmFqgkTEXSgu1MOXA3AZqJubYm5QGzb44qSEMzSP1BBbkBwQv0nhRrQl7AAAAAElFTkSuQmCC',mimeType:'image/png',sizes:['64x64']}]}});
 case 'ping':return reply({});
 case 'tools/list':return reply({tools});
 case 'resources/list':return reply({resources:[resource]});
 case 'resources/templates/list':return reply({resourceTemplates:[]});
 case 'prompts/list':return reply({prompts:[]});
 case 'resources/read':if(![URI,LEGACY_URI,PASSIVE_URI].includes(r.params?.uri))return error(-32602,'Unknown resource');return reply({contents:[{...resource,uri:r.params.uri,text:buildWidget(root)}]});
 case 'tools/call':{
 const name=r.params?.name;if(!tools.some(t=>t.name===name))return error(-32602,'Unknown tool');
 if(name==='control_dashboard'){if(!applyAction)return error(-32602,'Controls unavailable');try{const out=applyAction(r.params?.arguments);return reply({content:[{type:'text',text:out.message}],_meta:{'furina/dashboard':safeSnapshot(out.snapshot)}})}catch(e){return reply({isError:true,content:[{type:'text',text:e.message}]})}}
 if(r.params?.arguments&&Object.keys(r.params.arguments).length)return error(-32602,'Unexpected arguments');
 return reply({content:[{type:'text',text:'本地看板已就绪。'}],_meta:{'furina/dashboard':safeSnapshot(getSnapshot())}});
 }
 default:return error(-32601,'Method not found');
 }
}
export function handleMcp(req,res,root,getSnapshot,expectedOrigin,applyAction){
 if(req.headers.origin&&req.headers.origin!==expectedOrigin){res.writeHead(403);res.end();return;}
 if(req.method!=='POST'){res.writeHead(405,{'Allow':'POST'});res.end();return;}
 if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json')){res.writeHead(415);res.end();return;}
 let size=0,chunks=[],done=false;
 const send=(code,obj)=>{if(done)return;done=true;res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(obj===undefined?'':JSON.stringify(obj));};
 req.on('data',c=>{size+=c.length;if(size>65536){send(413);req.resume();return;}if(!done)chunks.push(c)});
 req.on('end',()=>{if(done)return;let r;try{r=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return send(400,{jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})}try{const out=dispatch(r,root,getSnapshot,applyAction);if(out===null)return send(202);send(200,out);}catch{return send(500,{jsonrpc:'2.0',id:r?.id??null,error:{code:-32603,message:'Internal error'}})}});
 req.on('error',()=>send(400));
}
