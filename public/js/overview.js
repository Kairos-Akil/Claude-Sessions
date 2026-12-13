/* ---------- Overview ---------- */
let glance=null; // your setup at a glance, loaded once per visit to the overview
function renderHome(){
  const list=shown(),yours=list.filter(s=>!s.auto),fs=folderList(),msgs=yours.reduce((a,s)=>a+s.prompts,0),live=yours.filter(isWorking).length,h=new Date().getHours();
  const greet=h<5?'Good night':h<12?'Good morning':h<18?'Good afternoon':'Good evening',waiting=list.filter(needs);
  const row=s=>`<li style="--h:${hue(folderOf(s))}"><a class="rmain" href="#${esc(s.id)}">
      <span class="rtop"><span class="sw"></span>${esc(baseName(folderOf(s)))} · ${esc(ago(s.mtime))}${isWorking(s)?' <span class="live">Working</span>':''}${s.auto?` <span class="auto" title="${AUTO_TIP}">Automatic</span>`:''}</span>
      <span class="rt">${esc(s.title)}</span><span class="rl">${esc(s.lastPrompt||s.firstPrompt||'No messages')}</span></a>
      <button class="iconbtn" data-act="copy" data-copy="${esc(resumeCmd(s))}" title="Copy resume command" aria-label="Copy resume command for ${esc(s.title)}">${ICON_TERM}</button></li>`;
  $('home').innerHTML=`<div class="home-in">
    <div class="home-top"><p class="greet">${greet}</p>
      <button class="btn primary phone-only" data-act="browse">Browse sessions</button></div>
    <p class="sum">${list.length?`<b>${list.length}</b> session${list.length===1?'':'s'} in <b>${fs.length}</b> folder${fs.length===1?'':'s'}, and <b>${msgs}</b> message${msgs===1?'':'s'} from you.`:'No sessions yet. Start one in the terminal with <code>claude</code> and it shows up here.'}</p>
    ${live?`<span class="live">Claude is working in ${live===1?'1 session':live+' sessions'}</span>`:''}
    ${waiting.length?`<ul class="needlist">${waiting.map(s=>`<li><a href="#${esc(s.id)}"><span class="needs">Needs you</span><span class="t">${esc(s.title)}</span><span class="muted">${esc(needs(s))}</span></a></li>`).join('')}</ul>`:''}
    ${list.length?`<section><h2>Recent <span>Your latest sessions. Every folder is in the sidebar.</span></h2><ul class="recent">${list.slice(0,6).map(row).join('')}</ul></section>`:''}
    <section><h2>Your setup <span>What every session starts with</span></h2><div class="glance" id="glance">${glance?glanceHtml(glance):'<span class="muted">Loading…</span>'}</div></section>
  </div>`;
}
async function loadGlance(){
  try{
    const groups=await getJSON('/api/config?cwd='),userSettings=groups.find(g=>g.kind==='settings')?.items[0]?.path||'';
    const settings=userSettings?await getJSON('/api/file?path='+encodeURIComponent(userSettings)):{};
    let s={};try{s=JSON.parse(settings.content||'{}')}catch{}
    const count=k=>(groups.find(g=>g.kind===k)?.items||[]).filter(i=>i.exists).length;
    const effort=s.modelSettings&&Object.values(s.modelSettings).find(v=>v?.effortLevel)?.effortLevel||s.effortLevel;
    glance={model:s.model||'default',effort:effort||'default',mode:s.permissions?.defaultMode||'default',
      plugins:Object.values(s.enabledPlugins||{}).filter(Boolean).length,claudeMd:count('instructions'),memory:count('memory'),skills:count('skills'),plans:count('plans'),
      settingsPath:groups[0]?.items[0]?.path};
  }catch{glance={error:true}}
  if($('glance'))$('glance').innerHTML=glanceHtml(glance);
}
function glanceHtml(g){
  if(g.error)return '<span class="muted">Couldn\'t read your settings.</span>';
  const b=(label,val,sel)=>`<button data-act="setup" data-path="${esc(sel||'')}"><span>${label}</span><b>${esc(val)}</b></button>`;
  return b('Model',g.model,g.settingsPath)+b('Effort',g.effort,g.settingsPath)+b('Permission mode',g.mode,g.settingsPath)+b('Plugins on',g.plugins,g.settingsPath)
    +b('CLAUDE.md files',g.claudeMd,'kind:instructions')+b('Memory notes',g.memory,'kind:memory')+b('Skills',g.skills,'kind:skills')+b('Plans',g.plans,'kind:plans');
}
// The main area shows one view: the overview, usage, a session, Claude setup or About this app
function showView(v){
  for(const id of ['home','usage','rview','setup','about'])$(id).classList.toggle('hidden',id!==v);
  for(const[b,id]of[['homeBtn','home'],['usageBtn','usage'],['setupBtn','setup']])$(b).setAttribute('aria-current',String(v===id));
  document.querySelector('[data-act=about]').setAttribute('aria-current',String(v==='about'));
  document.body.classList.toggle('reading',v==='rview');if(v!=='rview')document.body.classList.remove('m-side','rail-open');
}
// Claude setup and About this app are pages with their own address (#setup, #about); ✕ or Esc goes back to where you came from
let pageFrom='';
const isPage=h=>/^#(setup|about)$/.test(h),pageShown=id=>!$(id).classList.contains('hidden');
function showPage(id,title){
  if(!isPage(location.hash))pageFrom=location.hash;
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  cur=null;view++;showView(id);document.title=title+' · Claude Sessions';renderTree();
  if(location.hash!=='#'+id)history.pushState(null,'','#'+id);
}
function closePage(){location.hash=pageFrom&&!isPage(pageFrom)?pageFrom:''}
function showHome(){cur=null;view++;showView('home');document.title='Claude Sessions';renderTree();renderHome();loadGlance()}

