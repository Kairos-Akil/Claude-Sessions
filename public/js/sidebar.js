/* ---------- Sessions and the folder tree ---------- */
let all=[],cur=null,lastSig='';
const openFolders=new Set((()=>{try{return JSON.parse(store.get('openFolders')||'[]')}catch{return[]}})());
const sig=()=>JSON.stringify(all.map(s=>[s.id,s.mtime,isLive(s),s.state,needs(s)]));

// Is Claude waiting for you in this session? The server reads the state from the session's last message.
// A tool that has been "running" for over 20 seconds with no change is often Claude Code waiting for your permission,
// but it can also be a slow command, hence "may be". Older than 30 minutes counts as abandoned, not waiting.
const NEED_MS=30*60e3,STUCK_MS=20e3;
// Automatic sessions: started by a program (e.g. a plugin's background review), not by you. Hidden unless Settings shows them.
// Copies: the old file left behind when resuming saved the conversation again under a new id (the server sets copyOf to
// the session holding the whole conversation). Claude Code's /resume hides them; here Settings can show them.
const showAuto=()=>store.get('showAuto')==='1',showCopies=()=>store.get('showCopies')==='1';
const shown=()=>all.filter(s=>(showAuto()||!s.auto)&&(showCopies()||!s.copyOf));
const AUTO_TIP='Started automatically by a program (for example a plugin\'s background review), not by you';
const COPY_TIP='An older copy of a conversation, left behind when it was resumed. Everything in it is also in the newer session.';
// The small labels after a session's title
const tags=s=>(s.auto?`<span class="auto" title="${AUTO_TIP}">Automatic</span>`:'')+(s.copyOf?`<span class="auto" title="${COPY_TIP}">Copy</span>`:'');
function needs(s){
  if(s.auto||s.copyOf)return ''; // nobody is waiting on an automatic session or on a copy
  const age=Date.now()-s.mtime;if(age>NEED_MS)return '';
  if(s.state==='question')return 'Claude asked you a question';
  if(s.state==='plan')return 'Claude wants you to approve a plan';
  if(s.state==='permission')return 'Claude needs your permission';
  // Without a status from Claude Code itself, a tool that has been running a while may be waiting for permission
  if(s.state==='tool'&&!s.proc&&age>STUCK_MS)return 'Claude may be waiting for your permission';
  return '';
}
// Desktop notifications (switch them on in Settings). They work while this page is open, also in a background tab.
let prevStates=null;
function checkNotify(){
  const now=new Map(all.map(s=>[s.id,{state:s.state,need:needs(s)}]));
  if(prevStates&&'Notification' in window&&Notification.permission==='granted'){
    for(const s of all){const p=prevStates.get(s.id),n=now.get(s.id);if(!p||s.auto)continue;
      if(store.get('notifyDone')==='1'&&s.state==='done'&&p.state!=='done'&&Date.now()-s.mtime<NEED_MS)notify(s,'Claude finished');
      else if(store.get('notifyNeeds')==='1'&&n.need&&n.need!==p.need)notify(s,n.need);}
  }
  prevStates=now;
}
function notify(s,title){
  try{const n=new Notification(title,{body:s.title,tag:s.id,icon:document.querySelector('link[rel=icon]').href});
    n.onclick=()=>{window.focus();location.hash=s.id;n.close()}}catch{}
}

