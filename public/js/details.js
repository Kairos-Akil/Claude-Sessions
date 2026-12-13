/* ---------- Details rail ---------- */
// Everything the rail shows is worked out from the transcript: files changed and read, commands, web, subagents,
// MCP tools, the latest task list, and how big Claude's context was after each reply.
const EDIT_TOOLS=new Set(['Edit','Write','MultiEdit','NotebookEdit']);
function analyze(lines){
  const A={changed:new Map(),read:new Map(),cmds:[],web:[],agents:[],mcp:new Map(),todos:null,ctx:[],out:0,replies:0,compact:0,images:[]},usage=new Map(),bad=new Set(),toolCap=new Map();
  for(const m of lines){
    const c=m.message?.content;
    if(m.type==='user'){if(m.isCompactSummary)A.compact++;
      if(Array.isArray(c))for(const b of c){
        if(b?.type==='tool_result'){if(b.is_error)bad.add(b.tool_use_id);
          if(Array.isArray(b.content))for(const x of b.content){const src=imgSrc(x);if(src)A.images.push({src,id:b.tool_use_id,cap:toolCap.get(b.tool_use_id)||'Image from a tool'})}}
        else{const src=imgSrc(b);if(src&&!m.isMeta)A.images.push({src,id:'',cap:'Image you sent'})}}
      continue}
    if(m.type!=='assistant')continue;
    // One reply can be stored as several lines sharing a message id and the same usage; count it once
    if(m.message?.usage&&m.message.id)usage.set(m.message.id,{u:m.message.usage,ts:Date.parse(m.timestamp)||0});
    if(!Array.isArray(c))continue;
    for(const b of c){
      if(b?.type!=='tool_use'||typeof b.name!=='string')continue;const i=b.input||{},id=b.id; // skip malformed entries
      toolCap.set(id,`${shortTool(b.name)} ${toolHint(i)}`.trim());
      const p=typeof(i.file_path||i.notebook_path)==='string'?i.file_path||i.notebook_path:'';
      if(EDIT_TOOLS.has(b.name)&&p){const e=A.changed.get(p)||{n:0,add:0,del:0,id,wrote:false};e.n++;
        if(b.name==='Write'){e.add+=String(i.content??'').split('\n').length;e.wrote=true}
        else for(const x of b.name==='MultiEdit'?(i.edits||[]):[i]){e.del+=x?.old_string?String(x.old_string).split('\n').length:0;e.add+=x?.new_string?String(x.new_string).split('\n').length:0}
        A.changed.set(p,e)}
      else if(b.name==='Read'&&p){const e=A.read.get(p)||{n:0,id};e.n++;A.read.set(p,e)}
      else if((b.name==='Grep'||b.name==='Glob')&&i.pattern){const k='search: '+i.pattern;const e=A.read.get(k)||{n:0,id,search:true,pattern:i.pattern,path:i.path};e.n++;A.read.set(k,e)}
      else if(b.name==='Bash')A.cmds.push({id,desc:i.description||'',cmd:String(i.command||'')});
      else if(b.name==='WebFetch')A.web.push({id,label:String(i.url||''),kind:'Opened'});
      else if(b.name==='WebSearch')A.web.push({id,label:String(i.query||''),kind:'Searched'});
      else if(b.name==='Agent'||b.name==='Task')A.agents.push({id,desc:i.description||'Subagent',type:i.subagent_type||'',agent:agentByTool.get(id)});
      else if(b.name==='TodoWrite'&&Array.isArray(i.todos))A.todos=i.todos;
      else if(b.name.startsWith('mcp__')){const [,server='?',tool='?']=b.name.split('__');const e=A.mcp.get(server)||new Map();e.set(tool,(e.get(tool)||0)+1);A.mcp.set(server,e)}
    }
  }
  for(const{u,ts}of usage.values()){A.ctx.push({ts,t:(u.input_tokens||0)+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0)});A.out+=u.output_tokens||0;A.replies++}
  for(const x of A.cmds)x.bad=bad.has(x.id);
  return A;
}
let RA=null; // the latest analysis, used by the file-changes dialog
const railOpen=store.get('railOpen')!=='0';
document.body.classList.toggle('rail-hidden',!railOpen);
// Progressive disclosure: the most useful cards start open, the rest show just their title and count until you open them,
// and long lists show their first few items with "Show all"
const openSecs=(()=>{try{return JSON.parse(store.get('railSecs2')||'null')}catch{return null}})()||{context:1,tasks:1,changed:1};
if(!('timeline' in openSecs))openSecs.timeline=1; // new card: starts open
const showAll=new Set(),FIRST=6;
function relPath(p){const c=session.cwd;return c&&under(p,c)?p.slice(c.length+1):tilde(p)}
function fileLabel(p){const r=relPath(p),i=Math.max(r.lastIndexOf('/'),r.lastIndexOf('\\'));return i<0?`${esc(r)}`:`${esc(r.slice(i+1))}<small>${esc(r.slice(0,i))}</small>`}
function sec(key,title,count,body){
  return `<details class="fold-card rsec" data-sec="${key}"${openSecs[key]?' open':''}><summary><span class="chev"></span>${title}${count!=null?`<span class="count">${count}</span>`:''}</summary><div class="rbody">${body}</div></details>`}
