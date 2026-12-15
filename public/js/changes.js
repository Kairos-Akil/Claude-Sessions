/* ---------- Files changed: what Claude changed, and how sure we can be ---------- */
// Three sources, from exact to guessed:
// 1. Edit and Write: Claude Code saves what really changed with the result (structuredPatch). That can differ from what
//    Claude asked for, when you edited the change before accepting it.
// 2. Bash commands: Claude Code records the files a command changed (bashEditDiff), with a diff for text files and just
//    the name for others (images, sounds, very big files). Only in a git project, and outside auto and bypass mode only
//    when bashEditDiffEnabled is on in your settings.json.
// 3. Nothing recorded: a guess from the files' change times (server/touched.cjs), always shown apart as a guess.
// Subagents' changes count too; they come from their own transcripts (/api/agent-changes).
const EDIT_TOOLS=new Set(['Edit','Write','MultiEdit','NotebookEdit']);
const AUTO_MODES=new Set(['auto','bypassPermissions']); // where Claude Code records commands' changes by default
const MODE_NAME={default:'manual',acceptEdits:'accept-edits',plan:'plan',dontAsk:'don\'t-ask'};
const BASH_DIFF_SINCE='2.1.269';
const strings=v=>Array.isArray(v)?v.filter(p=>typeof p==='string'):[];
const lineCount=s=>s?String(s).replace(/\n$/,'').split('\n').length:0; // "a\nb\n" is 2 lines
const olderThan=(v,w)=>{const a=v.split('.').map(Number),b=w.split('.').map(Number);for(let i=0;i<3;i++)if((a[i]||0)!==(b[i]||0))return (a[i]||0)<(b[i]||0);return false};

// Every file change in one transcript. agent: {id, desc} for a subagent's transcript.
// edits: one entry per change {id, path, add, del, wrote, gone, byCmd, noDiff, hunks, input, tool, start, end, bad, agent}
// cmds: the Bash commands {id, desc, cmd, mode, start, end, bad, recorded, agent}
function collectChanges(lines,agent=null){
  const edits=[],cmds=[],byId=new Map();let mode='',version='',unlisted=0;
  for(const m of lines){
    if(m.type==='permission-mode'){if(typeof m.permissionMode==='string')mode=m.permissionMode;continue}
    if(typeof m.version==='string')version=m.version;
    const c=m.message?.content;if(!Array.isArray(c))continue;
    const ts=Date.parse(m.timestamp)||0;
    if(m.type==='assistant'){
      for(const b of c){if(b?.type!=='tool_use'||typeof b.name!=='string')continue;const i=b.input||{},id=b.id;
        if(b.name==='Bash'){const x={id,desc:i.description||'',cmd:String(i.command||''),mode,start:ts,end:0,agent};cmds.push(x);byId.set(id,x)}
        else if(EDIT_TOOLS.has(b.name)){const p=i.file_path||i.notebook_path;if(typeof p!=='string')continue;
          const e={id,path:p,tool:b.name,input:i,add:0,del:0,wrote:b.name==='Write',start:ts,end:0,agent};
          if(e.wrote)e.add=lineCount(i.content);
          else for(const x of b.name==='MultiEdit'?(i.edits||[]):[i]){e.del+=lineCount(x?.old_string);e.add+=lineCount(x?.new_string)}
          edits.push(e);byId.set(id,e)}}
      continue}
    if(m.type!=='user')continue;
    const r=m.toolUseResult&&typeof m.toolUseResult==='object'?m.toolUseResult:{};
    for(const b of c){if(b?.type!=='tool_result')continue;const x=byId.get(b.tool_use_id);if(!x)continue;
      x.end=ts;if(b.is_error)x.bad=true;
      if(x.path){ // Edit or Write: what was really saved
        if(Array.isArray(r.structuredPatch)&&r.structuredPatch.length){x.hunks=r.structuredPatch;Object.assign(x,hunkCount({hunks:x.hunks}))}
        x.userModified=r.userModified===true;
        if(r.type==='create'||r.type==='update')x.wrote=r.type==='create'; // a Write that overwrote a file isn't "new"
        continue}
      const d=r.bashEditDiff;if(!d||typeof d!=='object')continue; // a command Claude Code recorded nothing for
      x.recorded=true;
      const files=bashFiles(r),seen=new Set(files.map(f=>f.filePath)),created=new Set(strings(d.createdFiles)),deleted=new Set(strings(d.deletedFiles));
      for(const f of files)edits.push({id:x.id,path:f.filePath,byCmd:true,...hunkCount(f),hunks:f.hunks,wrote:!!f.created||created.has(f.filePath),gone:!!f.deleted||deleted.has(f.filePath),start:x.start,end:ts,agent});
      // Files it changed but saved no diff for (not text, or too big): known by name only
      for(const p of [...strings(d.changedFiles),...created,...deleted])if(!seen.has(p)){seen.add(p);
        edits.push({id:x.id,path:p,byCmd:true,noDiff:true,add:0,del:0,wrote:created.has(p),gone:deleted.has(p),start:x.start,end:ts,agent})}
      unlisted+=Math.max(0,files.length+(Number(d.moreFiles)||0)-seen.size); // over its limit of 200 names
    }
  }
  return {edits,cmds,version,unlisted};
}

