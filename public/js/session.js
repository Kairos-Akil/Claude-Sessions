/* ---------- Opening a session ---------- */
let session={},lines=[],curSize=0,view=0;
function setMeta(s){Object.assign(session,s);const m=session,bits=[];
  if(tags(m))bits.push(tags(m));
  if(isWorking(m))bits.push('<span class="live">Working now</span>');
  if(m.started)bits.push(`Started <b>${esc(when(Date.parse(m.started)))}</b>`);
  bits.push(`Last active <b>${esc(ago(m.mtime))}</b>`);
  if(m.started)bits.push(`<b>${dur(m.mtime-Date.parse(m.started))}</b> long`);
  if(m.prompts!=null)bits.push(`<b>${m.prompts}</b> message${m.prompts===1?'':'s'} from you`);
  if(m.model)bits.push(esc(modelName(m.model)));
  $('rmeta').innerHTML=bits.map(b=>`<span>${b}</span>`).join('');
}
// Where you were in each session (your message number), so a session can reopen there. Kept for the last 300 sessions.
const positions=(()=>{try{return JSON.parse(store.get('positions')||'{}')}catch{return{}}})();
let posReady=false; // false while a session is being opened, so the opening scroll doesn't overwrite the saved spot
function savePos(id,n){delete positions[id];if(n>1)positions[id]=n;const k=Object.keys(positions);if(k.length>300)delete positions[k[0]];store.set('positions',JSON.stringify(positions))}
// A message that's still being answered: instead of the conversation just stopping, say what Claude is doing right now,
// with the time so far. It turns into "Worked for …" (or "Churned for …" etc.) once Claude is done, or once the session
// goes quiet (a closed terminal).
const WAITING={question:'Waiting for your answer',plan:'Waiting for you to approve the plan',permission:'Waiting for your permission'};
let runTimer=0;
// Time Claude spent waiting for you in the current turn. Like the terminal's timer, the page's timer stops meanwhile.
// Claude Code says when it started and stopped waiting (procSince); a wait from before the page was open isn't known.
let pause={turn:0,ms:0,since:0};
function trackPause(h,s,waiting){
  if(pause.turn!==h.turnStart)pause={turn:h.turnStart,ms:0,since:0};
  if(waiting){if(!pause.since)pause.since=s.procSince||Date.now()}
  else if(pause.since){const end=s.procSince>pause.since&&s.procSince<=Date.now()?s.procSince:Date.now();pause.ms+=end-pause.since;pause.since=0}
}
// The tool Claude wants to use: the last one it asked for
function pendingTool(){for(let i=lines.length-1;i>=0;i--){const c=lines[i].type==='assistant'&&lines[i].message?.content;if(Array.isArray(c)){const b=c.filter(x=>x?.type==='tool_use').at(-1);if(b)return b.name}}return ''}
function showRunning(s){
  clearInterval(runTimer);$('running')?.remove();
  const h=mainR.hist;if(!h.turnStart)return;
  const st=s.state||'working',live=s.proc?s.proc!=='idle':isLive(s);
  trackPause(h,s,!!WAITING[st]);
  // done: Claude Code marked the turn as finished. Not live: the session went quiet without finishing (a closed terminal).
  if(!WAITING[st]&&(st==='done'||!live)){R=mainR;endTurn();return}
  const d=mainR.col.appendChild(el('div','running'));d.id='running';d.setAttribute('role','status');d.dataset.act='latest';d.title='Go to the end';
  if(WAITING[st]){const t=st==='permission'&&pendingTool();d.classList.add('wait');
    d.innerHTML=`<span class="dot"></span><span>${WAITING[st]}${t?` to use <b>${esc(t)}</b>`:''}</span>`;return}
  // Like the terminal's spinner: one of Claude Code's words (fixed for the turn), then what's going on
  const say=esc(spinWord(h.turnId||h.turnStart))+'…'+(st==='tool'?s.proc?' · running a tool':' · running a tool or waiting for your permission':'');
  const tick=()=>{d.innerHTML=`<span class="dot"></span><span>${say} · <b>${dur(Math.max(0,Date.now()-h.turnStart-pause.ms))}</b></span>`};
  tick();runTimer=setInterval(tick,1000);
}
async function openS(id,msg=0){
  const v=++view;posReady=false;clearInterval(runTimer);
  let s;try{s=await getJSON('/api/session?id='+encodeURIComponent(id))}
  catch(e){if(v===view){showHome();$('home').querySelector('.home-in').insertAdjacentHTML('afterbegin',`<p class="note err">Couldn't open this session: ${esc(e.message)}</p>`)}return}
  if(v!==view)return;
  cur=s.id;curSize=s.next;session={};lines=s.lines;
  agentByTool=new Map((s.subagents||[]).filter(a=>a.toolUseId).map(a=>[a.toolUseId,a.agentId]));
  showView('rview');document.body.classList.remove('m-side');$('chat').scrollTop=0;
  const fp=tilde(folderOf(s));
  $('rfolder').innerHTML=`<span class="sw" style="--h:${hue(folderOf(s))}"></span><span title="${esc(fp)}">${esc(fp==='~'?'Home folder (~)':fp||'unknown folder')}</span>`;
  $('rtitle').textContent=s.title;document.title=s.title+' · Claude Sessions';
  $('col').innerHTML='';$('strip').innerHTML='';mainR=R={col:$('col'),hist:newHist(),main:true};stick=false;
  setMeta(s); // before drawing: paths in the conversation are shown relative to the session's folder
  if(s.copyOf)$('col').insertAdjacentHTML('beforeend',`<p class="note copynote">This is an older copy of a conversation, left behind when it was resumed. Claude Code's <code>/resume</code> doesn't list it, because everything in it is also in the newer session. <a href="#${esc(s.copyOf)}">Open the newer session</a></p>`);
  drawLines(lines);
  showRunning(s); // the last message may still be going in a terminal
  renderRail();updStrip();
  if(!s.cwd)put(el('div','note err',"This session's folder no longer exists, so it can't be resumed from there."));
  revealFolder(folderOf(s));
  // Where to start: a message from the link (#id/m12), else where you left off (Settings), else an active session at
  // the end to follow along, else the beginning
  // While Claude is working, always the end, following along (a remembered spot further up would hide what's happening)
  const c=$('chat'),working=isWorking(s),target=working?0:msg||(store.get('resume')!=='0'&&!isLive(s)?positions[s.id]||0:0),p=mainR.hist.prompts[target-1];
  if(target>1&&p)p.el.scrollIntoView({block:'start'});else if(working||isLive(s)){c.scrollTop=c.scrollHeight;stick=true}else c.scrollTop=0;
  posReady=true;curTick=-2;onChatScroll();
}
// The address bar holds the open view: #usage, #setup, #about, or a session (#id) and the message you're at (#id/m12).
// So reloading keeps your place, the back button works, and you can copy a link to one message.
function route(){
  const h=location.hash.slice(1),m=/^([0-9a-f-]{36})(?:\/m(\d+))?$/i.exec(h);
  if(h==='usage')return showUsage();
  if(h==='setup')return openSetup();
  if(h==='about')return openAbout();
  if(m&&ID_RE.test(m[1])){if(m[1]!==cur)openS(m[1],+m[2]||0);else if(m[2])jumpTo(+m[2]-1)}
  else showHome();
}
window.addEventListener('hashchange',route);

