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
// agents: subagent cards by subagent id, so a report that arrives later finds its card; pending: reports that came first
const newHist=()=>({n:0,ts:0,turnStart:0,lastTs:0,group:null,steps:new Map(),prompts:[],turns:[],compacted:false,agents:new Map(),pending:new Map()});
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
function addThinking(t){ // shown in Normal and Full context
  const d=el('div','think md','<span class="label">Thinking</span>'+md(t));(R.hist.group?.querySelector('.steps')||R.col).appendChild(d)}
// Claude Code's own notes to Claude (you didn't type them): one grey line each with a readable label; open it for the
// full text. Slash commands you ran and "[Request interrupted by user]" are things you did, so they look different.
const firstLine=t=>String(t).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,160);
const sysLine=(label,text)=>el('details','sysline',`<summary><span class="chev"></span><b>Claude Code → Claude</b><span class="hint">${esc(label)}</span></summary><pre>${esc(text)}</pre>`);
function sysLabel(t){let m;
  if(m=/<task-notification>[\s\S]*?<summary>([\s\S]*?)<\/summary>/.exec(t))return firstLine(m[1]);
  if(m=/<local-command-stdout>([\s\S]*?)<\/local-command-stdout>/.exec(t))return 'Output of your command: '+(firstLine(m[1])||'(nothing)');
  if(m=/^\s*Base directory for this skill: (\S+)/.exec(t))return 'Skill loaded: '+pathParts(m[1]).pop();
  if(/^\s*<system-reminder>/.test(t))return 'Reminder: '+firstLine(t);
  if(m=/^\s*\[Image: ([^\]]*)\]/.exec(t))return 'Image note: '+m[1];
  return firstLine(t)||'(empty)'}
// A subagent's report arrives as a separate "hand-back" message; its text follows "The report follows:", indented by 2
const handback=s=>{const i=s.indexOf('The report follows:');return (i<0?s:s.slice(i+19)).split('\n').map(l=>l.replace(/^  /,'')).join('\n').trim()};
function addInjected(t,compact){
  const h=R.hist;
  if(compact){put(el('div','turn','Conversation compacted here'));put(sysLine('Summary Claude got instead of the earlier messages',t));return}
  const cmd=/<command-name>\s*([^<]*?)\s*<\/command-name>/.exec(t),args=/<command-args>([^<]*)<\/command-args>/.exec(t);
  if(cmd&&cmd[1]){h.group=null;put(el('div','cmd',`You ran <code>${esc(cmd[1])}</code>${args&&args[1].trim()?' '+esc(args[1].trim()):''}`));return}
  const stop=/^\s*\[Request interrupted by user( for tool use)?\]/.exec(t);
  if(stop){h.group=null;put(el('div','interrupt',`<span aria-hidden="true">■</span> You interrupted Claude${stop[1]?' while a tool was running':''}`));return}
  const am=/<agent-message from="([^"]+)">([\s\S]*?)<\/agent-message>/.exec(t);
  if(am){const card=h.agents.get(am[1]),text=handback(am[2]);
    if(card)agentReport(card,text,h.ts);else h.pending.set(am[1],{text,ts:h.ts});
    put(sysLine(card?`Report from subagent “${card.dataset.title}” arrived`:'Report from a subagent arrived',t));return}
  const tn=/<task-notification>[\s\S]*?<task-id>([^<]*)<\/task-id>[\s\S]*?<status>([^<]*)<\/status>/.exec(t);
  if(tn&&!/complet/i.test(tn[2])){const card=h.agents.get(tn[1].trim());if(card)agentStatus(card,tn[2].trim())}
  put(sysLine(sysLabel(t),t));
}