// One row per file: how often and how it changed. Rejected or failed edits changed nothing (a failed command can
// still have changed files: Claude Code records only what really changed).
function filesChanged(edits){
  const map=new Map();
  for(const x of edits){if(x.bad&&!x.byCmd)continue;
    const e=map.get(x.path)||{n:0,add:0,del:0,wrote:false,gone:false,byCmd:0,byAgent:0,withDiff:0};
    e.n++;e.add+=x.add;e.del+=x.del;e.wrote||=x.wrote;e.gone=!!x.gone;if(x.byCmd)e.byCmd++;if(x.agent)e.byAgent++;if(!x.noDiff)e.withDiff++;
    map.set(x.path,e)}
  return new Map([...map].sort((a,b)=>a[0].localeCompare(b[0])));
}

// Were the session's commands recorded, and if not, why. Judged from what's there, not from what should be: even in
// auto mode Claude Code only records them when it has Claude edit files through commands. rec: {git, setting}.
const listed=a=>a.length<2?a.join(''):`${a.slice(0,-1).join(', ')} and ${a.at(-1)}`;
function bashRecording(main,rec,guessed){
  const cmds=main.cmds;if(!cmds.length||!rec)return null;
  if(!rec.git)return {state:'off',why:'git'};
  if(main.version&&olderThan(main.version,BASH_DIFF_SINCE))return {state:'off',why:'old',version:main.version};
  const recorded=cmds.some(x=>x.recorded),manual=cmds.filter(x=>!AUTO_MODES.has(x.mode)),setting=rec.setting;
  if(setting===false&&!recorded)return {state:'off',why:'disabled'};
  const modes=listed([...new Set(manual.map(x=>MODE_NAME[x.mode]||x.mode||'manual'))]);
  if(!recorded)return manual.length===cmds.length?{state:'off',why:'mode',modes,setting}:{state:'none',why:'auto',setting};
  if(manual.length&&!manual.some(x=>x.recorded)) // a record outside auto mode would mean the setting was on then
    return {state:'part',why:'mode',n:manual.length,total:cmds.length,modes,setting};
  // Files changed while commands ran that have no record: the recording wasn't on for every command
  if(guessed)return {state:'part',why:'gaps',n:guessed,setting};
  return {state:'on'};
}
function recordingHtml(st,quiet){
  if(!st)return '';
  if(st.state==='on')return '<p class="rec ok">Changes made by commands: <b>recorded</b> by Claude Code.</p>';
  // Auto mode, nothing recorded, and no file changed while a command ran: most likely nothing to record, so say nothing
  if(st.why==='auto'&&quiet)return '';
  const why=st.why==='git'?'This folder isn\'t a git project, and Claude Code can only record them in one.'
    :st.why==='old'?`This session used Claude Code ${esc(st.version)}; recording needs ${BASH_DIFF_SINCE} or newer.`
    :st.why==='disabled'?'<code>bashEditDiffEnabled</code> is set to false in your settings.json.'
    :st.why==='auto'?'In auto mode, Claude Code only records them when it has Claude edit files through commands, so other commands\' changes are missing.'
    :st.why==='gaps'?`${plural(st.n,'more file')} changed while commands ran without a record (below, as a guess). In auto mode Claude Code doesn't record every command, and it never records files git ignores.`
    :`${st.state==='part'?`${st.n} of ${st.total} commands`:'Its commands'} ran in ${esc(st.modes)} mode, where Claude Code only records them when <code>bashEditDiffEnabled</code> is on.`;
  const line='"bashEditDiffEnabled": true',head=st.state==='part'?'partly recorded':st.state==='none'?'none recorded':'not recorded';
  const fix=st.why==='git'||st.why==='old'?'':st.setting===true?'It\'s on in your settings.json now, so new sessions are recorded.'
    :`To record them from your next session on, put <code>${esc(line)}</code> in <code>~/.claude/settings.json</code> ${copyBtn(line)}<br><span class="muted">Works in git projects. It takes a snapshot of the project for each command, which can slow commands down in very big ones.</span>`;
  return `<div class="rec off"><b>Changes made by commands: ${head}.</b> ${why}${fix?`<p>${fix}</p>`:''}</div>`;
}

