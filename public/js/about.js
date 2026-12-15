/* ---------- About this app: a short guide, behind the i next to the title ---------- */
// Written here rather than taken from the README: the README is for people deciding to try the app on GitHub,
// this page is for someone already using it.
const REPO='https://github.com/Kairos-Akil/Claude-Sessions',FEEDBACK='https://tally.so/r/jeBzxa';
const ext=(href,label,cls='btn')=>`<a class="${cls}" href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
const ico=d=>`<span class="ic" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg></span>`;
const ICONS={
  folders:'<path d="M3 6.5V15a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H9.5L8 5H4a1 1 0 0 0-1 1.5z"/>',
  views:'<path d="M3 5h14M3 10h10M3 15h6"/>',
  image:'<rect x="3" y="4" width="14" height="12" rx="1.5"/><circle cx="7.5" cy="8.5" r="1.3"/><path d="m4 15 4.5-4.5 3 3L14 11l3 3"/>',
  panel:'<rect x="3" y="4" width="14" height="12" rx="1.5"/><path d="M12 4v12M14 7.5h1M14 10h1"/>',
  agent:'<circle cx="7" cy="8" r="2.5"/><circle cx="14" cy="11" r="2"/><path d="M3 16c.6-2.3 2-3.5 4-3.5s3.4 1.2 4 3.5M12 16c.3-1.3 1-2 2-2s1.7.7 2 2"/>',
  note:'<path d="M4 5h12v8H9l-3.5 3v-3H4z"/>',
  usage:'<path d="M3 17h14M5.5 14V9M10 14V4.5M14.5 14v-6"/>',
  setup:'<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2.2M10 15.3v2.2M2.5 10h2.2M15.3 10h2.2M4.7 4.7l1.6 1.6M13.7 13.7l1.6 1.6M4.7 15.3l1.6-1.6M13.7 6.3l1.6-1.6"/>',
  live:'<circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.5 1.5"/>',
  term:'<rect x="3" y="4" width="14" height="12" rx="1.5"/><path d="m6 8.5 2 1.5-2 1.5M10 12h4"/>',
  theme:'<path d="M15.5 12.5A6 6 0 0 1 7.5 4.5a6 6 0 1 0 8 8z"/>'};
// The quick tour: what each part does, in plain words, and how to get there
const TOUR=[
  ['folders','Every session in one place','All your Claude Code sessions from every project, sorted into folders like in VS Code. Newest on top. A green dot pulses while Claude works, and <b>Needs you</b> shows when it’s waiting for you.','<kbd>/</kbd> search by title, message or folder'],
  ['live','Live while Claude works','An open session follows along as Claude works, with what it’s doing right now: <b>Clauding… · 12s</b>, or <b>Waiting for your permission to use Bash</b>. Like in the terminal, the timer stops while it waits for you.',''],
  ['views','Three ways to read','<b>Answers only</b> is just the conversation. <b>Normal</b> adds what Claude did and thought. <b>Full context</b> adds what Claude was told that you never see.','<kbd>Ctrl+O</kbd> switch views'],
  ['image','Pictures, not “[image]”','Screenshots you sent and the ones Claude took to check its work show up as real pictures. Click one to see it big.',''],
  ['panel','Session details','The panel on the right: how long Claude worked, how full its context got, which files it changed (also with commands, each change as a diff), what it read and ran, and where it’s all saved.','<kbd>D</kbd> show or hide it'],
  ['agent','Subagents','When Claude hands a job to a helper, you get a blue card with the task it gave, the report it got back, and everything the helper did.',''],
  ['note','Claude Code → Claude','The grey lines are notes Claude Code slipped into the conversation: reminders, loaded skills, a report arriving. Claude reads them, so now you can too.',''],
  ['usage','Usage','Your tokens per day and model, when you work, every model and project, and what it all would have cost at API prices.','<button class="btn small" data-act="usage">Open Usage</button><kbd>U</kbd>'],
  ['setup','Claude setup','Every setting explained in plain words, your CLAUDE.md files, and Claude’s memory sorted by project.','<button class="btn small" data-act="setup">Open Claude setup</button><kbd>S</kbd>'],
  ['term','Back to the terminal','<b>Copy resume command</b> at the top of a session gives you the exact command to pick it up in the terminal.',''],
  ['theme','Make it yours','Light, dark or OLED, three text sizes, a notification when Claude finishes or needs you, and your plan, to compare it with on Usage.','<button class="btn small" data-act="settings">Open Settings</button>']];
// How to read a session: each look in a conversation, and what it means
const LEGEND=[
  ['<span class="lg lg-card">Claude asked you</span>','Claude asked you something or proposed a plan. Your answer is underneath.'],
  ['<span class="lg lg-card lg-agent">Subagent</span>','A helper Claude sent off on its own.'],
  ['<span class="lg lg-think">Hmm, the test fails because…</span>','Claude’s thinking: how it worked out what to do.'],
  ['<span class="lg lg-tools"><b>Used 3 tools</b> Read · Edit · Bash</span>','Tool calls, folded. Open them to see exactly what went in and what came back, code in colour.'],
  ['<span class="lg lg-note"><b>Claude Code → Claude</b> Reminder: …</span>','A note from Claude Code to Claude.'],
  ['<span class="lg lg-run">Waiting for your permission to use <b>Bash</b></span>','Claude is still at work on the last message, or waiting for you. It stays in view at the bottom; click it to jump to the end.'],
  ['<span class="lg lg-turn">Churned for <b>46s</b></span>','How long Claude worked on your message, in Claude Code’s own words (Baked, Brewed, Cogitated…).'],
  ['<span class="lg lg-stop">■ You interrupted Claude</span>','You pressed Esc and stopped it.'],
  ['<span class="lg lg-ctx"><b>Context</b> CLAUDE.md files</span>','What Claude received before it started. Only in <i>Full context</i>.']];
let aboutDrawn=false;
function openAbout(){
  showPage('about','About this app');
  if(aboutDrawn)return;aboutDrawn=true;
  $('aview').innerHTML=`<article class="about">
    <header class="ab-hero">
      <svg class="ab-logo" viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="4" width="56" height="56" rx="14" fill="#D97757"/><rect x="16" y="20" width="32" height="5" rx="2.5" fill="#FAF9F5"/><rect x="16" y="30" width="24" height="5" rx="2.5" fill="#FAF9F5" opacity=".85"/><rect x="16" y="40" width="28" height="5" rx="2.5" fill="#FAF9F5" opacity=".7"/></svg>
      <div><h3>Claude Sessions</h3><p>See everything Claude Code does, without leaving the terminal.</p>
        <div class="ab-links">${ext(FEEDBACK,'Send feedback','btn primary')}${ext(REPO,'GitHub')}${ext(REPO+'/issues','Report a bug')}</div></div>
    </header>


    <section><h4>A quick tour <span>${TOUR.length} things worth knowing</span></h4>
      <div class="ab-grid">${TOUR.map(([i,t,p,tr])=>`<div class="ab-card">${ico(ICONS[i])}<h5>${t}</h5><p>${p}</p>${tr?`<div class="ab-try">${tr}</div>`:''}</div>`).join('')}</div></section>

    <section><h4>How to read a session <span>Every colour means something</span></h4>
      <dl class="ab-legend">${LEGEND.map(([s,t])=>`<dt>${s}</dt><dd>${t}</dd>`).join('')}</dl></section>

    <section><h4>Your privacy <span>The short version</span></h4>
      <div class="ab-three">
        <div><b>It only reads.</b> It never sends messages to Claude, and never changes or deletes a file.</div>
        <div><b>It stays on your computer.</b> Nothing goes to the internet; even the fonts are local.</div>
        <div><b>It’s only for you.</b> A key only your user account can read keeps other users of the computer out.</div>
      </div></section>

    <section><h4>Where your data lives</h4>
      <div class="ab-path"><code id="abClaude">~/.claude</code><span id="abCopy">${copyBtn('~/.claude')}</span><button class="btn small" data-act="setup" data-path="kind:folder">What’s inside</button></div>
      <p class="ab-p">Claude Code keeps everything in this folder, and this page reads it from there. Each session is a single file. To delete one, delete its file: <b>Where it’s saved</b> in Session details shows the exact path.</p></section>

    <section><h4>Claude Code version</h4><p class="ab-p" id="abVer">Made for Claude Code ${esc(CLAUDE_CODE)}.</p></section>

    <section><h4>Handy keys</h4>
      <dl class="ab-keys">${SHORTCUTS.map(([k,t])=>`<dt><kbd>${esc(k)}</kbd></dt><dd>${esc(t)}</dd>`).join('')}</dl></section>

    <footer class="ab-foot"><span id="abApp">Claude Sessions</span> · Made by Kairos-Akil · ${ext(REPO+'/blob/main/LICENSE','MIT licence','link')} · Fonts: Instrument Sans, Source Serif 4, JetBrains Mono (SIL Open Font License)<br>
      Not made by or affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.</footer>
  </article>`;
  // Which Claude folder this server reads (CLAUDE_CONFIG_DIR can move it); an older server doesn't say, then ~/.claude stays
  getJSON('/api/ping').then(r=>{if(typeof r.claude==='string'){$('abClaude').textContent=r.claude;$('abCopy').innerHTML=copyBtn(r.claude)}
    if(r.builtFor)$('abVer').innerHTML=versionText(r.builtFor,r.using);
    if(typeof r.app==='string')$('abApp').textContent=`Claude Sessions ${r.app}`}).catch(()=>{});
}
// Which Claude Code this app was made for, next to the one you use. A newer one mostly works, but a few things are tied
// to a version: API prices, the settings list, the turn words, and new kinds of transcript entries.
const vNewer=(a,b)=>!!a&&!!b&&olderThan(b,a);
function versionText(made,using){
  const m=`This version of Claude Sessions was made for Claude Code <b>${esc(made)}</b>`;
  if(!using)return m+'.';
  if(using===made)return `${m}, the version you use. ✓`;
  if(vNewer(using,made))return `${m}; you use <b>${esc(using)}</b>, a newer one. Most of it works as before, but these can be out of date: API prices, the list of settings, the words for a finished turn, and kinds of transcript entries this app doesn't know yet. ${ext(REPO,'Look for a newer Claude Sessions','link')}.`;
  return `${m}; you use <b>${esc(using)}</b>, an older one. Everything works; a few newer details (such as the changes commands made) may be missing.`;
}
// At start: a dot on the ⓘ button when your Claude Code is newer than this app knows
if(store.get('key'))getJSON('/api/ping').then(r=>{if(vNewer(r.using,r.builtFor)){const b=document.querySelector('.iconbtn.info');b.classList.add('newer');b.title=`Your Claude Code (${r.using}) is newer than this app was made for (${r.builtFor}). More in About.`}}).catch(()=>{});
