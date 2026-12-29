import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';
import {transaction,projectControl} from './control.mjs';
const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))}catch{return d}};
export function canResume(root,p,q,live=false){
 if(q?.gate!=='continue')return '额度不足或快照未知';
 if(live)return '已有看板启动的任务，禁止重复启动';
 const previous=p.control?.launch;if(['starting','started'].includes(previous?.status)&&(!p.native?.startedAt||Date.parse(p.native.startedAt)<Date.parse(previous.at)||!['completed','terminated'].includes(p.native?.status)))return '曾请求续跑，尚无结束证据；请在原会话核实';
 if(!['completed','terminated'].includes(p.native?.status)||p.native?.error)return '原会话尚未确认空闲';
 if(!(p.progress?.total>p.progress?.done))return '没有可确认的未完成任务';
 const cfg=read(path.join(root,'runtime-settings.json'),{}),cwd=cfg.workspaces?.[p.id],exe=cfg.codexExecutable;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.thread||''))return '会话 ID 无效';
 if(typeof exe!=='string'||!path.isAbsolute(exe)||!fs.existsSync(exe)||typeof cwd!=='string'||!path.isAbsolute(cwd)||!fs.existsSync(cwd))return '未配置可信 Codex CLI 与项目工作目录';
 if(p.native?.lastLogAt&&Date.now()-Date.parse(p.native.lastLogAt)<8000)return '原会话日志刚有变化，请稍后再试';
 return null;
}
export class ResumeRunner{
 constructor(root,launch=spawn){this.root=root;this.launch=launch;this.active=new Map();}
 reason(p,q){return canResume(this.root,p,q,this.active.has(p.id))}
 start(p,q){
  const why=this.reason(p,q);if(why)throw Error(why);
  const cfg=read(path.join(this.root,'runtime-settings.json'),{}),id=p.id;
  const prompt='从当前原会话的最近安全检查点继续未完成任务。先读取最新版 Furina Progress Skill，并运行其 control.mjs --project '+id+' --check，依用户设定优先级安排下一项，尊重依赖、已有改动及安全额度。若要求暂停，先保存报告并结束本轮。不要重复已完成工作，不修改其他会话。';
  const child=this.launch(cfg.codexExecutable,['exec','--sandbox','workspace-write','--cd',cfg.workspaces[id],'resume','--skip-git-repo-check',p.thread,prompt],{cwd:cfg.workspaces[id],shell:false,windowsHide:true,stdio:['ignore','ignore','ignore']});
  this.active.set(id,child);
  const note=(status,code)=>{try{transaction(this.root,s=>{const c=projectControl(s,id);s.projects[id]={...c,launch:{status,at:new Date().toISOString(),code:code??null}}})}catch{}};
  note('starting');
  child.once('spawn',()=>note('started'));
  child.once('error',()=>{this.active.delete(id);note('failed')});
  child.once('exit',(code)=>{this.active.delete(id);note(code===0?'finished':'failed',code)});
  return '已请求 Codex CLI 从原会话继续；等待实际日志确认，不保证任务已开始';
 }
}