/* ---------- View modes ---------- */
// Three views of the same transcript. The line next to the switch always says what you're looking at.
const MODES=['answers','normal','full'];
const MODE_HINT={answers:'Your messages and Claude\'s final answer to each.',
  normal:'Everything Claude did and said. Tool calls are folded; click one to open it.',
  full:'Also what Claude received that you normally don\'t see: system prompt, CLAUDE.md, reminders and its thinking.'};
function setMode(m){
  m={summary:'answers',verbose:'full'}[m]||m; // names used by an earlier version of this page
  if(!MODES.includes(m))m='normal';
  document.body.classList.remove(...MODES.map(x=>'mode-'+x));document.body.classList.add('mode-'+m);store.set('mode',m);
  document.querySelectorAll('.seg [data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===m)));
  $('modeHint').textContent=MODE_HINT[m];$('announce').textContent=MODE_HINT[m];
  if(cur)onChatScroll();
}
setMode(store.get('mode'));

