import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath} from 'node:url';import {discover,SessionState} from './sessions.mjs';import {readReport,progress} from './model.mjs';import {QuotaMonitor,evaluate,settings} from './quota.mjs';import {handleMcp} from './mcp-panel.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),projects=JSON.parse(fs.readFileSync(path.join(root,'projects.json'),'utf8').replace(/^\uFEFF/,''));
const home=process.env.CODEX_HOME||path.join(os.homedir(),'.codex');const states=new Map(projects.map(p=>[p.id,new SessionState()]));let files=new Map(),last=0,quotaLast=0;const quotaMonitor=new QuotaMonitor(home);
function refresh(){if(Date.now()-quotaLast>5000){quotaMonitor.poll();quotaLast=Date.now();}if(Date.now()-last>5000){files=discover(home,projects);last=Date.now();}for(const p of projects)states.get(p.id).poll(files.get(p.id)?.file);}
refresh();const timer=setInterval(refresh,2000);const port=Number(process.env.FURINA_PROGRESS_PORT||47841);const host='127.0.0.1';
const publicFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
function snapshot(){return {checkedAt:new Date().toISOString(),quota:evaluate(quotaMonitor.snap,settings(root)),projects:projects.map(p=>{const native=states.get(p.id).snapshot(),report=readReport(path.join(root,'reports',p.id+'.json')),tasks=report?.tasks??native.plan;return {...p,native,report,progress:progress(tasks),source:report?'report':native.plan.length?'native':'none'};})};}
const server=http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
 const origin='http://'+host+':'+server.address().port;
 if(req.headers.host!==host+':'+server.address().port){res.writeHead(403);return res.end();}
 function json(code,v){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(v));}
 if(req.method==='GET'&&req.url==='/api/health')return json(200,{app:'furina-progress',version:'1.2.1'});
 if(req.method==='GET'&&req.url==='/api/quota')return json(200,evaluate(quotaMonitor.snap,settings(root)));
 if(req.url==='/mcp')return handleMcp(req,res,root,snapshot,origin);
 if(req.method==='GET'&&req.url==='/api/projects')return json(200,snapshot());
 if(req.method==='GET'&&publicFiles[req.url]){const [f,m]=publicFiles[req.url];res.writeHead(200,{'Content-Type':m});return res.end(fs.readFileSync(path.join(root,f)));}
 if(req.method==='POST'&&req.url==='/api/shutdown'&&req.headers.origin===origin&&req.headers['x-progress-action']==='shutdown'){json(200,{ok:true});clearInterval(timer);setTimeout(()=>server.close(()=>process.exit(0)),50);return;}
 json(404,{error:'not found'});
});server.listen(port,host,()=>console.log(JSON.stringify({app:'furina-progress',url:'http://'+host+':'+server.address().port})));server.on('error',e=>{console.error(e.code||e.message);process.exit(1)});