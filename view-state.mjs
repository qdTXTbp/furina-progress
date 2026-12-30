// Display evidence separately from the last persisted plan. Never rewrite report history.
export function viewState(native={},report,progress={},control={},now=Date.now()){
 const tasks=report?.tasks??native.plan??[],count={done:0,running:0,resume:0,pending:0,blocked:0};
 const started=Date.parse(native.startedAt),reported=Date.parse(report?.updatedAt??native.planAt);
 const current=native.status==='running'&&Number.isFinite(started)&&Number.isFinite(reported)&&reported>=started;
 const rows=tasks.map(t=>{const status=t.status==='running'&&!current?'resume':t.status;count[status]=(count[status]||0)+1;return {id:t.id,status};});
 const unfinished=tasks.length-count.done;
 let status=native.status||'unknown';
 if(['completed','terminated'].includes(status)&&unfinished>0)status='stopped';
 if(control.mode==='pause'&&control.ackAt&&native.status!=='running'&&native.status!=='indexing'&&(!native.startedAt||Date.parse(control.ackAt)>=Date.parse(native.startedAt)))status='paused';
 let label=({running:'会话执行中',stopped:'已停止 · 待续',paused:'已确认暂停',completed:'本轮结束',terminated:'已中断',indexing:'读取日志中',unknown:'状态未确认'})[status]||'状态未确认';
 const observedAt=Date.parse(native.activity?.lastAt);if(status==='unknown'&&Number.isFinite(observedAt)&&now>=observedAt&&now-observedAt<120000)label='近期活动 · 状态待确认';return {status,label,count,rows,unfinished,current,endedAt:native.endedAt??null};
}