function spark(ctx){
  if(ctx.length<2)return '';
  const max=Math.max(...ctx.map(c=>c.t))||1,n=ctx.length-1;
  const pts=ctx.map((c,i)=>`${(i/n*100).toFixed(2)},${(38-c.t/max*36).toFixed(2)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,40 ${pts} 100,40"/><polyline points="${pts}"/></svg>`;
}
// Timeline: one block per exchange, its width = how long Claude worked on it. Breaks of 30+ minutes are squeezed into
// a small dotted gap (a broken time axis), otherwise days away would shrink every block to nothing. Click a block to jump.
const BREAK_MS=30*60e3;
function timelineHtml(turns){
  if(!turns.length)return '<p class="rempty">No messages yet.</p>';
  let html='',breaks=0,longest=0,worked=0;
  // Widths are strictly proportional to working time (no stretching to fill a row), spread over 1–3 rows
  const total=turns.reduce((a,t)=>a+Math.max(0,t.end-t.start),0)||1,rows=turns.length>40?3:turns.length>15?2:1;
  const avail=rows*100-turns.length*1.5; // % of a row left after the small gaps and minimum widths
  turns.forEach((t,i)=>{
    const prev=turns[i-1],gap=prev?t.start-prev.end:0;
    if(gap>=BREAK_MS){breaks++;html+=`<span class="tl-break" data-tip="Away for ${esc(dur(gap))}"></span>`}
    if(t.compacted)html+=`<span class="tl-compact" data-tip="Conversation compacted here"></span>`;
    const w=Math.max(0,t.end-t.start);worked+=w;longest=Math.max(longest,w);
    const text=mainR?.hist.prompts[i]?.text||'';
    html+=`<button class="tl-b${i===curTick?' on':''}" data-act="tl" data-i="${i}" style="flex-basis:${(w/total*avail).toFixed(2)}%" data-tip="${esc(`${i+1}. ${when(t.start)} · Claude worked ${dur(w)}${text?` · ${text.slice(0,80)}`:''}`)}" aria-label="Message ${i+1}, Claude worked ${esc(dur(w))}"></button>`;
  });
  const first=turns[0].start,last=turns.at(-1).end;
  return `<div class="tl" role="group" aria-label="Timeline of this session">${html}</div>
    <div class="tl-ends"><span>${esc(when(first))}</span><span>${esc(when(last))}</span></div>
    <p class="ctxnote">Claude worked <b>${dur(worked)}</b> over ${plural(turns.length,'exchange')}; the longest took ${dur(longest)}.${breaks?` ${plural(breaks,'break')} of 30+ minutes, shown as dotted gaps.`:''}</p>
    <p class="tl-key"><span><i class="k-b"></i>one exchange</span>${breaks?'<span><i class="k-br"></i>break</span>':''}${turns.some(t=>t.compacted)?'<span><i class="k-c"></i>compacted</span>':''}</p>`;
}
function renderRail(){
  const A=RA=analyze(lines),now=A.ctx.at(-1)?.t||0,peak=Math.max(0,...A.ctx.map(c=>c.t));
  const rows=(list,fn,key)=>{if(!list.length)return '';const cut=!showAll.has(key)&&list.length>FIRST+2;
    return `<ul class="rlist">${(cut?list.slice(0,FIRST):list).map(fn).join('')}</ul>${cut?`<button class="link showall" data-act="show-all" data-sec="${key}">Show all ${list.length}</button>`:''}`};
  const changed=[...A.changed].sort((a,b)=>a[0].localeCompare(b[0])),read=[...A.read];
  let html=`<div class="rail-head"><h2>Session details</h2><button class="iconbtn" data-act="rail" aria-label="Close details"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></div>`;
  html+=sec('timeline','Timeline',null,`<div class="ctxbox">${timelineHtml(mainR?.hist.turns||[])}</div>`);
  html+=sec('context','Context',null,`<div class="ctxbox"><div class="ctxbig">${tok(now)}<small>tokens right now</small></div>${spark(A.ctx)}
    <p class="ctxnote">How much text Claude is holding: your messages, its replies, every file it read. It grows each turn; compacting shrinks it.</p>
    <dl class="kv" style="padding:0;margin-top:.5rem"><dt>Peak</dt><dd>${tok(peak)} tokens</dd><dt>Claude wrote</dt><dd>${tok(A.out)} tokens in ${plural(A.replies,'reply')}</dd>${A.compact?`<dt>Compacted</dt><dd>${A.compact}×</dd>`:''}<dt>Model</dt><dd>${esc(modelName(session.model)||'unknown')}</dd></dl></div>`);
  if(A.images.length){const list=showAll.has('images')?A.images:A.images.slice(0,9);
    html+=sec('images','Images',A.images.length,`<div class="rshots">${list.map(x=>shotItems([x.src],x.cap,x.id)).join('')}</div>${list.length<A.images.length?`<button class="link showall" data-act="show-all" data-sec="images">Show all ${A.images.length}</button>`:''}`)}
  if(A.todos)html+=sec('tasks','Tasks',`${A.todos.filter(t=>t?.status==='completed').length}/${A.todos.length}`,`<div style="padding:0 .45rem">${todoHtml(A.todos)}</div>`);
  html+=sec('changed','Files changed',A.changed.size,rows(changed,([p,e])=>`<li><button class="rrow" data-act="changes" data-path="${esc(p)}" title="${esc(p)} · see every change"><span class="p">${fileLabel(p)}</span><span class="n">${e.wrote&&!e.del?'new · ':''}<span class="plus">+${e.add}</span> <span class="minus">−${e.del}</span></span></button></li>`,'changed')||'<p class="rempty">No files changed.</p>');
  html+=sec('read','Files read',A.read.size,rows(read,([p,e])=>`<li><button class="rrow" data-act="jump" data-id="${esc(e.id)}" title="${esc(e.search?`Searched for ${e.pattern}${e.path?' in '+e.path:''}`:p)} · jump to it"><span class="p">${e.search?`⌕ <code>${esc(e.pattern)}</code>`:fileLabel(p)}</span>${e.n>1?`<span class="n">×${e.n}</span>`:''}</button></li>`,'read')||'<p class="rempty">Nothing read.</p>');
  html+=sec('cmds','Commands run',A.cmds.length,rows(A.cmds,x=>`<li><button class="rrow${x.bad?' bad':''}" data-act="jump" data-id="${esc(x.id)}" title="${esc(x.cmd)}${x.bad?' · failed':''}"><span class="p">${x.desc?esc(x.desc):`<code>${esc(x.cmd.split('\n')[0])}</code>`}</span>${x.bad?'<span class="n">failed</span>':''}</button></li>`,'cmds')||'<p class="rempty">No commands.</p>');
  if(A.web.length)html+=sec('web','Web',A.web.length,rows(A.web,x=>`<li><button class="rrow" data-act="jump" data-id="${esc(x.id)}" title="${esc(x.label)}"><span class="p"><small style="margin:0 .3rem 0 0">${x.kind}</small>${esc(x.label)}</span></button></li>`,'web'));
  if(A.agents.length)html+=sec('agents','Subagents',A.agents.length,rows(A.agents,x=>`<li><button class="rrow" data-act="${x.agent?'subagent':'jump'}" data-agent="${esc(x.agent||'')}" data-id="${esc(x.id)}" title="${x.agent?'Open everything this subagent did':'Jump to it (no transcript saved)'}"><span class="p">${esc(x.desc)}${x.type?`<small>${esc(x.type)}</small>`:''}</span><span class="n">${x.agent?'open':''}</span></button></li>`,'agents'));
  if(A.mcp.size)html+=sec('mcp','MCP tools',[...A.mcp.values()].reduce((a,m)=>a+[...m.values()].reduce((x,y)=>x+y,0),0),`<dl class="kv">${[...A.mcp].map(([s,m])=>`<dt>${esc(s)}</dt><dd><span>${[...m].map(([t,n])=>`${esc(t)}${n>1?` ×${n}`:''}`).join(', ')}</span></dd>`).join('')}</dl>`);
  const s=session;
  html+=sec('where',"Where it's saved",null,`<dl class="kv"><dt>Folder</dt><dd><code>${esc(tilde(folderOf(s))||'unknown')}</code>${s.cwd?copyBtn(s.cwd):''}</dd>
    <dt>Transcript</dt><dd><code>${esc(tilde(s.file))}</code>${copyBtn(s.file||'')}</dd>
    <dt>Memory</dt><dd>${s.hasMemory?`<code>${esc(tilde(s.memory))}</code><button class="btn small" data-act="memory" data-path="${esc(s.memory)}">Open</button>`:'<span class="muted">None saved yet</span>'}</dd>
    <dt>Size</dt><dd>${kb(s.size||0)}</dd><dt>ID</dt><dd><code>${esc(s.id)}</code>${copyBtn(s.id||'')}</dd></dl>`);
  const scroll=$('rail').scrollTop;$('rail').innerHTML=html;$('rail').scrollTop=scroll;
}
$('rail').addEventListener('toggle',e=>{const k=e.target.dataset?.sec;if(k){openSecs[k]=e.target.open?1:0;store.set('railSecs2',JSON.stringify(openSecs))}},true);
function toggleRail(){
  if(wide()){const hidden=document.body.classList.toggle('rail-hidden');store.set('railOpen',hidden?'0':'1')}
  else{document.body.classList.remove('rail-hidden');document.body.classList.toggle('rail-open')}
}
// Jump from the rail to a tool call in the conversation: open its group and the call, scroll there, flash it
function jumpToStep(id){
  const hit=mainR?.hist.steps.get(id);if(!hit)return;
  if(document.body.classList.contains('mode-answers'))setMode('normal'); // tool calls are hidden there
  const target=hit.card||hit.agent||hit.s;if(hit.g)hit.g.open=true;if(hit.s)hit.s.open=true;if(hit.agent)hit.agent.open=true;
  target.scrollIntoView({block:'center',behavior:smooth()});target.classList.remove('flash');void target.offsetWidth;target.classList.add('flash');
  if(!wide())document.body.classList.remove('rail-open');
}