// The guess, for files nothing was recorded for: the server lists the files in the session's folder that changed while
// the session ran (with their last change time), and a file whose last change falls while a command was running counts
// as changed by it. When several commands ran at that moment, the one naming the file wins, then one that writes rather
// than only reads.
const READ_ONLY=/^\s*(?:cd\s+[^&;|]+&&\s*)?(?:grep|rg|cat|ls|head|tail|wc|find|stat|file|which|pwd|echo|git\s+(?:status|log|diff|show|branch)|sed\s+-n|node\s+--check|bash\s+-n)\b/;
const SLACK=1500; // file times and transcript times come from different clocks of the same computer, a moment apart
const during=(x,t)=>x.start&&t>=x.start-SLACK&&t<=(x.end||x.start)+SLACK;
function guessChanges(known,edits,cmds,t){
  const out=new Map();if(!t?.files)return out;
  for(const f of t.files){
    if(known.has(f.path))continue;
    if(edits.some(e=>e.path===f.path&&during(e,f.mtime)))continue; // a rejected edit, or one that failed
    const hits=cmds.filter(x=>during(x,f.mtime));if(!hits.length)continue;
    const name=f.path.split(/[\\/]/).pop(),score=x=>(x.cmd.includes(name)?2:0)-(READ_ONLY.test(x.cmd)&&!/>|\s-i\b|\btee\b/.test(x.cmd)?1:0);
    const best=hits.reduce((a,b)=>score(b)>score(a)?b:a);
    out.set(f.path,{...best,others:hits.length-1});
  }
  return new Map([...out].sort((a,b)=>a[0].localeCompare(b[0])));
}

// From the server, fetched in the background: the files that changed in the folder (for the guess) with whether Claude
// Code could record commands there, and the subagents' changes. Fetched again when another command finishes, and
// subagents' at most every 30 seconds while the session is active.
let touched=null,touchKey='',agentCh=null,agentAt=0,agentKey='';
function loadTouched(cmds){
  const done=cmds.filter(x=>x.end).length,id=session.id,key=`${id}:${done}`;
  if(key===touchKey)return;touchKey=key;
  if(touched?.id!==id)touched=null;
  if(!done||!session.cwd)return;
  getJSON('/api/touched?id='+encodeURIComponent(id),20e3).then(t=>{if(touchKey===key){touched={...t,id};renderRail()}}).catch(()=>{if(touchKey===key)touchKey=''}); // failed: try again on the next update
}
function loadAgentChanges(){
  const id=session.id,n=(session.subagents||[]).length,key=`${id}:${n}`;
  if(agentCh?.id!==id)agentCh=null;
  if(!n||(key===agentKey&&(!isLive(session)||Date.now()-agentAt<30e3)))return;
  agentKey=key;agentAt=Date.now();
  getJSON('/api/agent-changes?id='+encodeURIComponent(id),20e3).then(r=>{if(session.id!==id)return;
    const per=(r.agents||[]).map(a=>collectChanges(a.lines||[],{id:a.agentId,desc:a.description||'Subagent'}));
    agentCh={id,edits:per.flatMap(c=>c.edits),cmds:per.flatMap(c=>c.cmds),unlisted:per.reduce((s,c)=>s+c.unlisted,0)};renderRail()}).catch(()=>{agentKey=''});
}