// Subagents: delegated work gets its own card in Anthropic's blue, with the task Claude gave it, its report (folded,
// filled in when the report arrives) and a way into everything it did
const agentStatus=(d,s)=>{d.querySelector('.a-status').textContent=s};
function agentReport(d,text,ts){
  const f=d.querySelector('.a-report');f.classList.remove('hidden');f.querySelector('.md').innerHTML=md(text);
  f.querySelector('.count').textContent=plural(String(text).split('\n').length,'line');
  if(!d.finished)agentStatus(d,`finished${d.started&&ts>d.started?' · '+dur(ts-d.started):''}`);
}
function linkAgent(d,id){R.hist.agents.set(id,d);const p=R.hist.pending.get(id);if(p){agentReport(d,p.text,p.ts);R.hist.pending.delete(id)}}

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
// Which colours a tool call's input gets: the edited file's language, shell for commands, JSON for everything else
function toolLang(b){const i=b.input||{};
  if(EDIT_TOOLS.has(b.name))return langOf(i.file_path||i.notebook_path);
  return b.name==='Bash'?'sh':b.name==='TodoWrite'?'':'json';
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
  if((b.name==='Agent'||b.name==='Task')&&typeof i.prompt==='string'){
    R.hist.group=null;
    const id=R.main&&b.id?agentByTool.get(b.id):'',bg=String(i.run_in_background)==='true';
    const d=put(el('details','card agent',`<summary><span class="chev"></span><span class="a-head"><span class="card-h"><span>Subagent</span><span class="a-status">${bg?'started in the background':'working…'}</span></span>
      <span class="a-title">${esc(i.description||'Subagent')}</span></span></summary>
      <div class="a-meta">${esc([i.subagent_type,i.model&&`model ${i.model}`,bg&&'runs in the background'].filter(Boolean).join(' · '))}</div>
      <details class="a-fold"><summary><span class="chev"></span>Task Claude gave it</summary><div class="md">${md(i.prompt)}</div></details>
      <details class="a-fold a-report hidden"><summary><span class="chev"></span>Report<span class="count"></span></summary><div class="md"></div></details>
      <div class="a-notes"></div>${id?`<button class="btn small" data-act="subagent" data-agent="${esc(id)}">Open everything it did</button>`:''}`));
    d.dataset.title=i.description||'Subagent';d.started=R.hist.ts;
    if(b.id)R.hist.steps.set(b.id,{agent:d});if(id)linkAgent(d,id);return;
  }
  const g=group(),s=el('details','step');
  s.innerHTML=`<summary><span class="mark wait" title="No result yet" aria-hidden="true">·</span><b>${esc(shortTool(b.name))}</b><span class="hint">${esc(toolHint(i))}</span></summary>`
    +`<div class="sbody"><pre${hlAttr(toolLang(b))}>${toolInput(b)}</pre></div>`;
  if(b.name==='Read')s.readLang=langOf(i.file_path); // its result is the file, with line numbers in front
  g.querySelector('.steps').appendChild(s);g.n++;const short=shortTool(b.name).split(' › ')[0];g.counts[short]=(g.counts[short]||0)+1;updGroup(g);
  if(b.id)R.hist.steps.set(b.id,{s,g});
}
// Files a Bash command changed. Claude Code (2.1.302 and newer) saves them with the command's result as a diff per file,
// the same one the terminal shows under the command. Not for files it can't diff, such as images.
const bashFiles=r=>Array.isArray(r?.bashEditDiff?.files)?r.bashEditDiff.files.filter(f=>typeof f?.filePath==='string'):[];
function hunkCount(f){let add=0,del=0;for(const h of f.hunks||[])for(const l of h?.lines||[]){if(l?.[0]==='+')add++;else if(l?.[0]==='-')del++}return{add,del}}
const hunksHtml=f=>(f.hunks||[]).map(h=>diffHtml((h?.lines||[]).filter(l=>typeof l==='string'&&l[0]!=='\\').map(l=>[l[0]==='+'||l[0]==='-'?l[0]:' ',l.slice(1)]),langOf(f.filePath||f.path))).join('');
function bashFilesHtml(files){
  return files.map(f=>{const{add,del}=hunkCount(f);
    return `<div class="out"><div class="olab">${f.created?'Created':f.deleted?'Deleted':'Changed'} <b>${esc(relPath(f.filePath))}</b>${f.deleted?'':` · <span class="plus">+${add}</span> <span class="minus">−${del}</span>`}</div>${hunksHtml(f)}</div>`}).join('')}
