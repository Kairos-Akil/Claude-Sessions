/* ---------- One listener for every button and shortcut ---------- */
async function copyText(btn,t,done){
  done=done||btn.dataset.done||'Copied';const label=btn.querySelector('span:not(.sr)')||btn,old=label.innerHTML; // innerHTML keeps icons
  t=String(t).replace(/[\x00-\x08\x0b-\x1f\x7f]/g,''); // keep tabs and newlines, drop control characters
  try{await navigator.clipboard.writeText(t);label.textContent=btn.classList.contains('iconbtn')?'✓':done;$('announce').textContent=done}catch{label.textContent='Copy failed'}
  setTimeout(()=>label.innerHTML=old,1600);
}
function act(t,e){
  const a=t.dataset.act;
  if(a==='toggle')toggleFolder(t.dataset.folder);
  else if(a==='open-folder'){if(e?.target.closest('.fmem'))return;toggleFolder(t.dataset.folder,true);if(narrow())document.body.classList.add('m-side');
    requestAnimationFrame(()=>document.querySelector(`#tree [data-folder="${CSS.escape(t.dataset.folder)}"]`)?.focus())}
  else if(a==='expand-all'){folderList().forEach(f=>openFolders.add(f.path));saveFolders()}
  else if(a==='collapse-all'){openFolders.clear();saveFolders()}
  else if(a==='home'){if(location.hash)history.pushState(null,'',location.pathname);showHome()}
  else if(a==='browse'||a==='back')document.body.classList.add('m-side');
  else if(a==='memory')openSetup(t.dataset.path);
  else if(a==='setup')openSetup(t.dataset.path);
  else if(a==='shortcuts')showShortcuts();
  else if(a==='about')openAbout();
  else if(a==='close-page')closePage();
  else if(a==='close-dialog')t.closest('dialog').close();
  else if(a==='psec')showSection(t.dataset.sec);
  else if(a==='pfile')openPFile(t.dataset.path);
  else if(a==='raw'){praw=!praw;drawPFile()}
  else if(a==='reveal'){const s=t.previousElementSibling;const shown=s.textContent!=='••••';s.textContent=shown?'••••':s.dataset.v;t.textContent=shown?'show':'hide'}
  else if(a==='copy')copyText(t,t.dataset.copy);
  else if(a==='resume'&&session.id)copyText(t,resumeCmd(session),'Copied. Paste it in your terminal');
  else if(a==='latest'){const c=$('chat');c.scrollTo({top:c.scrollHeight,behavior:smooth()})}
  else if(a==='rail')toggleRail();
  else if(a==='jump'){$('modal').open&&$('modal').close();jumpToStep(t.dataset.id)}
  else if(a==='changes')showChanges(t.dataset.path);
  else if(a==='show-all'){showAll.add(t.dataset.sec);renderRail()}
  else if(a==='tl'){jumpTo(+t.dataset.i);if(!wide())document.body.classList.remove('rail-open')}
  else if(a==='image'){const img=t.querySelector('img');if(img)openModal(t.dataset.cap||'Image','',`<img class="bigimg" src="${esc(img.getAttribute('src'))}" alt="${esc(t.dataset.cap||'')}">${t.dataset.id&&mainR?.hist.steps.has(t.dataset.id)?`<p><button class="btn small" data-act="jump" data-id="${esc(t.dataset.id)}">Show in conversation</button></p>`:''}`)}
  else if(a==='usage'){if(location.hash!=='#usage')location.hash='usage';else showUsage()}
  else if(a==='usage-refresh')refreshUsage(t);
  else if(a==='settings')showSettings();
  else if(a==='subagent'&&t.dataset.agent)showSubagent(t.dataset.agent);
}
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-act]');if(t){act(t,e);return}
  const m=e.target.closest('[data-mode]');if(m)setMode(m.dataset.mode);
  const sz=e.target.closest('[data-set-size]');if(sz){setSize(sz.dataset.setSize);sz.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===sz)))}
  const th=e.target.closest('[data-set-theme]');if(th){store.set('theme',th.dataset.setTheme);applyTheme();th.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===th)))}
  const pd=e.target.closest('[data-period]');if(pd){usagePeriod=pd.dataset.period;store.set('usagePeriod',usagePeriod);renderUsage()}
  const um=e.target.closest('[data-umetric]');if(um){usageMetric=um.dataset.umetric;store.set('usageMetric',usageMetric);renderUsage()}
  const pm=e.target.closest('[data-pmetric]');if(pm){projMetric=pm.dataset.pmetric;store.set('projMetric',projMetric);renderUsage()}
  const pl=e.target.closest('[data-set-plan]');if(pl){store.set('plan',pl.dataset.setPlan);pl.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===pl)));if(usageData&&!$('usage').classList.contains('hidden'))renderUsage()}
  const cv=e.target.closest('[data-chgview]');if(cv)chgView(cv.dataset.chgview);
  if(e.target.tagName==='DIALOG')e.target.close(); // clicking the dimmed backdrop closes a dialog
});
document.addEventListener('change',e=>{if(e.target.name==='pref')setPref(e.target)});
// Hover tips on the Usage charts (each bar and row carries its numbers in data-tip)
document.addEventListener('pointerover',e=>{const t=e.target.closest?.('#usage [data-tip],#rail [data-tip]');if(!t)return;const tip=$('tip');
  tip.textContent=t.dataset.tip;tip.classList.remove('hidden');const r=t.getBoundingClientRect(),w=tip.offsetWidth;
  tip.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';tip.style.top=Math.max(8,r.top-tip.offsetHeight-8)+'px'});
document.addEventListener('pointerout',e=>{if(e.target.closest?.('#usage [data-tip],#rail [data-tip]'))hideTip()});
$('search').oninput=renderTree;
document.addEventListener('keydown',e=>{
  const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName),dlg=$('modal').open;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();const m=MODES.find(x=>document.body.classList.contains('mode-'+x));setMode(MODES[(MODES.indexOf(m)+1)%3]);return}
  if((e.ctrlKey||e.metaKey)&&e.key==='/'){e.preventDefault();showShortcuts();return}
  if(e.key==='Escape'&&e.target===$('search')&&$('search').value){$('search').value='';renderTree();return}
  if(e.key==='Escape'&&!dlg&&e.target!==$('search')&&(pageShown('setup')||pageShown('about'))){closePage();return}
  if(typing||dlg||e.ctrlKey||e.metaKey||e.altKey)return;
  const k=e.key;
  if(k==='/'){e.preventDefault();if(narrow())document.body.classList.add('m-side');$('search').focus();$('search').select()}
  else if(k==='?')showShortcuts();
  else if(k==='j'&&cur)jumpTo(curTick+1);
  else if(k==='k'&&cur)jumpTo(curTick-1);
  else if(k==='d'&&cur)toggleRail();
  else if(k==='o')act({dataset:{act:'home'}});
  else if(k==='u')act({dataset:{act:'usage'}});
  else if(k==='s')openSetup();
  else if(k==='i')openAbout();
});

// Opened straight into a session (reload, a link): show the session view with "Loading…" right away. Otherwise the
// overview would be drawn first and flash while the session is fetched.
if(/^#[0-9a-f]{8}-[0-9a-f-]{27}/i.test(location.hash)){
  $('home').classList.add('hidden');$('rview').classList.remove('hidden');$('homeBtn').setAttribute('aria-current','false');
  $('stripWrap').classList.add('hidden');$('col').innerHTML='<p class="note">Loading session…</p>';
}else if(isPage(location.hash))showView(location.hash.slice(1)); // same for Claude setup and About this app
load().then(route);
