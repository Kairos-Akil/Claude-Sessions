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
};
// Common settings worth knowing about, shown under "Settings you could add" when they're not set yet
const SUGGEST=['model','effortLevel','permissions.defaultMode','permissions.allow','alwaysThinkingEnabled','outputStyle','language','cleanupPeriodDays','autoCompactEnabled','autoMemoryEnabled','showTurnDuration','viewMode','statusLine','theme','attribution','respectGitignore','fileCheckpointingEnabled','prefersReducedMotion','timeFormat'];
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
const HELP={settings:'Claude Code settings: permissions, hooks, model and more. Each row below says what a setting does.',
  instructions:'Instructions Claude reads at the start of every session in this scope.',
  memory:'Notes Claude saved about this folder. MEMORY.md is the index Claude loads each session; each other file holds one fact.',
  skills:'A skill is a set of instructions Claude loads when a task matches its description.',
  agents:'Subagent definitions: specialised helpers Claude can hand work to.',
  commands:'Your own slash commands. Typing the name in Claude Code runs the prompt in the file.',
  plans:'Plans Claude wrote in plan mode, newest first.',
  folder:'What Claude Code keeps on your computer, and what each part is for.'};
const SCOPES=[[/\/\.claude\/settings\.json$/,p=>p.startsWith(HOME_PREFIX+'/.claude/')?'Your settings: they apply to you in every project. Project settings and local settings override them.':'Shared project settings: they apply to everyone working in this folder (commit it to git to share). Your local settings override them.'],
  [/settings\.local\.json$/,()=>'Your local settings for this project only. They override shared project settings and your own settings.']];
let HOME_PREFIX='';
let pfiles=[],pseq=0,praw=false,pcurFile=null;

