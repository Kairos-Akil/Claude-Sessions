/* ---------- Settings for this page (stored in this browser only) ---------- */
function applyTheme(){const t=store.get('theme')||'system';
  document.documentElement.dataset.theme=t==='oled'?'oled':t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme); // "System" follows your OS live
function showSettings(){
  const theme=store.get('theme')||'system',size=store.get('size')||'medium',on=k=>store.get(k)==='1';
  const perm='Notification' in window?Notification.permission:'unsupported';
  openModal('Settings','For this page only. Claude Code\'s own settings are under Claude setup.',`<div class="prefs">
    <section class="pref"><h3>Appearance</h3>
      <div class="prow"><span>Theme</span><div class="seg" role="group" aria-label="Theme">${[['system','System'],['light','Light'],['dark','Dark'],['oled','OLED']].map(([k,l])=>`<button data-set-theme="${k}" aria-pressed="${k===theme}">${l}</button>`).join('')}</div></div>
      <div class="prow"><span>Text size</span><div class="seg" role="group" aria-label="Text size">${Object.keys(SIZES).map(k=>`<button data-set-size="${k}" aria-pressed="${k===size}">${k[0].toUpperCase()+k.slice(1)}</button>`).join('')}</div></div></section>
    <section class="pref"><h3>Sessions</h3>
      <label class="check"><input type="checkbox" name="pref" value="showAuto"${showAuto()?' checked':''}><span>Show automatic sessions<small>Sessions a program started instead of you, for example a plugin's background security review. They're labelled Automatic. Their tokens always count on the Usage page.</small></span></label>
      <label class="check"><input type="checkbox" name="pref" value="showCopies"${showCopies()?' checked':''}><span>Show copies left behind by resuming<small>Resuming a session can save the conversation again under a new id and leave the old file behind. Claude Code's <code>/resume</code> hides these copies. They're labelled Copy. The Usage page counts them only once.</small></span></label></section>
    <section class="pref"><h3>Usage</h3>
      <div class="prow"><span>Your plan</span><div class="seg" role="group" aria-label="Your plan">${[['','Not set'],['pro','Pro $20'],['max5','Max $100'],['max20','Max $200']].map(([k,l])=>`<button data-set-plan="${k}" aria-pressed="${(store.get('plan')||'')===k}">${l}</button>`).join('')}</div></div>
      <p class="pnote">Claude Code doesn't save which plan you're on. The Usage page compares your API value with it, per month.</p></section>
    <section class="pref"><h3>Reading</h3>
      <label class="check"><input type="checkbox" name="pref" value="resume"${store.get('resume')!=='0'?' checked':''}><span>Reopen sessions where I left off<small>Otherwise a session opens at its first message. Sessions that are active right now always open at the end.</small></span></label></section>
    <section class="pref"><h3>Notifications</h3>
      <label class="check"><input type="checkbox" name="pref" value="notifyDone"${on('notifyDone')?' checked':''}><span>When Claude finishes an answer</span></label>
      <label class="check"><input type="checkbox" name="pref" value="notifyNeeds"${on('notifyNeeds')?' checked':''}><span>When Claude needs you<small>It asked you a question, wants you to approve a plan, or seems to be waiting for your permission.</small></span></label>
      <p class="pwarn" id="notifWarn">${perm==='denied'?'Your browser blocks notifications for this page. Allow them in the site settings (the icon left of the address), then switch them on again.':perm==='unsupported'?'This browser doesn\'t support notifications.':''}</p>
      <p class="pnote">These work while this page is open, also in a background tab. Claude Code can also notify you from the terminal: see <code>preferredNotifChannel</code> under Claude setup → Settings.</p></section>
  </div>`);
}
async function setPref(input){
  const k=input.value;
  if(k==='resume'){store.set('resume',input.checked?'1':'0');return}
  if(k==='showAuto'||k==='showCopies'){store.set(k,input.checked?'1':'0');renderTree();if(!cur&&!$('home').classList.contains('hidden'))renderHome();return}
  if(!input.checked){store.set(k,'0');return}
  // Notifications need the browser's permission first
  let perm='Notification' in window?Notification.permission:'unsupported';
  if(perm==='default')perm=await Notification.requestPermission();
  if(perm!=='granted'){input.checked=false;store.set(k,'0');$('notifWarn').textContent=perm==='unsupported'?'This browser doesn\'t support notifications.':'Notifications are blocked for this page. Allow them in the site settings (the icon left of the address), then try again.';return}
  store.set(k,'1');$('notifWarn').textContent='';prevStates=null;checkNotify(); // start from the current state, no flood of old events
}
function showShortcuts(){openModal('Keyboard shortcuts','',`<dl class="keys">${SHORTCUTS.map(([k,d])=>`<dt>${k.split(' / ').map(x=>x.split('+').map(y=>`<kbd>${esc(y)}</kbd>`).join('+')).join(' / ')}</dt><dd>${esc(d)}</dd>`).join('')}</dl>`)}