function resultText(c){return c==null?'':typeof c==='string'?c:Array.isArray(c)?c.map(x=>x?.type==='image'?'[image]':x?.text??JSON.stringify(x)).join('\n'):JSON.stringify(c)}
function addResult(b,r){ // r: the line's toolUseResult, Claude Code's own record of the result
  let hit=R.hist.steps.get(b.tool_use_id);const t=resultText(b.content);
  // Answers come back as "question"="answer" pairs; show them as a readable list
  if(hit?.card){const pairs=[...t.matchAll(/"([^"]+)"="([^"]*)"/g)],a=hit.card.querySelector('.ans');
    if(pairs.length)a.innerHTML='<b>Your answer</b>'+pairs.map(([,q,v])=>`<div><span class="muted">${esc(q)}</span> → ${esc(v)}</div>`).join('');
    else a.textContent=t;return}
  // A subagent's direct result is Claude Code's note to Claude (and usage figures); the report itself comes separately
  if(hit?.agent){const d=hit.agent,id=/agentId:\s*([a-z0-9]+)/i.exec(t)?.[1],u=/<usage>([\s\S]*?)<\/usage>/.exec(t)?.[1]||'';
    if(id)linkAgent(d,id);
    const num=k=>+(new RegExp(k+':\\s*(\\d+)').exec(u)?.[1]||0),ms=num('duration_ms'),tools=num('tool_uses'),tk=num('subagent_tokens');
    if(b.is_error){d.finished=true;agentStatus(d,'failed')}
    else if(ms){d.finished=true;agentStatus(d,['finished',dur(ms),tools&&plural(tools,'tool call'),tk&&tok(tk)+' tokens'].filter(Boolean).join(' · '))}
    else if(/^\s*Async agent launched/i.test(t))agentStatus(d,'running in the background');
    // older Claude Code versions put the report straight into the result
    if(!/^\s*Async agent launched/i.test(t)&&!/report was delivered to you as a message/i.test(t)&&!b.is_error)agentReport(d,t.replace(/\nagentId:[\s\S]*$/,'').trim(),R.hist.ts);
    d.querySelector('.a-notes').appendChild(sysLine(b.is_error?'The subagent failed':/^\s*Async/i.test(t)?'Started in the background; its report arrives later':'The subagent finished',t));
    return}
  if(!hit){addTool({name:'Result',input:{}});hit={s:R.hist.group.querySelector('.steps').lastElementChild,g:R.hist.group}}
  const{s,g}=hit,n=t?t.split('\n').length:0,mk=s.querySelector('.mark');
  mk.className='mark '+(b.is_error?'bad':'ok');mk.textContent=b.is_error?'✕':'✓';mk.title=b.is_error?'Failed':'Done';
  const hl=s.readLang&&!b.is_error?`${hlAttr(s.readLang)} data-hl-ln`:'';
  s.querySelector('.sbody').insertAdjacentHTML('beforeend',`<div class="out${b.is_error?' bad':''}"><div class="olab">${b.is_error?'Error':'Output'} · ${plural(n,'line')}</div>${t?`<pre${hl}>${esc(t)}</pre>`:''}</div>`);
  if(b.is_error){g.err++;updGroup(g);s.querySelector('summary').insertAdjacentHTML('beforeend','<span class="sr">failed</span>')}
  // What a command changed, as Claude Code recorded it: diffs, then files it saved no diff for (images, big files)
  const files=bashFiles(r),d=r?.bashEditDiff,named=new Set(files.map(f=>f.filePath));
  const other=d?[...new Set([...strings(d.changedFiles),...strings(d.createdFiles),...strings(d.deletedFiles)])].filter(p=>!named.has(p)):[];
  if(files.length||other.length){
    s.querySelector('.sbody').insertAdjacentHTML('beforeend',bashFilesHtml(files)+(other.length?`<div class="out"><div class="olab">Also changed, no diff saved (not text, or too big)</div><pre>${other.map(p=>esc(relPath(p))).join('\n')}</pre></div>`:''));
    s.querySelector('summary').insertAdjacentHTML('beforeend',`<span class="chg">changed ${plural(files.length+other.length,'file')}</span>`)}
  // You edited Claude's change in the permission dialog before accepting it: show what was really saved
  if(r?.userModified===true&&Array.isArray(r.structuredPatch)&&r.structuredPatch.length)
    s.querySelector('.sbody').insertAdjacentHTML('beforeend',`<div class="out"><div class="olab">You edited this change before accepting it. Saved:</div>${hunksHtml({hunks:r.structuredPatch,filePath:r.filePath})}</div>`);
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
  // Messages that arrived while Claude was busy (a subagent's report, "background task finished") are queued and
  // delivered this way: show them like Claude Code's other notes, and give the subagent card its report and figures
  if(a.type==='queued_command'&&typeof a.prompt==='string'){
    const id=/<task-id>([^<]*)<\/task-id>/.exec(a.prompt)?.[1]?.trim(),card=id&&R.hist.agents.get(id),u=a.usage;
    if(card&&u?.durationMs&&/<status>\s*completed/i.test(a.prompt)){card.finished=true;agentStatus(card,['finished',dur(u.durationMs),u.toolUses&&plural(u.toolUses,'tool call'),u.totalTokens&&tok(u.totalTokens)+' tokens'].filter(Boolean).join(' · '))}
    return addInjected(a.prompt);
  }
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
    for(const b of blocks)if(b.type==='tool_result')addResult(b,m.toolUseResult);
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
// Claude Code's words for a turn, taken from Claude Code 2.1.322 itself.
// While Claude works, the terminal shows a random one of SPIN_WORDS ("Clauding…"); it isn't saved anywhere, so the page
// picks its own, fixed per turn. When the turn ends, Claude Code writes a turn_duration line and names it with one of
// DONE_WORDS, picked by hashing that line's id: the page does the same, so it shows exactly what the terminal showed.
// The two words aren't related, in Claude Code either.
const SPIN_WORDS=["Accomplishing","Actioning","Actualizing","Architecting","Baking","Beaming","Beboppin'","Befuddling","Billowing","Blanching","Bloviating","Boogieing","Boondoggling","Booping","Bootstrapping","Brewing","Bunning","Burrowing","Calculating","Caramelizing","Cascading","Catapulting","Cerebrating","Channeling","Choreographing","Churning","Clauding","Coalescing","Cogitating","Combobulating","Composing","Computing","Concocting","Considering","Contemplating","Cooking","Crafting","Creating","Crunching","Crystallizing","Cultivating","Deciphering","Deliberating","Determining","Dilly-dallying","Discombobulating","Doing","Doodling","Drizzling","Ebbing","Effecting","Elucidating","Embellishing","Enchanting","Envisioning","Fermenting","Fiddle-faddling","Finagling","Flambéing","Flibbertigibbeting","Flowing","Flummoxing","Fluttering","Forging","Forming","Frolicking","Frosting","Gallivanting","Galloping","Garnishing","Generating","Gesticulating","Germinating","Gitifying","Grooving","Gusting","Harmonizing","Hashing","Hatching","Herding","Honking","Hullaballooing","Hyperspacing","Ideating","Imagining","Improvising","Incubating","Inferring","Infusing","Ionizing","Jitterbugging","Julienning","Kerfuffling","Kneading","Leavening","Levitating","Lollygagging","Manifesting","Marinating","Meandering","Metamorphosing","Misting","Moonwalking","Moseying","Mulling","Mustering","Nebulizing","Nesting","Newspapering","Noodling","Nucleating","Onioning","Orbiting","Orchestrating","Osmosing","Perambulating","Percolating","Perusing","Philosophizing","Photosynthesizing","Polishing","Pollinating","Pondering","Pontificating","Pouncing","Precipitating","Prestidigitating","Processing","Proofing","Propagating","Puttering","Puzzling","Quantumizing","Razzle-dazzling","Razzmatazzing","Recombobulating","Reticulating","Roosting","Ruminating","Sautéing","Scampering","Schlepping","Scurrying","Seasoning","Shenaniganing","Shimmying","Simmering","Skedaddling","Sketching","Slithering","Smooshing","Sock-hopping","Spelunking","Spinning","Sprouting","Stewing","Sublimating","Swirling","Swooping","Symbioting","Synthesizing","Tempering","Thinking","Thundering","Tinkering","Tomfoolering","Topsy-turvying","Transfiguring","Transmogrifying","Transmuting","Twisting","Undulating","Unfurling","Unraveling","Vibing","Waddling","Wandering","Warping","Whatchamacalliting","Whirlpooling","Whirring","Whisking","Wibbling","Working","Wrangling","Zesting","Zigzagging"];
const DONE_WORDS=['Baked','Brewed','Churned','Cogitated','Cooked','Crunched','Sautéed','Worked'];
const strHash=s=>{let e=0;for(let i=0;i<s.length;i++)e=(e<<5)-e+s.charCodeAt(i)|0;return e>>>0}; // Claude Code's own
const spinWord=id=>SPIN_WORDS[strHash(String(id))%SPIN_WORDS.length];
// fin: the turn_duration line. Without one (an interrupted turn, an older Claude Code), Claude Code's default word
// and the time from Claude's first to last message.
function endTurn(fin){const h=R.hist;if(h.lastReply){h.lastReply.classList.add('final');h.lastReply=null}
  const ms=fin?.durationMs>0?fin.durationMs:h.lastTs-h.turnStart;
  if(h.turnStart&&ms>0){h.group=null;put(el('div','turn',`${fin?.uuid?DONE_WORDS[strHash(fin.uuid)%DONE_WORDS.length]:'Worked'} for <b>${dur(ms)}</b>`))}
  h.turnStart=0}
function drawLines(lines){
  const h=R.hist;
  for(let i=h.n;i<lines.length;i++){
    const m=lines[i],ts=Date.parse(m.timestamp)||0;
    if(m.type==='permission-mode')continue; // not shown; read by changes.js
    if(m.type==='system'){if(m.subtype==='turn_duration')endTurn(m);continue} // the turn is over
    if(m.isCompactSummary)h.compacted=true;
    if(promptOf(m)){endTurn();h.turnStart=ts;h.turnId=m.uuid||String(ts);h.turns.push({start:ts,end:ts,compacted:h.compacted});h.compacted=false}
    if(ts&&m.type==='assistant'){h.lastTs=ts;const t=h.turns.at(-1);if(t)t.end=ts} // a turn ends with Claude's last message, not with the next prompt's context
    h.ts=ts;
    try{render(m,ts)}catch(err){put(el('div','note err',`Couldn't show entry ${i+1}: ${esc(err.message)}`))}
  }
  h.n=lines.length;
}
// Draw into another container (a dialog) without touching the main conversation
function drawInto(col,lines){const keep=R;R={col,hist:newHist(),main:false};drawLines(lines);endTurn();R=keep}

