/* ---------- Drawing a transcript ---------- */
// Text Claude Code injects into the user turn (not typed by you). Pasted text is yours, so it's not listed here.
const INJECTED=/^\s*(<(local-command-|command-(name|message|args)|system-reminder|task-notification|user-prompt-submit-hook)|\[Request interrupted)/;
const PASTE=/<pasted_content[^>]*>([\s\S]*?)<\/pasted_content[^>]*>/g;
const PASTE_HTML=/&lt;pasted_content(?:(?!&gt;)[^\n]){0,500}&gt;([\s\S]*?)&lt;\/pasted_content(?:(?!&gt;)[^\n]){0,500}&gt;/g; // bounded, so many unclosed tags can't make it slow
const preview=t=>String(t).replace(PASTE,' [pasted text] ').replace(/\s+/g,' ').trim().slice(0,140);
// The text of a prompt you typed, '' for anything else (tool results, injected text). Same rule as the server's promptText.
// Must match exactly what render() draws as one of your messages, so message N, tick N and timeline block N line up
function promptOf(m){
  if(m.type!=='user'||m.isMeta||m.isCompactSummary)return '';
  const c=m.message?.content,blocks=typeof c==='string'?[{type:'text',text:c}]:Array.isArray(c)?c.filter(Boolean):[];
  const t=blocks.filter(b=>b.type==='text').map(b=>String(b.text??'')).join('\n\n');
  if(INJECTED.test(t))return '';
  return t.trim()?t:blocks.some(b=>imgSrc(b))?'(image)':'';
}
// R is where drawing goes: the main conversation, or a subagent's transcript in a dialog.
// hist tracks what's drawn so live updates only add what's new: lines drawn, the running turn,
// the open tool group, tool calls by id (to attach results and to jump to them), and your prompts.
let R,mainR,agentByTool=new Map();
// turns: one entry per exchange for the timeline: when you sent it, when Claude's last reply came, compacted just before?
const newHist=()=>({n:0,turnStart:0,lastTs:0,group:null,steps:new Map(),prompts:[],turns:[],compacted:false});
const put=e=>{R.col.appendChild(e);return e};

// Images in a transcript are stored inline as base64. Only real image types are turned into pictures.
const imgSrc=b=>{const s=b?.source;return b?.type==='image'&&s?.type==='base64'&&/^image\/(png|jpeg|gif|webp)$/.test(s.media_type)&&typeof s.data==='string'&&/^[A-Za-z0-9+/=\s]+$/.test(s.data)?`data:${s.media_type};base64,${s.data}`:''}; // base64 only: the data ends up in an HTML attribute
const shotItems=(srcs,cap,id='')=>srcs.map(src=>`<button class="shot" data-act="image" data-cap="${esc(cap)}" data-id="${esc(id)}" title="${esc(cap)} · click to enlarge"><img src="${esc(src)}" alt="${esc(cap)}" loading="lazy"></button>`).join('');
const shotsHtml=(srcs,cap)=>`<div class="shots">${shotItems(srcs,cap)}</div>`;
function addPrompt(t,ts,imgs){
  R.hist.group=null;
  const i=R.hist.prompts.length,d=el('section','you');
  // In a subagent's transcript the "user" is the main Claude handing it a task, not you
  d.innerHTML=`<time${ts?` datetime="${new Date(ts).toISOString()}" title="${esc(new Date(ts).toLocaleString())}"`:''}>${R.main?'':'Task from Claude · '}${ts?esc(when(ts)):''}</time>`
    +`<div class="you-b">${esc(t).replace(PASTE_HTML,(_,b)=>`<pre class="paste">${b.trim()}</pre>`).trim()}${imgs.length?shotsHtml(imgs,R.main?'Image you sent':'Image in the task'):''}</div>`;
  put(d);R.hist.prompts.push({el:d,text:preview(t)||'(image)'});
  if(R.main){const b=el('button','tick');b.type='button';b.dataset.i=i;b.tabIndex=-1;b.setAttribute('aria-label',`Message ${i+1}: ${R.hist.prompts[i].text}`);$('strip').appendChild(b)}
}
// The newest reply is marked "latest"; when the exchange ends, its last reply is marked "final" (that's what Answers only shows)
function addReply(t){const h=R.hist;h.group=null;const d=put(el('div','reply md latest',md(t)));h.lastReply?.classList.remove('latest');h.lastReply=d}
function addThinking(t){const d=el('div','think md','<span class="label">Thinking</span>'+md(t));(R.hist.group?.querySelector('.steps')||R.col).appendChild(d)}
// Slash commands you ran show as a short line; their output and other injected text is hidden context
function addInjected(t,compact){
  if(compact){put(el('div','turn','Conversation compacted here'));put(el('div','sysmsg','<span class="label">Summary Claude got instead of the earlier messages</span>'+esc(t)));return}
  const cmd=/<command-name>\s*([^<]*?)\s*<\/command-name>/.exec(t),args=/<command-args>([^<]*)<\/command-args>/.exec(t);
  if(cmd&&cmd[1]){R.hist.group=null;put(el('div','cmd',`You ran <code>${esc(cmd[1])}</code>${args&&args[1].trim()?' '+esc(args[1].trim()):''}`));return}
  put(el('div','sysmsg','<span class="label">Added by Claude Code</span>'+esc(t)));
}

// A run of tool calls folds into one "Used N tools" line; each result is attached to the call it answers
function group(){
  if(R.hist.group)return R.hist.group;
  const g=el('details','work','<summary><span class="chev"></span><span class="w-main"></span><span class="w-names"></span></summary><div class="steps"></div>');
  g.counts={};g.n=0;g.err=0;put(g);return R.hist.group=g;
}
function updGroup(g){
  g.querySelector('.w-main').innerHTML=`Used ${plural(g.n,'tool')}${g.err?` <span class="w-err">· ${g.err} failed</span>`:''}`;
  g.querySelector('.w-names').textContent=Object.entries(g.counts).map(([k,v])=>v>1?`${k} ×${v}`:k).join(' · ');
}
const toolHint=(i={})=>String(i.description||i.command||i.file_path||i.notebook_path||i.pattern||i.url||i.query||i.skill||i.prompt||'').split('\n')[0].slice(0,120);
const shortTool=n=>n.startsWith('mcp__')?n.split('__').slice(1).join(' › '):n;
// Edits as a diff (− removed, + added), Bash as the command, TodoWrite as a checklist, everything else as JSON
const diff=(a,b)=>[...(a?String(a).split('\n').map(l=>`<span class="del">${esc(l)}</span>`):[]),...String(b??'').split('\n').map(l=>`<span class="add">${esc(l)}</span>`)].join('');
const TODO_ICON={completed:'✓',in_progress:'▸',pending:'○'};
const todoHtml=todos=>todos.map(t=>`<span class="todo ${esc(t?.status)}">${TODO_ICON[t?.status]||'○'} ${esc(t?.content)}</span>`).join('');
function toolInput(b){const i=b.input||{};
  if(b.name==='Edit'&&typeof i.old_string==='string')return diff(i.old_string,i.new_string);
  if(b.name==='MultiEdit'&&Array.isArray(i.edits))return i.edits.map(e=>diff(e?.old_string,e?.new_string)).join('<hr>');
  if(b.name==='Write'&&typeof i.content==='string')return diff('',i.content);
  if(b.name==='Bash'&&typeof i.command==='string')return esc('$ '+i.command);
  if(b.name==='TodoWrite'&&Array.isArray(i.todos))return todoHtml(i.todos);
  return esc(JSON.stringify(i,null,2));
}
function addTool(b){
  const i=b.input||{};
  // Questions Claude asked you and plans it proposed are decisions, so they stay visible as cards
  if(b.name==='AskUserQuestion'&&Array.isArray(i.questions)){
    R.hist.group=null;
    const d=put(el('div','card',`<div class="card-h">Claude asked you</div>${i.questions.map(q=>`<div><b>${esc(q?.question)}</b><ul>${(q?.options||[]).map(o=>`<li>${esc(o?.label)}${o?.description?` <span>— ${esc(o.description)}</span>`:''}</li>`).join('')}</ul></div>`).join('')}<div class="ans"></div>`));
    if(b.id)R.hist.steps.set(b.id,{card:d});return;
  }
  if(b.name==='ExitPlanMode'&&typeof i.plan==='string'){
    R.hist.group=null;
    const d=put(el('div','card',`<div class="card-h">Claude's plan</div><div class="md">${md(i.plan)}</div><div class="ans"></div>`));
    if(b.id)R.hist.steps.set(b.id,{card:d});return;
  }
  const g=group(),s=el('details','step');
  const agent=R.main&&b.id&&agentByTool.get(b.id);
  s.innerHTML=`<summary><span class="mark wait" title="No result yet" aria-hidden="true">·</span><b>${esc(shortTool(b.name))}</b><span class="hint">${esc(toolHint(i))}</span></summary>`
    +`<div class="sbody"><pre>${toolInput(b)}</pre>${agent?`<button class="btn small" data-act="subagent" data-agent="${esc(agent)}">Open everything this subagent did</button>`:''}</div>`;
  g.querySelector('.steps').appendChild(s);g.n++;const short=shortTool(b.name).split(' › ')[0];g.counts[short]=(g.counts[short]||0)+1;updGroup(g);
  if(b.id)R.hist.steps.set(b.id,{s,g});
}
function resultText(c){return c==null?'':typeof c==='string'?c:Array.isArray(c)?c.map(x=>x?.type==='image'?'[image]':x?.text??JSON.stringify(x)).join('\n'):JSON.stringify(c)}
function addResult(b){
  let hit=R.hist.steps.get(b.tool_use_id);const t=resultText(b.content);
  // Answers come back as "question"="answer" pairs; show them as a readable list
  if(hit?.card){const pairs=[...t.matchAll(/"([^"]+)"="([^"]*)"/g)],a=hit.card.querySelector('.ans');
    if(pairs.length)a.innerHTML='<b>Your answer</b>'+pairs.map(([,q,v])=>`<div><span class="muted">${esc(q)}</span> → ${esc(v)}</div>`).join('');
    else a.textContent=t;return}
  if(!hit){addTool({name:'Result',input:{}});hit={s:R.hist.group.querySelector('.steps').lastElementChild,g:R.hist.group}}
  const{s,g}=hit,n=t?t.split('\n').length:0,mk=s.querySelector('.mark');
  mk.className='mark '+(b.is_error?'bad':'ok');mk.textContent=b.is_error?'✕':'✓';mk.title=b.is_error?'Failed':'Done';
  s.querySelector('.sbody').insertAdjacentHTML('beforeend',`<div class="out${b.is_error?' bad':''}"><div class="olab">${b.is_error?'Error':'Output'} · ${plural(n,'line')}</div>${t?`<pre>${esc(t)}</pre>`:''}</div>`);
  if(b.is_error){g.err++;updGroup(g);s.querySelector('summary').insertAdjacentHTML('beforeend','<span class="sr">failed</span>')}
  // Screenshots and other images a tool returned: inside the tool call, and also visible right under the folded group
  const srcs=Array.isArray(b.content)?b.content.map(imgSrc).filter(Boolean):[];
  if(srcs.length){const cap=`${s.querySelector('summary b').textContent} ${s.querySelector('.hint').textContent}`.trim();
    s.querySelector('.sbody').insertAdjacentHTML('beforeend',shotsHtml(srcs,cap));
    if(!g.gallery){g.gallery=el('div','shots work-shots');g.after(g.gallery)}
    g.gallery.insertAdjacentHTML('beforeend',shotItems(srcs,cap,b.tool_use_id))}
}

// Context Claude receives that isn't a message: system prompt, CLAUDE.md, skills, hooks…
const CTX_LABEL={prompt_snapshot:'System prompt',instructions:'CLAUDE.md files',skill_listing:'Skills list',hook_additional_context:'Context added by a hook',
  environment:'Environment',date:'Date',session_context:'Account info',mcp_instructions_delta:'MCP server instructions',deferred_tools_delta:'Tools list',
  agent_listing_delta:'Agent list',model:'Model identity',silent_turn_reminder:'Reminder',total_tokens_reminder:'Token budget',auto_mode:'Auto mode',
  command_permissions:'Allowed tools',remote_session_change:'Commit/PR attribution'};
const CTX_SKIP=new Set(['deferred_tools_record','credential_org']);
function ctxBody(a){
  if(a.systemPrompt)return [].concat(a.systemPrompt).join('\n');
  if(Array.isArray(a.files))return a.files.map(f=>`── ${f?.path}\n${f?.content??''}`).join('\n\n');
  const c=a.content??a.text??a.addedBlocks??a.addedLines;
  if(c)return Array.isArray(c)?c.map(x=>typeof x==='string'?x:JSON.stringify(x)).join('\n'):typeof c==='string'?c:JSON.stringify(c,null,2);
  const {type,...rest}=a;return JSON.stringify(rest,null,2);
}
function addAttachment(a){
  if(!a||typeof a!=='object'||CTX_SKIP.has(a.type))return;
  const type=String(a.type||'unknown');
  let label=CTX_LABEL[type]||type.replace(/_/g,' ');
  if(type==='hook_success')label=`Hook ran: ${a.hookName}`;
  if(type==='edited_text_file')label=`File changed on disk: ${tilde(a.filename)}`;
  put(el('details','ctxi',`<summary><span class="chev"></span><b>Context</b><span class="hint">${esc(label)}</span></summary><pre>${esc(ctxBody(a))}</pre>`));
}

function render(m,ts){
  if(m.type==='attachment')return addAttachment(m.attachment);
  const c=m.message?.content;if(c==null)return;
  const blocks=typeof c==='string'?[{type:'text',text:c}]:Array.isArray(c)?c.filter(Boolean):[];
  if(m.type==='user'){
    for(const b of blocks)if(b.type==='tool_result')addResult(b);
    const t=blocks.filter(b=>b.type==='text').map(b=>String(b.text??'')).join('\n\n'),imgs=blocks.map(imgSrc).filter(Boolean);
    if(!t.trim()&&!imgs.length)return;
    if(!m.isMeta&&!m.isCompactSummary&&!INJECTED.test(t))addPrompt(t,ts,imgs);
    else if(t.trim())addInjected(t,m.isCompactSummary);
    return;
  }
  if(m.type!=='assistant')return;
  for(const b of blocks){
    if(b.type==='text'&&String(b.text??'').trim())addReply(b.text);
    else if(b.type==='thinking'&&b.thinking)addThinking(b.thinking);
    else if(b.type==='tool_use')addTool(b);
  }
}
function endTurn(){const h=R.hist;if(h.lastReply){h.lastReply.classList.add('final');h.lastReply=null}if(h.turnStart&&h.lastTs>h.turnStart){h.group=null;put(el('div','turn',`Worked for <b>${dur(h.lastTs-h.turnStart)}</b>`))}h.turnStart=0}
function drawLines(lines){
  const h=R.hist;
  for(let i=h.n;i<lines.length;i++){
    const m=lines[i],ts=Date.parse(m.timestamp)||0;
    if(m.isCompactSummary)h.compacted=true;
    if(promptOf(m)){endTurn();h.turnStart=ts;h.turns.push({start:ts,end:ts,compacted:h.compacted});h.compacted=false}
    if(ts&&m.type==='assistant'){h.lastTs=ts;const t=h.turns.at(-1);if(t)t.end=ts} // a turn ends with Claude's last message, not with the next prompt's context
    try{render(m,ts)}catch(err){put(el('div','note err',`Couldn't show entry ${i+1}: ${esc(err.message)}`))}
  }
  h.n=lines.length;
}
// Draw into another container (a dialog) without touching the main conversation
function drawInto(col,lines){const keep=R;R={col,hist:newHist(),main:false};drawLines(lines);endTurn();R=keep}

