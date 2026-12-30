import test from 'node:test';import {spawnSync,spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';import {once} from 'node:events';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {validateReport,writeReport,readReport,progress} from './model.mjs';import {SessionState,discover} from './sessions.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const rec=(type,payload)=>JSON.stringify({timestamp:new Date().toISOString(),type,payload})+'\n';
const result={milestone:'test',tasks:[{id:'a',title:'A',status:'done',evidence:'tests 3/3'},{id:'b',title:'B',status:'running'}],tests:[{name:'regression',status:'pass',evidence:'3/3'}],blockers:[]};
test('empty plans not fabricated',()=>assert.equal(progress([]).percent,null));
test('task count is exact',()=>assert.deepEqual(progress(result.tasks),{total:2,done:1,percent:50,running:1,blocked:0}));
test('done requires evidence',()=>assert.throws(()=>validateReport({tasks:[{id:'a',title:'A',status:'done'}]})));
test('duplicate task IDs rejected',()=>assert.throws(()=>validateReport({tasks:[result.tasks[0],result.tasks[0]]})));
test('report revision and persistence',t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'furina-progress-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));assert.equal(writeReport(d,'example',result,0).revision,1);assert.throws(()=>writeReport(d,'example',result,0));assert.equal(readReport(path.join(d,'example.json')).tasks.length,2);});
test('continued file uses meta thread and plan status',t=>{const h=fs.mkdtempSync(path.join(os.tmpdir(),'furina-session-'));t.after(()=>fs.rmSync(h,{recursive:true,force:true}));const d=path.join(h,'sessions');fs.mkdirSync(d);const f=path.join(d,'rollout-'+a+'_'+b+'.jsonl');fs.writeFileSync(f,rec('session_meta',{id:a})+rec('event_msg',{type:'task_started',turn_id:'active'})+rec('event_msg',{type:'plan_update',turn_id:'active',plan:[{step:'native',status:'in_progress'}]}));assert.equal(discover(h,[{id:'example',thread:a}]).get('example').file,f);const s=new SessionState();s.poll(f);assert.equal(s.status,'running');assert.equal(s.plan.length,1);fs.appendFileSync(f,rec('event_msg',{type:'task_complete',turn_id:'old'}));s.poll(f);assert.equal(s.status,'running');fs.appendFileSync(f,rec('event_msg',{type:'task_complete',turn_id:'active'}));s.poll(f);assert.equal(s.status,'completed');});
test('partial lines are buffered',t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'furina-partial-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));const f=path.join(d,'x.jsonl');const l=rec('event_msg',{type:'task_started',turn_id:'a'});fs.writeFileSync(f,l.slice(0,10));const s=new SessionState();s.poll(f);assert.equal(s.status,'unknown');fs.appendFileSync(f,l.slice(10));s.poll(f);assert.equal(s.status,'running');});
test('giant tool data ignored',t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'furina-large-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));const f=path.join(d,'x.jsonl');fs.writeFileSync(f,rec('event_msg',{type:'task_started',turn_id:'a'})+rec('response_item',{type:'function_call_output',output:'x'.repeat(3*1024*1024)})+rec('event_msg',{type:'plan_update',plan:[{step:'a',status:'completed'}]}));const s=new SessionState();s.poll(f);assert.equal(s.plan[0].status,'done');});
test('UTF-8 BOM configuration works for CLI and HTTP server',async t=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'furina-bom-'));
 const root=path.dirname(fileURLToPath(import.meta.url));
 for(const f of ['server.mjs','report.mjs','model.mjs','sessions.mjs','observer.mjs','quota.mjs','control.mjs','resume.mjs','view-state.mjs','mcp-panel.mjs','panel-bridge.js','index.html','app.js','style.css'])fs.copyFileSync(path.join(root,f),path.join(d,f));
 fs.writeFileSync(path.join(d,'projects.json'),'\uFEFF'+JSON.stringify([{id:'example',name:'测试项目',thread:''}]),'utf8');
 const env={...process.env,CODEX_HOME:d,FURINA_PROGRESS_PORT:'0'};
 const cli=spawnSync(process.execPath,[path.join(d,'report.mjs'),'--project','example','--read'],{encoding:'utf8',env});
 assert.equal(cli.status,0,cli.stderr);assert.equal(JSON.parse(cli.stdout).revision,0);
 const child=spawn(process.execPath,[path.join(d,'server.mjs')],{env,stdio:['ignore','pipe','pipe']});
 const exited=once(child,'exit');
 try{
   const [chunk]=await Promise.race([once(child.stdout,'data'),exited.then(([code])=>{throw Error('server exited: '+code)}),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('server startup timed out')),5000);timer.unref()})]);
   const {url}=JSON.parse(chunk.toString());
   const response=await fetch(url+'/api/projects');assert.equal(response.status,200);
   const body=await response.json();assert.equal(body.projects[0].name,'测试项目');assert.equal(body.projects[0].progress.percent,null);
 }finally{child.kill();await exited;fs.rmSync(d,{recursive:true,force:true});}
});
