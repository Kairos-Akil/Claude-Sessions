/* ---------- Claude setup ---------- */
// What each settings.json key does, in plain words (from the official settings reference). [description, allowed values]
const S_DOCS={
  model:['The model every new session starts with.','e.g. "opus", "sonnet", "fable" or a full model ID'],
  effortLevel:['Default effort level: how much Claude thinks before answering.','"low", "medium", "high", "xhigh"'],
  maxEffortLevel:['The highest effort a session may use.','"low" … "xhigh", or "max" for no cap'],
  modelSettings:['Saved effort level (and compaction point) per model.'],
  fallbackModel:['Backup models tried in order when the main one is overloaded.'],
  availableModels:['Restricts which models can be picked.'],
  modelPicker:['Which models the /model picker lists, in your own order and labels.'],
  advisorModel:['The model that answers when Claude calls the advisor tool; unset turns the advisor off.','"fable", "opus", "sonnet" or a model ID'],
  alwaysThinkingEnabled:['Set to false to turn extended thinking off in every session.'],
  showThinkingSummaries:['Shows full thinking summaries when you press Ctrl+O.'],
  fastMode:['Turns fast mode on where it is available.'],
  permissions:['Rules for what Claude may do without asking.'],
  'permissions.allow':['Tool uses Claude may do without asking you, e.g. Bash(npm test).'],
  'permissions.ask':['Tool uses that always ask first, even in modes that would allow them.'],
  'permissions.deny':['Tool uses that are always blocked.'],
  'permissions.additionalDirectories':['Extra folders Claude may work in besides the one it started in.'],
  'permissions.defaultMode':['The permission mode new sessions start in.','"default", "acceptEdits", "plan", "auto", "dontAsk", "bypassPermissions"'],
  'permissions.disableBypassPermissionsMode':['Stops anyone from switching to bypassPermissions mode.','"disable"'],
  'permissions.denyInsteadOfPrompting':['Denies anything that would wait for your approval, so unattended sessions keep going.'],
  'permissions.blockReadsOutsideWorkingDirectories':['File tools refuse to read outside the working folders.'],
  'permissions.blockWritesOutsideWorkingDirectories':['Write and Edit refuse paths outside the working folders.'],
  disableAutoMode:['Removes auto mode from the Shift+Tab cycle.','"disable"'],
  autoMode:['Your own allow and deny rules for the auto mode classifier.'],
  hooks:['Your own commands that run at points in Claude Code\'s lifecycle (before a tool runs, when a session starts, …).'],
  disableAllHooks:['Turns off hooks, the custom status line and the custom @ file suggestion command.'],
  env:['Environment variables set for every session and the commands it runs.'],
  enabledPlugins:['Which plugins are switched on.'],
  extraKnownMarketplaces:['Extra plugin marketplaces to know about.'],
  outputStyle:['Changes Claude\'s role, tone and output format via an output style.'],
  language:['Makes Claude reply in another language than English.'],
  statusLine:['Your own command that draws a status line under the prompt.'],
  theme:['Colour theme of the terminal interface.','"auto", "dark", "light", "dark-daltonized", "light-daltonized", "dark-ansi", "light-ansi"'],
  tui:['Fullscreen or classic terminal renderer.','"default", "fullscreen"'],
  viewMode:['Which transcript view a session starts in.','"default", "verbose", "focus"'],
  verbose:['Shows full tool output instead of short summaries.'],
  editorMode:['Key bindings in the prompt.','"normal", "vim"'],
  voice:['Voice dictation, and whether you hold or tap the key.','{"enabled": true, "mode": "hold" | "tap"}'],
  voiceEnabled:['Old form of the voice setting (replaced by "voice").'],
  cleanupPeriodDays:['How many days session transcripts are kept before they are deleted.'],
  autoCompactEnabled:['Turns automatic compaction on or off (shrinking the conversation when context fills up).'],
  autoCompactWindow:['How full the context gets before it is compacted.'],
  autoMemoryEnabled:['Turns auto memory on or off (Claude saving notes about your projects).'],
  autoMemoryDirectory:['Where auto memory is stored.'],
  fileCheckpointingEnabled:['Turns file snapshots for /rewind on or off.'],
  includeGitInstructions:['Set to false to drop the built-in commit/PR instructions and git status from context.'],
  attribution:['The attribution Claude adds to commits and pull requests; false turns all of it off.'],
  'attribution.commit':['Changes or hides the trailer added to commits.'],
  'attribution.pr':['Changes or hides the attribution line in pull requests.'],
  includeCoAuthoredBy:['Old form of "attribution" (set false to omit it).'],
  respectGitignore:['Keeps gitignored files out of the @ file picker.'],
  spinnerTipsEnabled:['Shows tips in the spinner while Claude works.'],
  spinnerVerbs:['Adds to or replaces the words shown while Claude works.'],
  showTurnDuration:['Shows how long each answer took.'],
  prefersReducedMotion:['Reduces spinner and flash animations.'],
  timeFormat:['12- or 24-hour clock for times in the interface.','"auto", "12-hour", "24-hour", "24-hour-utc"'],
  timeZone:['Time zone for times in the interface.'],
  autoUpdatesChannel:['Which release channel updates follow.','"latest", "stable"'],
  minimumVersion:['Auto-updates never install anything older than this.'],
  apiKeyHelper:['Your own command that produces the API key.'],
  forceLoginMethod:['Limits how you can log in.','"claudeai", "console", "gateway"'],
  enableAllProjectMcpServers:['Approves every MCP server in a project\'s .mcp.json without asking.'],
  enabledMcpjsonServers:['MCP servers from .mcp.json that are approved.'],
  disabledMcpjsonServers:['MCP servers from .mcp.json that are rejected.'],
  disableClaudeAiConnectors:['Stops loading your claude.ai connectors.'],
  sandbox:['Isolates Bash commands from your files and network.'],
  'sandbox.enabled':['Runs Bash commands in a sandbox.'],
  'sandbox.autoAllowBashIfSandboxed':['Sandboxed commands run without asking.'],
  'sandbox.excludedCommands':['Commands that run outside the sandbox.'],
  'sandbox.filesystem':['Which paths sandboxed commands may read and write.'],
  'sandbox.network':['Which hosts sandboxed commands may reach.'],
  worktree:['How git worktrees are created.'],
  plansDirectory:['Where plan mode writes its plan files.'],
  claudeMdExcludes:['CLAUDE.md files to skip.'],
  skillOverrides:['Hide or shorten individual skills.'],
  disableBundledSkills:['Turns off the skills that come with Claude Code.'],
  promptSuggestionEnabled:['Shows grey prompt suggestions in the input box.'],
  awaySummaryEnabled:['Shows a recap when you come back to the terminal.'],
  preferredNotifChannel:['How you get notified when a task finishes.'],
  inputNeededNotifEnabled:['Push notification when Claude is waiting for you.'],
  agentPushNotifEnabled:['Lets Claude send a push notification to your phone.'],
  autoContinueAtUsageLimit:['Continues automatically after a usage limit resets.'],
  bashOutputMaxChars:['How much command output Claude sees inline.'],
  promptCacheTtl:['How long the prompt cache lasts for the main conversation.','"5m", "1h"'],
  defaultShell:['Which shell runs ! commands.','"bash", "powershell"'],
  maxProseWidth:['Maximum width of text in a wide terminal.'],
  syntaxHighlightingDisabled:['Turns off syntax highlighting in diffs and code.'],
  remoteControlAtStartup:['Connects Remote Control automatically when a session starts.'],
  disableRemoteControl:['Turns Remote Control off.'],
  ultracode:['Starts sessions with ultracode on.'],
  agent:['Runs the main conversation as one of your subagents.'],
  // Added from Claude Code 2.1.322's own setting descriptions (December 2026)
  bashEditDiffEnabled:['Records the files Bash commands change (with a diff) in every permission mode; otherwise only in auto and bypass mode. Only in git projects, and it takes a snapshot of the project for each command.','true, false'],
  respondToBashCommands:['Set to false so Claude doesn\'t answer after your ! commands; their output just goes into the conversation.'],
  autoDreamEnabled:['Turns background memory consolidation ("auto-dream") on or off.'],
  idleCompaction:['Set to false to stop compacting a long conversation while the session is idle.'],
  precomputeCompactionEnabled:['Prepares the compaction summary in the background before it is needed (with auto-compact on).'],
  switchModelsOnFlag:['When safeguards flag a message, switches to another model instead of pausing the session.'],
  fastModePerSessionOptIn:['Fast mode doesn\'t carry over: every session starts with it off.'],
  syncClaudeAiSkills:['Set to false to stop syncing the skills you turned on at claude.ai.'],
  syncClaudeAiPlugins:['Set to false to stop syncing the plugins you turned on at claude.ai.'],
  skillListingMaxDescChars:['How long each skill\'s description may be in the list Claude sees (default 1536 characters).'],
  skillListingBudgetFraction:['How much of the context the list of skills may take (default 0.01, 1%).'],
  spellcheck:['Spell checking in the prompt input.','{"enabled": true}'],
  emojiCompletionEnabled:['Set to false to turn off :emoji: suggestions while you type.'],
  terminalTitleFromRename:['Set to false so /rename doesn\'t change the terminal tab title.'],
  todoFeatureEnabled:['Turns the task list panel on or off.'],
  teammateMode:['How teammates run.','"auto", "in-process", "tmux", "iterm2"'],
  subagentStatusLine:['Your own command that draws a status line for each subagent in the agent panel.'],
  crossSessionInbound:['What happens to messages from your other sessions.','"accept", "hold" (you review them first), "refuse"'],
  isolatePeerMachines:['Asks you before a message can reach one of your sessions on another computer.'],
  autoUploadSessions:['Mirrors your local sessions to claude.ai, view-only.'],
  breakReminder:['A friendly nudge to take a break after long continuous use.','{"enabled": true}'],
  quietHours:['A one-time nudge when you use Claude Code during your quiet hours.'],
  enableArtifact:['Turns the Artifact tool on or off.'],
  enableWorkflows:['Turns the Workflows feature on or off for you.'],
  disableWorkflows:['Turns the Workflows feature off.'],
  disableAgentView:['Turns off agent view (claude agents, --bg, /background).'],
  autoScrollEnabled:['Keeps the conversation scrolled to the bottom (fullscreen mode only).'],
  wheelScrollAccelerationEnabled:['Scrolls faster when you turn the mouse wheel quickly (fullscreen mode only).'],
  terminalProgressBarEnabled:['Shows progress in the terminal tab during long operations.'],
  daemonColdStart:['What happens when no background service is running.','"transient", "ask"'],
  fileSuggestion:['Your own command that suggests files for @ mentions.'],
  footerLinksRegexes:['Extra clickable badges under a turn when a pattern matches its output.'],
  desktopSessionCleanupPeriodDays:['How many days transcripts from Claude Desktop and Cowork are kept (0: no limit).'],
};
// Settings only an administrator can set (managed settings), internal and deprecated ones are left out on purpose.
const S_DOCS_AS_OF=`Claude Code ${CLAUDE_CODE}`;
// Common settings worth knowing about, shown under "Settings you could add" when they're not set yet
const SUGGEST=['model','effortLevel','permissions.defaultMode','permissions.allow','alwaysThinkingEnabled','outputStyle','language','cleanupPeriodDays','autoCompactEnabled','autoMemoryEnabled','showTurnDuration','viewMode','statusLine','theme','attribution','respectGitignore','fileCheckpointingEnabled','bashEditDiffEnabled','prefersReducedMotion','timeFormat'];
// What lives in ~/.claude
const DIR_DOCS={projects:'Every session transcript (one folder per project folder), plus each project\'s memory. This page reads from here.',
  'settings.json':'Your settings for every project.','settings.local.json':'Your personal settings override.','CLAUDE.md':'Instructions Claude reads at the start of every session.',
  skills:'Your own skills.',agents:'Your own subagent definitions.',commands:'Your own slash commands.',plugins:'Installed plugins and marketplaces.',
  plans:'Plan files written in plan mode.','file-history':'Copies of files from before Claude edited them, used by /rewind.',
  'history.jsonl':'Everything you typed at the prompt, across projects (used by the ↑ key).','paste-cache':'Large pastes, stored so the transcript stays small.',
  'shell-snapshots':'Snapshots of your shell setup so commands behave like in your terminal.','session-env':'Environment saved per session.',sessions:'Info about running sessions.',
  todos:'Task lists from sessions.',tasks:'Task lists from sessions.',statsig:'Feature flag cache.',telemetry:'Usage data waiting to be sent.',cache:'Caches.',
  backups:'Backups of ~/.claude.json.','stats-cache.json':'Numbers behind /stats.',ide:'Connections to your editor.',debug:'Debug logs.',jobs:'Background jobs.',
  daemon:'The background helper process.','daemon.lock':'Stops two helpers running at once.','daemon.log':'Log of the background helper.',security:'Security checks state.',
  'keybindings.json':'Your custom keyboard shortcuts.','output-styles':'Your own output styles.',hooks:'Hook scripts.',downloads:'Downloaded files.',logs:'Logs.'};