// Everything the Files changed card and the changes dialog need, for the open session
let CH=null;
function changesNow(main){
  loadTouched(main.cmds);loadAgentChanges();
  const sub=agentCh?.id===session.id?agentCh:{edits:[],cmds:[],unlisted:0};
  const edits=[...main.edits,...sub.edits],cmds=[...main.cmds,...sub.cmds],files=filesChanged(edits);
  const t=touched?.id===session.id?touched:null,guess=guessChanges(files,edits,cmds,t);
  return CH={edits,cmds,files,guess,status:bashRecording(main,t,guess.size),unlisted:main.unlisted+sub.unlisted,partial:!!t?.partial};
}
function changesCard(C){
  const rows=(list,fn,key)=>{if(!list.length)return '';const cut=!showAll.has(key)&&list.length>FIRST+2;
    return `<ul class="rlist">${(cut?list.slice(0,FIRST):list).map(fn).join('')}</ul>${cut?`<button class="link showall" data-act="show-all" data-sec="${key}">Show all ${list.length}</button>`:''}`};
  const row=([p,e])=>{
    const tags=(e.byCmd?`<span class="tag" title="Changed by a command">${ICON_TERM}</span>`:'')+(e.byAgent?'<span class="tag" title="Changed by a subagent">subagent</span>':'');
    const what=e.gone?'deleted':!e.withDiff?(e.wrote?'new':'changed'):`${e.wrote&&!e.del?'new · ':''}<span class="plus">+${e.add}</span> <span class="minus">−${e.del}</span>`;
    return `<li><button class="rrow" data-act="changes" data-path="${esc(p)}" title="${esc(p)} · see every change"><span class="p">${fileLabel(p)}</span><span class="n">${tags}${what}</span></button></li>`};
  const guessRow=([p,c])=>`<li><button class="rrow" ${c.agent?`data-act="subagent" data-agent="${esc(c.agent.id)}"`:`data-act="jump" data-id="${esc(c.id)}"`} title="${esc(p)} · changed while this command ran${c.others?` (or one of ${c.others} more running at the same time)`:''}: ${esc(c.desc||c.cmd.split('\n')[0].slice(0,120))}"><span class="p">${fileLabel(p)}</span><span class="n"><span class="tag">${ICON_TERM}</span>?</span></button></li>`;
  let html=recordingHtml(C.status,!C.guess.size);
  html+=rows([...C.files],row,'changed')||'<p class="rempty">No changes recorded.</p>';
  if(C.unlisted)html+=`<p class="ctxnote">Claude Code noted ${plural(C.unlisted,'more changed file')} without naming them (over its limit per command).</p>`;
  if(C.guess.size||C.partial)html+=`<details class="maybe" data-sec="maybe"${openSecs.maybe?' open':''}><summary><span class="chev"></span>Maybe also changed<small>not recorded</small><span class="count">${C.guess.size}</span></summary>
    <p class="ctxnote">These files changed while one of Claude's commands was running, but Claude Code saved nothing about it, so this is a guess. Only each file's last change shows, and edits you made meanwhile look the same.${C.partial?' This folder is too big to check completely.':''}</p>${rows([...C.guess],guessRow,'guess')}</details>`;
  return html;
}
