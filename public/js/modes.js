/* ---------- View modes ---------- */
// Three views of the same transcript. The line next to the switch always says what you're looking at.
const MODES=['answers','normal','full'];
const MODE_HINT={answers:'Your messages, Claude\'s final answer to each, and where you interrupted it.',
  normal:'Everything Claude did, said and thought, and Claude Code\'s own notes to it (grey). Tool calls are folded.',
  full:'Also the context Claude received that you never see: system prompt, CLAUDE.md files, skills list, hook output.'};
function setMode(m){
  m={summary:'answers',verbose:'full'}[m]||m; // names used by an earlier version of this page
  if(!MODES.includes(m))m='normal';
  document.body.classList.remove(...MODES.map(x=>'mode-'+x));document.body.classList.add('mode-'+m);store.set('mode',m);
  document.querySelectorAll('.seg [data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===m)));
  $('announce').textContent=MODE_HINT[m];
  if(cur)onChatScroll();
}
document.querySelectorAll('[data-mode]').forEach(b=>b.title=MODE_HINT[b.dataset.mode]); // what each view shows, on hover
setMode(store.get('mode'));