async function openSetup(select){
  const cwd=cur?session.cwd||'':'';
  let groups;try{groups=await getJSON('/api/config?cwd='+encodeURIComponent(cwd))}catch(e){alert(`Couldn't load your Claude files: ${e.message}`);return}
  HOME_PREFIX=(groups[0]?.items[0]?.path||'').replace(/\/\.claude\/settings\.json$/,'');
  pfiles=[{kind:'folder',label:'Claude folder',path:'folder:',exists:true},...groups.flatMap(g=>g.items.map(i=>({...i,kind:g.kind})))];
  $('pfiles').innerHTML=`<h3 class="k-folder">Overview</h3><button class="k-folder" data-act="file" data-path="folder:">What's in ~/.claude</button>`+groups.map(g=>{let sub='';
    return `<h3 class="k-${g.kind}">${esc(g.title)}</h3>`
      +(g.items.length?'':`<p class="none">${g.kind==='memory'?'No memory saved yet':'None yet'}</p>`)
      +g.items.map(i=>(i.sub&&i.sub!==sub?`<h4>${esc(sub=i.sub)}</h4>`:'')
        +`<button class="k-${g.kind}${i.exists?'':' missing'}" data-act="file" data-path="${esc(i.path)}">${esc(i.label)}${i.exists?'':' (not created)'}</button>`).join('');
  }).join('');
  if(!$('setup').open)$('setup').showModal();
  let target;
  if(select?.startsWith('kind:'))target=pfiles.find(f=>f.kind===select.slice(5)&&f.exists)||pfiles.find(f=>f.kind===select.slice(5));
  else{const inDir=f=>select&&f.path.startsWith(select+'/');
    target=pfiles.find(f=>f.path===select)||pfiles.find(f=>inDir(f)&&f.path.endsWith('/MEMORY.md'))||pfiles.find(inDir)}
  pickFile((target||pfiles.find(f=>f.kind==='settings')||pfiles[0]).path);
}
async function pickFile(p){
  const f=pfiles.find(x=>x.path===p);if(!f)return;const seq=++pseq;praw=false;
  document.querySelectorAll('#pfiles button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.path===p)));
  const pn=$('setup');pn.className='';pn.classList.add('k-'+f.kind);
  $('vkind').textContent=f.kind==='folder'?'folder':f.kind;$('vpath').textContent=f.kind==='folder'?'~/.claude':tilde(p);$('vcopy').dataset.copy=f.kind==='folder'?HOME_PREFIX+'/.claude':p;
  $('vhelp').textContent=HELP[f.kind]||'';$('vbody').innerHTML='<p class="note">Loading…</p>';$('vraw').classList.add('hidden');
  if(f.kind==='folder'){
    let r;try{r=await getJSON('/api/claude-dir')}catch(e){$('vbody').innerHTML=`<p class="note err">${esc(e.message)}</p>`;return}
    if(seq!==pseq)return;
    $('vbody').innerHTML=`<table class="stable fmap"><thead><tr><th>Name</th><th>What it is</th><th>Size</th><th>Files</th></tr></thead><tbody>`
      +r.entries.map(e=>`<tr><td><code>${esc(e.name)}${e.dir?'/':''}</code></td><td class="desc">${esc(DIR_DOCS[e.name]||'Used by Claude Code.')}</td><td>${kb(e.size)}</td><td>${e.dir?e.files:''}</td></tr>`).join('')
      +(r.extra?`<tr><td><code>${esc(r.extra.name)}</code></td><td class="desc">Outside this folder: your account, MCP servers, which folders you trusted, and /config choices.</td><td>${kb(r.extra.size)}</td><td></td></tr>`:'')+'</tbody></table>';
    return;
  }
  let r;try{r=await getJSON('/api/file?path='+encodeURIComponent(p))}
  catch(e){if(seq===pseq)$('vbody').innerHTML=`<p class="note err">Couldn't open this file: ${esc(e.message)}</p>`;return}
  if(seq!==pseq)return; // you picked another file meanwhile
  pcurFile={f,content:r.content,missing:r.missing};showFile();
}
function showFile(){
  const{f,content,missing}=pcurFile,p=f.path,isJson=p.endsWith('.json');
  $('vraw').classList.toggle('hidden',!isJson||missing||!content.trim());$('vraw').textContent=praw?'Show explained':'Show raw file';
  if(missing){$('vbody').innerHTML=(isJson?settingsHtml({},p):'')+'<p class="note">This file doesn\'t exist yet.</p>';return}
  if(!content.trim()){$('vbody').innerHTML='<p class="note">This file is empty.</p>';return}
  if(isJson&&!praw){let obj;try{obj=JSON.parse(content)}catch(e){$('vbody').innerHTML=`<p class="note err">This file isn't valid JSON (${esc(e.message)}), so Claude Code ignores it.</p><pre>${esc(content)}</pre>`;return}
    $('vbody').innerHTML=settingsHtml(obj,p);return}
  $('vbody').innerHTML=p.endsWith('.md')?`<div class="md">${md(content.replace(/^---\n[\s\S]*?\n---\n/,m=>'```yaml\n'+m.slice(4,-5)+'\n```\n'))}</div>`:`<pre>${esc(content)}</pre>`;
}
// Settings explained: every setting in the file with what it does and its value, then common ones you could add
function settingsHtml(obj,p){
  const NEST=new Set(['permissions','sandbox','attribution','worktree']);
  const rows=[];
  for(const[k,v]of Object.entries(obj)){
    if(NEST.has(k)&&v&&typeof v==='object'&&!Array.isArray(v))for(const[sk,sv]of Object.entries(v))rows.push([`${k}.${sk}`,sv]);
    else rows.push([k,v]);
  }
  const scope=SCOPES.find(([re])=>re.test(p))?.[1](p);
  const body=rows.map(([k,v])=>{const d=S_DOCS[k];
    return `<tr><td><code>${esc(k)}</code></td><td class="desc">${d?esc(d[0]):'<span class="muted">Not in the documented settings (it may be new, internal or misspelled).</span>'}${d?.[1]?`<span class="vals">Options: ${esc(d[1])}</span>`:''}</td><td>${fmtVal(k,v)}</td></tr>`}).join('');
  const have=new Set(rows.map(r=>r[0]));
  const sug=SUGGEST.filter(k=>!have.has(k));
  return (scope?`<div class="scope">${esc(scope)}</div>`:'')
    +(rows.length?`<table class="stable"><thead><tr><th>Setting</th><th>What it does</th><th>Value</th></tr></thead><tbody>${body}</tbody></table>`:'<p class="note">No settings in this file yet.</p>')
    +`<div class="vsec"><h3>Settings you could add</h3><p>Not set in this file. Add them with your editor, or ask Claude to change its own settings.</p>
      <table class="stable"><tbody>${sug.map(k=>`<tr><td><code>${esc(k)}</code></td><td class="desc">${esc(S_DOCS[k]?.[0]||'')}${S_DOCS[k]?.[1]?`<span class="vals">Options: ${esc(S_DOCS[k][1])}</span>`:''}</td></tr>`).join('')}</tbody></table></div>`;
}
function fmtVal(k,v){
  if(typeof v==='boolean')return `<span class="chip ${v?'on':'off'}">${v?'On':'Off'}</span>`;
  if(v==null)return '<span class="muted">empty</span>';
  if(typeof v!=='object')return `<code class="chip">${esc(v)}</code>`;
  if(Array.isArray(v))return v.length?v.map(x=>`<code class="chip">${esc(typeof x==='string'?x:JSON.stringify(x))}</code>`).join(''):'<span class="muted">none</span>';
  if(k==='env')return Object.keys(v).map(n=>`<div><code>${esc(n)}</code> = <span class="secret" data-v="${esc(v[n])}">••••</span><button class="reveal" data-act="reveal">show</button></div>`).join(''); // values may be secrets
  if(k==='enabledPlugins')return Object.entries(v).map(([n,on])=>`<div><span class="chip ${on?'on':'off'}">${on?'On':'Off'}</span> ${esc(n.split('@')[0])}<span class="muted" style="font-size:.72rem"> @${esc(n.split('@')[1]||'')}</span></div>`).join('');
  if(k==='hooks')return Object.entries(v).map(([ev,list])=>`<div><code class="chip">${esc(ev)}</code> ${plural(Array.isArray(list)?list.reduce((a,x)=>a+(x?.hooks?.length||1),0):1,'command')}</div>`).join('')+`<details><summary class="muted" style="font-size:.75rem">Show commands</summary><pre style="font-size:.72rem;white-space:pre-wrap">${esc(JSON.stringify(v,null,2))}</pre></details>`;
  if(k==='modelSettings')return Object.entries(v).map(([m,o])=>`<div>${esc(modelName(m)||m)}: ${Object.entries(o||{}).map(([a,b])=>`<code class="chip">${esc(a)} ${esc(b)}</code>`).join('')}</div>`).join('');
  return `<pre style="margin:0;font-size:.72rem;white-space:pre-wrap">${esc(JSON.stringify(v,null,2))}</pre>`;
}