// The panel has two levels, so it never shows everything at once:
//   1. a section (Overview, Settings, Instructions, Memory, …) listed on the left, with what it contains
//   2. one file of that section, opened from the list, with a link back
// Sections you have nothing in (e.g. no custom commands) aren't listed at all.
const SECTIONS=[
  ['overview','Overview','What Claude Code reads every time a session starts, all in one place.'],
  ['settings','Settings','Permissions, model, plugins, hooks and more. Each row says what a setting does.'],
  ['instructions','Instructions','CLAUDE.md files: instructions Claude reads at the start of every session.'],
  ['memory','Memory','Notes Claude saved about your projects. Each folder\'s MEMORY.md is an index Claude loads every session; it opens the other notes when they matter.'],
  ['skills','Skills','Instructions Claude loads when a task matches a skill\'s description.'],
  ['agents','Subagents','Specialised helpers Claude can hand work to.'],
  ['commands','Commands','Your own slash commands. Typing the name in Claude Code runs the prompt in the file.'],
  ['plans','Plans','Plans Claude wrote in plan mode, newest first.'],
  ['folder','Claude folder','What Claude Code keeps in ~/.claude, and what each part is for.']];
const SEC=Object.fromEntries(SECTIONS.map(([k,title,help])=>[k,{title,help}]));
// Which settings file applies where (your own file is the first one the server lists; it may be in CLAUDE_CONFIG_DIR)
let USER_SETTINGS='';
const scopeOf=p=>p===USER_SETTINGS?'Your settings: they apply to you in every project. Project settings and local settings override them.'
  :p.endsWith('settings.local.json')?'Your local settings for this project only. They override shared project settings and your own settings.'
  :p.endsWith('/settings.json')?'Shared project settings: they apply to everyone working in this folder (commit it to git to share). Your local settings override them.':'';
