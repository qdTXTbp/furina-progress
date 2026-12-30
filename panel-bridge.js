// MCP Apps host bridge, no direct network from iframe or model calls.
let requestId=0,ready=null,hostOrigin='*';const pending=new Map();
function rpc(method,params={}){
 const id=++requestId;return new Promise((resolve,reject)=>{
 const timeout=setTimeout(()=>{pending.delete(id);reject(new Error('侧栏桥接超时'));},8000);
 pending.set(id,{resolve,reject,timeout});window.parent.postMessage({jsonrpc:'2.0',id,method,params},hostOrigin);
 });
}
window.addEventListener('message',e=>{if(e.source!==window.parent||!e.data||e.data.jsonrpc!=='2.0')return;const m=e.data;
 if(pending.has(m.id)){const x=pending.get(m.id);pending.delete(m.id);clearTimeout(x.timeout);if(e.origin&&e.origin!=='null')hostOrigin=e.origin;m.error?x.reject(new Error('桥接请求失败')):x.resolve(m.result);}
});
async function initBridge(){await rpc('ui/initialize',{appInfo:{name:'Furina Progress',version:'2.2.0'},appCapabilities:{},protocolVersion:'2026-01-26'});window.parent.postMessage({jsonrpc:'2.0',method:'ui/notifications/initialized',params:{}},hostOrigin);}
async function fpRead(){if(document.hidden)throw new Error('hidden');if(!ready){ready=initBridge().catch(e=>{ready=null;throw e;});}
 await ready;const r=await rpc('tools/call',{name:'read_dashboard',arguments:{}});const data=r?._meta?.['furina/dashboard']??r?.structuredContent?.dashboard;if(!data||!Array.isArray(data.projects))throw new Error('no dashboard data');return data;
}

async function fpControl(command){if(!ready)await fpRead();const r=await rpc('tools/call',{name:'control_dashboard',arguments:command});if(r?.isError)throw Error(r.content?.[0]?.text||'控制失败');return {message:r.content?.[0]?.text||'已提交',snapshot:r?._meta?.['furina/dashboard']};}