async function load(){
  try{all=await getJSON('/api/sessions')}catch(e){$('tree').innerHTML=`<p class="blank">Couldn't load your sessions: ${esc(e.message)}. Is the server still running?</p>`;return false}
  if(!openFolders.size&&all[0])openFolders.add(folderOf(all[0])); // first visit: open the most recent folder
  renderAll();checkNotify();return true;
}
function renderAll(){renderTree();if(!cur&&!$('home').classList.contains('hidden'))renderHome();lastSig=sig()}
function folderList(){
  const m=new Map();
  for(const s of shown()){const p=folderOf(s);const f=m.get(p)||{path:p,sessions:[],msgs:0,mtime:0,live:false,hasMemory:false,memory:''};
    f.sessions.push(s);f.msgs+=s.prompts;f.mtime=Math.max(f.mtime,s.mtime);f.live||=isWorking(s);if(s.hasMemory){f.hasMemory=true;f.memory=s.memory}m.set(p,f)}
  const list=[...m.values()],seen={};for(const f of list)seen[baseName(f.path)]=(seen[baseName(f.path)]||0)+1;
  // Two folders with the same name show their parent too, so you can tell them apart
  for(const f of list){const b=baseName(f.path);f.label=esc(b);if(seen[b]>1){const parts=pathParts(tilde(f.path));f.label=`<small>${esc(parts.at(-2)||'')}/</small>${esc(b)}`}}
  return list;
}
const memBtn=f=>f.hasMemory?`<button class="fmem" data-act="memory" data-path="${esc(f.memory)}" title="Claude's memory for ${esc(baseName(f.path))}" aria-label="Open Claude's memory for ${esc(baseName(f.path))}">${ICON_MEM}</button>`:'';
const matches=(s,q)=>!q||[s.title,s.firstPrompt,s.lastPrompt,s.cwd,s.id].join(' ').toLowerCase().includes(q);
function renderTree(){
  const q=$('search').value.trim().toLowerCase();
  const focus=document.activeElement?.closest?.('#tree [data-id],#tree [data-folder]');
  const fkey=focus?.dataset.id||focus?.dataset.folder;
  let found=0;
  $('tree').innerHTML=folderList().map(f=>{
    const ss=f.sessions.filter(s=>matches(s,q));if(q&&!ss.length)return '';found+=ss.length;
    const isOpen=!!q||openFolders.has(f.path);
    return `<div class="tf" style="--h:${hue(f.path)}"><div class="tf-row"><button class="tf-h" data-act="toggle" data-folder="${esc(f.path)}" aria-expanded="${isOpen}" title="${esc(tilde(f.path))}">
      <span class="chev"></span><span class="sw"></span><span class="fname">${f.label}</span>${f.live?'<span class="pulse" title="Claude is working in a session here"></span>':''}<span class="count">${ss.length}</span></button>${memBtn(f)}</div>
      ${isOpen?`<ul class="tf-list">${ss.map(treeItem).join('')}</ul>`:''}</div>`}).join('')
    ||`<p class="blank">${q?`No sessions match “${esc(q)}”.`:'No sessions yet. Start one in the terminal with <code>claude</code>.'}</p>`;
  $('treeTitle').textContent=q?`${plural(found,'match')}`:'Folders';
  if(fkey)document.querySelector(`#tree [data-id="${CSS.escape(fkey)}"],#tree [data-folder="${CSS.escape(fkey)}"]`)?.focus();
}
function treeItem(s){const need=needs(s);
  return `<li><a class="ts" href="#${esc(s.id)}" data-id="${esc(s.id)}" title="${esc(s.title)} · ${plural(s.prompts,'message')} · last active ${esc(new Date(s.mtime).toLocaleString())}"${s.id===cur?' aria-current="page"':''}>
    <span class="t">${esc(s.title)}</span>${tags(s)}${need?`<span class="needs" title="${esc(need)}">Needs you</span>`:`${isWorking(s)?'<span class="pulse" title="Claude is working"></span>':''}<time datetime="${new Date(s.mtime).toISOString()}">${esc(stamp(s.mtime))}</time>`}</a></li>`}
function saveFolders(){store.set('openFolders',JSON.stringify([...openFolders]));renderTree()}
function toggleFolder(p,force){(force??!openFolders.has(p))?openFolders.add(p):openFolders.delete(p);saveFolders()}
function revealFolder(p){if(p&&!openFolders.has(p))toggleFolder(p,true);else renderTree();
  requestAnimationFrame(()=>document.querySelector(`#tree [data-id="${CSS.escape(cur||'')}"]`)?.scrollIntoView({block:'nearest'}))}

// Keep everything fresh ("Active" dots, "Needs you", new sessions); only redraws when something changed.
// In a background tab it keeps checking only if notifications are on.
setInterval(async()=>{
  if(document.hidden&&store.get('notifyDone')!=='1'&&store.get('notifyNeeds')!=='1')return;
  try{all=await getJSON('/api/sessions',15e3)}catch{return}
  if(sig()!==lastSig)renderAll();
  checkNotify();
},5000);

