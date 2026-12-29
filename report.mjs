import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {readReport,writeReport,progress} from './model.mjs';import {loadControl,projectControl} from './control.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),projects=JSON.parse(fs.readFileSync(path.join(root,'projects.json'),'utf8').replace(/^\uFEFF/,'')),args=process.argv.slice(2);
const val=k=>args.includes(k)?args[args.indexOf(k)+1]:undefined;
try{const id=val('--project');if(!projects.some(x=>x.id===id))throw Error('使用 --project fufumidi|paperwave|pdf-translation|crystal');
const dir=path.join(root,'reports'),file=path.join(dir,id+'.json');
if(args.includes('--read'))console.log(JSON.stringify({...((readReport(file)??{revision:0,tasks:[]})),control:projectControl(loadControl(root),id)},null,2));
else{const name=val('--file');const raw=name?fs.readFileSync(name,'utf8'):fs.readFileSync(0,'utf8');if(Buffer.byteLength(raw)>256*1024)throw Error('报告过大');
const input=JSON.parse(raw.replace(/^\uFEFF/,''));const result=writeReport(dir,id,input,val('--revision'));console.log(JSON.stringify({ok:true,project:id,revision:result.revision,...progress(result.tasks),control:projectControl(loadControl(root),id)}));}
}catch(e){console.error(e.message);process.exitCode=1;}