// While a session is open, check every few seconds whether its file grew (you're using it in a terminal) and draw the new
// part; right away too when you come back to the tab. Never two checks at once, and each gives up after 10 seconds,
// so one lost request can't hold up the next ones.
let polling=false;
async function poll(){
  if(!cur||document.hidden||polling)return;
  polling=true;try{await pollOnce()}finally{polling=false}
}
async function pollOnce(){
  const v=view,id=cur;let st;try{st=await getJSON('/api/latest?id='+encodeURIComponent(id),10e3)}catch{return}
  if(v!==view)return;
  if(st.size===curSize){setMeta(st);return showRunning(session)}
  // Only what was added since the last update (curSize: the byte the page has read up to)
  let s;try{s=await getJSON(`/api/new?id=${encodeURIComponent(id)}&from=${curSize}`,10e3)}catch{return}
  if(v!==view)return;
  if(s.reset)return openS(id); // the file was rewritten: open it fresh
  curSize=s.next;lines.push(...s.lines);agentByTool=new Map((s.subagents||[]).filter(a=>a.toolUseId).map(a=>[a.toolUseId,a.agentId]));
  clearInterval(runTimer);$('running')?.remove();R=mainR;drawLines(lines);setMeta(s);showRunning(s);renderRail();updStrip();
  if(stick)$('chat').scrollTop=$('chat').scrollHeight;else $('jump').classList.remove('hidden');
}
setInterval(poll,3000);document.addEventListener('visibilitychange',poll);

