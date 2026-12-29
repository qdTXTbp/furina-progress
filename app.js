const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
const labels={running:'执行中',completed:'本轮结束',terminated:'已中断',indexing:'读取中',unknown:'日志状态未知'};
const taskLabel={pending:'待开始',running:'进行中',done:'已完成',blocked:'阻塞'};
const readSnapshot=async()=>{const r=await fetch('/api/projects',{cache:'no-store'});if(!r.ok)throw Error();return r.json();};
let selected=null,latest=[],stamp='',drawing=false,filter='all';
const fmt=t=>{if(!t)return '—';const d=new Date(t);return isNaN(+d)?'—':d.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});};
const timeLeft=s=>s===null||s===undefined?'未提供':s<=0?'等待新记录':(Math.floor(s/86400)?Math.floor(s/86400)+'天 ':'')+Math.floor(s%86400/3600)+'小时 '+Math.floor(s%3600/60)+'分';
const source=p=>p.source==='report'?'主动上报':p.source==='native'?'原生计划':'未上报';
const items=p=>p.report?.tasks??p.native?.plan??[];
function current(p){const r=p.report;return r?.milestone|| (p.source==='native'?'本轮原生计划':'等待会话上报');}
function status(p){return labels[p.native?.status]||labels.unknown;}
function pct(p){return Number.isFinite(p.progress?.percent)?p.progress.percent:null;}
function makeBar(value){const bar=el('progress','meter');bar.max=100;bar.value=value??0;bar.setAttribute('aria-label',value===null?'无有效计划':value+'% 完成');return bar;}
function badge(p){return el('span','badge '+(p.native?.status||'unknown'),status(p));}
function applyColor(n,p){const c=String(p.color||'');n.style.setProperty('--pc',/^#[0-9a-f]{6}$/i.test(c)?c:'#18768a');}
function counts(p){const a=items(p);return {done:a.filter(t=>t.status==='done').length,running:a.filter(t=>t.status==='running').length,pending:a.filter(t=>t.status==='pending').length,blocked:a.filter(t=>t.status==='blocked').length};}
function tile(p){
 const button=el('button','project-tile'+(selected===p.id?' selected':''));button.type='button';button.setAttribute('aria-expanded',String(selected===p.id));button.dataset.project=p.id;applyColor(button,p);
 const top=el('div','tile-head');top.append(el('strong','project-name',p.name),badge(p));button.append(top);
 const metric=el('div','tile-metric'),value=pct(p);metric.append(el('strong','tile-percent',value===null?'—':value+'%'),el('span','tile-count',p.progress?.total?p.progress.done+' / '+p.progress.total+' 项':'无任务清单'));button.append(metric,makeBar(value));
 const phase=el('div','tile-phase',current(p));phase.title=current(p);button.append(phase);
 const a=counts(p),chips=el('div','chips');for(const [n,t,k]of [[a.running,'进行中','running'],[a.pending,'待开始','pending'],[a.blocked,'阻塞','blocked']]){if(n)chips.append(el('span','chip '+k,n+' '+t));}if(!chips.children.length)chips.append(el('span','chip',p.progress?.total?'暂无未完成状态':'等待真实清单'));button.append(chips);
 const foot=el('div','tile-foot');foot.append(el('span','',source(p)+' · '+fmt(p.report?.updatedAt||p.native?.planAt)),el('span','tile-arrow',selected===p.id?'收起 ↑':'详情 →'));button.append(foot);
 button.onclick=()=>{selected=selected===p.id?null:p.id;renderProjects(true);if(selected&&innerWidth<600)$('detail').scrollIntoView({block:'nearest',behavior:'smooth'});};return button;
}
function section(name){const n=el('section','detail-section');n.append(el('h4','',name));return n;}
function details(p){
 const panel=el('article','detail-card');applyColor(panel,p);
 const top=el('div','detail-head'),label=el('div');label.append(el('h3','',p.name+' · 进度详情'),el('div','muted',current(p)));const close=el('button','quiet','收起');close.type='button';close.onclick=()=>{selected=null;renderProjects(true);};top.append(label,close);panel.append(top);
 const r=p.report;const info=el('div','detail-info');info.append(el('span','',source(p)+' · '+fmt(r?.updatedAt||p.native?.planAt)),el('span','', '最近日志 '+fmt(p.native?.lastLogAt)),badge(p));panel.append(info);
 if(r?.summary||p.native?.error)panel.append(el('p','detail-summary',r?.summary||p.native.error));
 const cols=el('div','details-columns'),tasks=section('任务清单'),filters=el('div','task-filters');
 const all=items(p),a=counts(p);for(const [id,label,n] of [['all','全部',all.length],['running','进行中',a.running],['pending','待开始',a.pending],['blocked','阻塞',a.blocked],['done','已完成',a.done]]){let b=el('button','filter-btn'+(filter===id?' current':''),label+' '+n);b.type='button';b.setAttribute('aria-pressed',String(filter===id));b.onclick=()=>{filter=id;renderDetails();};filters.append(b);}tasks.append(filters);
 const list=el('div','task-list');for(const t of all.filter(t=>filter==='all'||t.status===filter)){const row=el('div','task '+t.status),body=el('div');body.append(el('div','',t.title));if(t.evidence)body.append(el('small','task-evidence',t.evidence));row.append(el('span','ico',({done:'✓',running:'◉',blocked:'!',pending:'○'})[t.status]||'○'),body,el('span','label',taskLabel[t.status]||t.status));list.append(row);}if(!list.children.length)list.append(el('p','muted','没有匹配的任务。'));tasks.append(list);cols.append(tasks);
 const verify=section('测试与阻塞'),ul=el('ul','test-list');for(const t of r?.tests||[])ul.append(el('li',t.status==='fail'||t.status==='blocked'?'warning':'',({pass:'通过',fail:'失败',pending:'待测',blocked:'受阻'})[t.status]+' · '+t.name+(t.evidence?' · '+t.evidence:'')));for(const b of r?.blockers||[])ul.append(el('li','warning','阻塞 · '+b));if(!ul.children.length)verify.append(el('p','muted','暂无上报的测试或阻塞。'));else verify.append(ul);cols.append(verify);panel.append(cols);
 const actions=el('div','cardactions');
 const copy=el('button','quiet','复制上报指令');copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText('请使用新版 $furina-progress，在项目 '+p.id+' 的阶段边界如实上报任务、测试和证据，并检查共享额度；达到配置阈值后保存进度，结束本轮。');copy.textContent='已复制';setTimeout(()=>copy.textContent='复制上报指令',1500)}catch{copy.textContent='复制失败'}};actions.append(copy);
 if(p.thread){const open=el('a','quiet','打开会话');open.href='codex://threads/'+p.thread+'?hostId=local';actions.append(open);}
 panel.append(actions);return panel;
}
function renderDetails(){
 const box=$('detail'),p=latest.find(x=>x.id===selected),scroll=box.querySelector('.task-list')?.scrollTop||0;
 if(!p){box.hidden=true;box.replaceChildren();return;}
 box.hidden=false;box.replaceChildren(details(p));const list=box.querySelector('.task-list');if(list)list.scrollTop=scroll;
}
function renderProjects(force=false){
 const g=$('grid');if(selected&&!latest.some(x=>x.id===selected))selected=null;
 const focus=document.activeElement?.dataset?.project;
 g.replaceChildren(...latest.map(tile));if(!latest.length)g.append(el('p','muted','尚未配置项目。'));
 if(focus){const b=Array.from(g.querySelectorAll('button')).find(x=>x.dataset.project===focus);b?.focus({preventScroll:true});}
 const s=$('summary');s.replaceChildren();for(const [n,l]of [[latest.length,'项目'],[latest.filter(x=>x.native?.status==='running').length,'执行中'],[latest.filter(x=>x.progress?.total).length,'有计划'],[latest.reduce((n,x)=>n+counts(x).blocked,0),'阻塞']]){const t=el('span','summary-item');t.append(el('b','',String(n)),el('span','',l));s.append(t);}renderDetails();
}
function quota(q){
 const wrap=$('quota');wrap.replaceChildren();const rows=el('div','quota-rows');
 const title=el('div','quota-title');title.append(el('strong','','共享额度'),el('span','badge '+(q.gate==='pause'?'terminated':q.status==='fresh'?'running':''),q.gate==='pause'?'安全停工':q.status==='fresh'?'有效快照':q.status==='stale'?'历史快照':'未知'));rows.append(title);
 for(const w of q.windows||[]){const line=el('div','quota-line');line.append(el('span','quota-kind',w.windowMinutes===10080?'周额度':w.windowMinutes===300?'5 小时':w.windowMinutes+' 分钟'),el('strong','quota-percent',Number.isFinite(w.remainingPercent)?w.remainingPercent+'%':'—'),makeBar(w.remainingPercent),el('span','quota-time',(w.status&&w.status!=='fresh'?'快照已过期 · ':'')+'重置 '+timeLeft(w.resetInSeconds)));rows.append(line);}
 if(!q.windows?.length)rows.append(el('span','muted','尚无可核实的额度快照'));
 wrap.append(rows);
 const note=el('div','quota-note'+(q.gate==='pause'?' warning':''));note.textContent='阈值 '+q.stopPercent+'% · 记录 '+fmt(q.observedAt)+(q.gate==='pause'?' · 请在阶段边界保存并结束本轮':q.status==='stale'?' · 记录陈旧，不能判断是否重置':' · 日志快照，非实时账户 API');wrap.append(note);
}
async function draw(){if(drawing||document.hidden)return;drawing=true;try{const v=await readSnapshot();document.querySelector('.live').classList.add('ok');$('connection').textContent='本地实时';$('checked').textContent='刷新 '+fmt(v.checkedAt);$('quota').classList.remove('disconnected');quota(v.quota||{gate:'unknown',status:'unknown',windows:[],stopPercent:2});const fp=JSON.stringify(v.projects);if(fp!==stamp){stamp=fp;latest=v.projects||[];renderProjects();}}catch{document.querySelector('.live').classList.remove('ok');$('connection').textContent='连接中断';$('quota').classList.add('disconnected');}finally{drawing=false;}}
$('refresh').onclick=()=>{stamp='';draw()};draw();setInterval(draw,typeof fpRead==='function'?5000:1800);document.addEventListener('visibilitychange',()=>{if(!document.hidden)draw()});
