/* ---------- Opening a session ---------- */
let session={},lines=[],curSize=0,view=0;
function setMeta(s){Object.assign(session,s);const m=session,bits=[];
  if(m.auto)bits.push(`<span class="auto" title="${AUTO_TIP}">Automatic</span>`);
  if(isLive(m))bits.push('<span class="live">Active now</span>');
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
async function openS(id,msg=0){
  const v=++view;posReady=false;
  let s;try{s=await getJSON('/api/session?id='+encodeURIComponent(id))}
  catch(e){if(v===view){showHome();$('home').querySelector('.home-in').insertAdjacentHTML('afterbegin',`<p class="note err">Couldn't open this session: ${esc(e.message)}</p>`)}return}
  if(v!==view)return;
  cur=s.id;curSize=s.size;session={};lines=s.lines;
  agentByTool=new Map((s.subagents||[]).filter(a=>a.toolUseId).map(a=>[a.toolUseId,a.agentId]));
  showView('rview');document.body.classList.remove('m-side');$('chat').scrollTop=0;
  const fp=tilde(folderOf(s));
  $('rfolder').innerHTML=`<span class="sw" style="--h:${hue(folderOf(s))}"></span><span title="${esc(fp)}">${esc(fp==='~'?'Home folder (~)':fp||'unknown folder')}</span>`;
  $('rtitle').textContent=s.title;document.title=s.title+' · Claude Sessions';
  $('col').innerHTML='';$('strip').innerHTML='';mainR=R={col:$('col'),hist:newHist(),main:true};stick=false;
  drawLines(lines);
  if(!isLive(s))endTurn(); // otherwise the turn may still be going in a terminal
  setMeta(s);renderRail();updStrip();
  if(!s.cwd)put(el('div','note err',"This session's folder no longer exists, so it can't be resumed from there."));
  revealFolder(folderOf(s));
  // Where to start: a message from the link (#id/m12), else where you left off (Settings), else an active session at
  // the end to follow along, else the beginning
  const c=$('chat'),target=msg||(store.get('resume')!=='0'&&!isLive(s)?positions[s.id]||0:0),p=mainR.hist.prompts[target-1];
  if(target>1&&p)p.el.scrollIntoView({block:'start'});else if(isLive(s)){c.scrollTop=c.scrollHeight;stick=true}else c.scrollTop=0;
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

// While a session is open, check every few seconds whether its file grew (you're using it in a terminal) and draw the new part
setInterval(async()=>{
  if(!cur||document.hidden)return;
  const v=view,id=cur;let st;try{st=await getJSON('/api/stat?id='+encodeURIComponent(id))}catch{return}
  if(v!==view)return;
  if(st.size===curSize)return setMeta(st);
  let s;try{s=await getJSON('/api/session?id='+encodeURIComponent(id))}catch{return}
  if(v!==view)return;
  curSize=s.size;lines=s.lines;agentByTool=new Map((s.subagents||[]).filter(a=>a.toolUseId).map(a=>[a.toolUseId,a.agentId]));
  R=mainR;drawLines(lines);setMeta(s);renderRail();updStrip();
  if(stick)$('chat').scrollTop=$('chat').scrollHeight;else $('jump').classList.remove('hidden');
},3000);