let P={},pseq=0,praw=false,pcurFile=null,psec='overview';
const files=k=>(P[k]||[]).filter(i=>i.exists);
// A readable title: the file's own name if it has one, with dashes turned into spaces (all-in-one-idea → All in one idea)
const itemTitle=i=>{const t=(i.title||i.label).replace(/\.md$/,'').replace(/[-_]+/g,' ').trim();return t?t[0].toUpperCase()+t.slice(1):i.label};
const countText={settings:n=>plural(n,'file'),instructions:n=>plural(n,'CLAUDE.md file'),memory:n=>plural(n,'note'),skills:n=>plural(n,'skill'),
  agents:n=>plural(n,'subagent'),commands:n=>plural(n,'command'),plans:n=>plural(n,'plan')};

// select: nothing (overview), "kind:<section>", a file to open, or a memory folder (its notes are shown)
let setupCwd=''; // the folder of the session you came from, so its project files are listed too
async function openSetup(select){
  const cwd=cur?session.cwd||'':pageShown('setup')||location.hash==='#setup'?setupCwd:''; // Back/Forward to it keeps the foldersetupCwd=cwd;
  showPage('setup','Claude setup');
  let groups;try{groups=await getJSON('/api/config?cwd='+encodeURIComponent(cwd))}catch(e){$('pview').innerHTML=`<p class="note err">Couldn't load your Claude files: ${esc(e.message)}</p>`;return}
  USER_SETTINGS=groups.find(g=>g.kind==='settings')?.items[0]?.path||'';
  P=Object.fromEntries(groups.map(g=>[g.kind,g.items.map(i=>({...i,kind:g.kind}))]));
  const shown=SECTIONS.filter(([k])=>['overview','settings','instructions','folder'].includes(k)||files(k).length);
  $('pfiles').innerHTML=shown.map(([k,title])=>`<button class="k-${k}" data-act="psec" data-sec="${k}"><span>${esc(title)}</span>${countText[k]?`<span class="count">${files(k).length}</span>`:''}</button>`).join('');
  const all=Object.values(P).flat(),file=all.find(f=>f.path===select&&f.exists);
  if(select?.startsWith('kind:'))showSection(select.slice(5));
  else if(file)openPFile(file.path);
  else if(select&&all.some(f=>under(f.path,select)))showSection('memory',select); // a memory folder
  else showSection('overview');
}
function markSection(k){psec=k;document.querySelectorAll('#pfiles button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.sec===k)));const p=$('setup');p.className=p.className.replace(/\s*\bk-\S+/g,'')+' k-'+k}
const sectionHead=k=>`<header class="vtop"><h3>${esc(SEC[k].title)}</h3><p>${esc(SEC[k].help)}</p></header>`;
// A list of files as readable rows: title and one-line description, grouped (by folder, or yours / this project)
function rowsHtml(items,groupOf,openGroup){
  const groups=new Map();for(const i of items){const g=groupOf(i);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(i)}
  const row=i=>`<li><button class="prow-btn" data-act="pfile" data-path="${esc(i.path)}"><span class="t">${esc(i.label==='MEMORY.md'?'Index (MEMORY.md)':itemTitle(i))}</span>${i.desc||i.label==='MEMORY.md'?`<span class="d">${esc(i.label==='MEMORY.md'?'Loaded at the start of every session in this folder':i.desc)}</span>`:''}</button></li>`;
  if(groups.size===1&&!openGroup)return `<ul class="plist">${items.map(row).join('')}</ul>`;
  let first=true;
  return [...groups].map(([g,list])=>{const open=openGroup?g===openGroup:first;first=false;
    return `<details class="fold-card pgroup"${open?' open':''} data-group="${esc(g)}"><summary><span class="chev"></span><span class="g">${esc(g==='~'?'Home (~)':g)}</span><span class="count">${list.length}</span></summary><ul class="plist">${list.map(row).join('')}</ul></details>`}).join('');
}
async function showSection(k,openFolder){
  if(!SEC[k])k='overview';markSection(k);const seq=++pseq,v=$('pview');v.scrollTop=0;
  if(k==='overview'){
    v.innerHTML=sectionHead('overview')+`<div class="pcards">${SECTIONS.filter(([s])=>s!=='overview'&&(s==='folder'||files(s).length||s==='settings'||s==='instructions')).map(([s,title,help])=>{
      const n=files(s).length,folders=new Set(files(s).map(i=>i.sub)).size;
      const what=s==='folder'?'Sizes and what each part is for':s==='memory'?`${plural(n,'note')} in ${plural(folders,'folder')}`:n?countText[s](n):'None yet';
      return `<button class="pcard k-${s}" data-act="psec" data-sec="${s}"><span class="t">${esc(title)}</span><span class="n">${esc(what)}</span><span class="d">${esc(help)}</span></button>`}).join('')}</div>`;
    return;
  }
  if(k==='folder'){
    v.innerHTML=sectionHead(k)+'<div class="vbody"><p class="note">Loading…</p></div>';
    let r;try{r=await getJSON('/api/claude-dir')}catch(e){v.querySelector('.vbody').innerHTML=`<p class="note err">${esc(e.message)}</p>`;return}
    if(seq!==pseq)return;
    v.querySelector('.vbody').innerHTML=`<table class="stable fmap"><thead><tr><th>Name</th><th>What it is</th><th>Size</th><th>Files</th></tr></thead><tbody>`
      +r.entries.map(e=>`<tr><td><code>${esc(e.name)}${e.dir?'/':''}</code></td><td class="desc">${esc(DIR_DOCS[e.name]||'Used by Claude Code.')}</td><td>${kb(e.size)}</td><td>${e.dir?e.files:''}</td></tr>`).join('')
      +(r.extra?`<tr><td><code>${esc(r.extra.name)}</code></td><td class="desc">Outside this folder: your account, MCP servers, which folders you trusted, and /config choices.</td><td>${kb(r.extra.size)}</td><td></td></tr>`:'')+'</tbody></table>';
    return;
  }
  // Settings and instructions: usually just one or two files, so open the first straight away (tabs switch between them)
  if(k==='settings'||k==='instructions'){
    const list=files(k);
    if(list.length)return openPFile(list[0].path);
    v.innerHTML=sectionHead(k)+`<div class="vbody"><p class="note">${k==='settings'?'You have no settings file yet, so Claude Code uses its defaults.':'You have no CLAUDE.md yet.'}</p></div>`;
    return;
  }
  const list=files(k);
  v.innerHTML=sectionHead(k)+`<div class="vbody">${list.length?rowsHtml(list,i=>i.sub||'',k==='memory'&&openFolder?tilde(folderOfMemory(openFolder,list)):null):'<p class="note">Nothing here yet.</p>'}</div>`;
  if(openFolder)v.querySelector('.pgroup[open]')?.scrollIntoView({block:'nearest'}); // came from one folder's memory button
}
// The folder heading a memory directory is listed under
const folderOfMemory=(dir,list)=>{const i=list.find(f=>under(f.path,dir));return i?.sub||''};
// One file: a way back (or tabs, for settings and instructions), its name and path, then the content
async function openPFile(p){
  const f=Object.values(P).flat().find(x=>x.path===p);if(!f)return;
  markSection(f.kind);const seq=++pseq;praw=false;
  pcurFile={f,content:null};drawPFile();
  let r;try{r=await getJSON('/api/file?path='+encodeURIComponent(p))}
  catch(e){if(seq===pseq)$('pview').querySelector('.vbody').innerHTML=`<p class="note err">Couldn't open this file: ${esc(e.message)}</p>`;return}
  if(seq!==pseq)return; // you picked another file meanwhile
  pcurFile={f,content:r.content,missing:r.missing};drawPFile();
}
function drawPFile(){
  const{f,content,missing}=pcurFile,k=f.kind,p=f.path,isJson=p.endsWith('.json');
  const tabbed=k==='settings'||k==='instructions',tabs=files(k);
  const top=tabbed?sectionHead(k)+(tabs.length>1?`<div class="seg ptabs" role="group" aria-label="Which file">${tabs.map(t=>`<button data-act="pfile" data-path="${esc(t.path)}" aria-pressed="${t.path===p}">${esc(t.label)}</button>`).join('')}</div>`:'')
    :`<header class="vtop"><button class="link pback" data-act="psec" data-sec="${k}">← ${esc(SEC[k].title)}</button><h3>${esc(f.label==='MEMORY.md'?'Index (MEMORY.md)':itemTitle(f))}</h3>${f.desc?`<p>${esc(f.desc)}</p>`:''}</header>`;
  const pathLine=`<div class="ppath"><code title="${esc(p)}">${esc(tilde(p))}</code>${copyBtn(p,'Copy path')}${isJson&&content?.trim()?`<button class="btn small" data-act="raw">${praw?'Show explained':'Show raw file'}</button>`:''}</div>`;
  let body;
  if(content==null&&!missing)body='<p class="note">Loading…</p>';
  else if(missing)body='<p class="note">This file doesn\'t exist yet.</p>';
  else if(!content.trim())body='<p class="note">This file is empty.</p>';
  else if(isJson&&!praw){let obj;try{obj=JSON.parse(content);body=settingsHtml(obj,p)}catch(e){body=`<p class="note err">This file isn't valid JSON (${esc(e.message)}), so Claude Code ignores it.</p><pre class="pre">${esc(content)}</pre>`}}
  else if(isJson&&praw){let shown=content,hid=false;try{const o=JSON.parse(content);if(o&&o.env&&typeof o.env==='object'){for(const k in o.env)o.env[k]='••••';shown=JSON.stringify(o,null,2);hid=true}}catch{}
    body=`${hid?'<p class="note">Values in <code>env</code> are hidden here too, since they can be secrets.</p>':''}<pre class="pre filebox" data-hl="json">${esc(shown)}</pre>`}
  else body=p.endsWith('.md')?`<div class="md filebox">${md(content.replace(/^---\n[\s\S]*?\n---\n/,m=>'```yaml\n'+m.slice(4,-5)+'\n```\n'))}</div>`:`<pre class="pre filebox"${hlAttr(langOf(p))}>${esc(content)}</pre>`;
  const v=$('pview');v.innerHTML=top+pathLine+`<div class="vbody">${body}</div>`;
}
// Settings explained: every setting in the file with what it does and its value, then common ones you could add
function settingsHtml(obj,p){
  const NEST=new Set(['permissions','sandbox','attribution','worktree']);
  const rows=[];
  for(const[k,v]of Object.entries(obj)){
    if(NEST.has(k)&&v&&typeof v==='object'&&!Array.isArray(v))for(const[sk,sv]of Object.entries(v))rows.push([`${k}.${sk}`,sv]);
    else rows.push([k,v]);
  }
  const scope=scopeOf(p);
  const body=rows.map(([k,v])=>{const d=S_DOCS[k];
    return `<tr><td><code>${esc(k)}</code></td><td class="desc">${d?esc(d[0]):'<span class="muted">Not in the documented settings (it may be new, internal or misspelled).</span>'}${d?.[1]?`<span class="vals">Options: ${esc(d[1])}</span>`:''}</td><td>${fmtVal(k,v)}</td></tr>`}).join('');
  const have=new Set(rows.map(r=>r[0]));
  // The common ones first, then every other documented setting that isn't set (sub-keys like permissions.ask stay
  // under their parent)
  const sug=SUGGEST.filter(k=>!have.has(k)),more=Object.keys(S_DOCS).filter(k=>!have.has(k)&&!SUGGEST.includes(k)&&!k.includes('.')&&!/^Old form/.test(S_DOCS[k][0])).sort();
  const sRows=list=>list.map(k=>`<tr><td><code>${esc(k)}</code></td><td class="desc">${esc(S_DOCS[k]?.[0]||'')}${S_DOCS[k]?.[1]?`<span class="vals">Options: ${esc(S_DOCS[k][1])}</span>`:''}</td></tr>`).join('');
  return (scope?`<p class="scope">${esc(scope)}</p>`:'')
    +(rows.length?`<table class="stable"><thead><tr><th>Setting</th><th>What it does</th><th>Value</th></tr></thead><tbody>${body}</tbody></table>`:'<p class="note">No settings in this file yet.</p>')
    // Folded by default: useful when you look for something, noise when you don't
    +(sug.length||more.length?`<details class="fold-card vsec"><summary><span class="chev"></span>Settings you could add <span class="count">${sug.length+more.length}</span></summary>
      <p>Not set in this file. Add them with your editor, or ask Claude to change its own settings. The list is as of ${esc(S_DOCS_AS_OF)}; newer versions may have more. Settings only an administrator can set are left out.</p>
      <table class="stable"><tbody>${sRows(sug)}</tbody></table>
      ${more.length?`<h4 class="more-h">More settings</h4><table class="stable"><tbody>${sRows(more)}</tbody></table>`:''}</details>`:'');
}
function fmtVal(k,v){
  if(typeof v==='boolean')return `<span class="chip ${v?'on':'off'}">${v?'On':'Off'}</span>`;
  if(v==null)return '<span class="muted">empty</span>';
  if(typeof v!=='object')return `<code class="chip">${esc(v)}</code>`;
  if(Array.isArray(v))return v.length?v.map(x=>`<code class="chip">${esc(typeof x==='string'?x:JSON.stringify(x))}</code>`).join(''):'<span class="muted">none</span>';
  if(k==='env')return Object.keys(v).map(n=>`<div><code>${esc(n)}</code> = <span class="secret" data-v="${esc(v[n])}">••••</span><button class="link reveal" data-act="reveal">show</button></div>`).join(''); // values may be secrets
  // Plugins as one compact list: switched-on ones first; the marketplace they come from is in the tooltip
  if(k==='enabledPlugins')return Object.entries(v).sort((a,b)=>b[1]-a[1]).map(([n,on])=>`<span class="chip ${on?'on':'off'}" title="${esc(n)} · ${on?'on':'off'}">${on?'':'off: '}${esc(n.split('@')[0])}</span>`).join('');
  if(k==='hooks')return Object.entries(v).map(([ev,list])=>`<div><code class="chip">${esc(ev)}</code> ${plural(Array.isArray(list)?list.reduce((a,x)=>a+(x?.hooks?.length||1),0):1,'command')}</div>`).join('')+`<details><summary class="muted" style="font-size:var(--fs-xs)">Show commands</summary><pre style="font-size:var(--fs-2xs);white-space:pre-wrap">${esc(JSON.stringify(v,null,2))}</pre></details>`;
  if(k==='modelSettings')return Object.entries(v).map(([m,o])=>`<div>${esc(modelName(m)||m)}: ${Object.entries(o||{}).map(([a,b])=>`<code class="chip">${esc(a)} ${esc(b)}</code>`).join('')}</div>`).join('');
  return `<pre style="margin:0;font-size:var(--fs-2xs);white-space:pre-wrap">${esc(JSON.stringify(v,null,2))}</pre>`;
}

