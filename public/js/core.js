/* ---------- Basics ---------- */
// The server sends its version with every answer. An older server (still running from before an update) lacks
// the newest features, so say so plainly instead of failing with "Not found".
const UI_VERSION='13';
// The Claude Code version this page was last checked against (prices, settings list, turn words). Keep it the same as
// BUILT_FOR in server/claude-version.cjs.
const CLAUDE_CODE='2.1.322';
// Every API call carries the key (see KEY below); without it the server refuses, and the page explains how to open it
async function getJSON(url,ms=0){const r=await fetch(url,{headers:{'X-Key':KEY},signal:ms?AbortSignal.timeout(ms):undefined}); // ms: give up after that long
  if(r.headers.get('X-UI-Version')!==UI_VERSION)staleServer();
  if(r.status===401)needKey();
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||`Server answered ${r.status}`);return j}
function staleServer(){
  if(document.getElementById('stale'))return;
  const d=document.createElement('div');d.id='stale';d.setAttribute('role','alert');
  d.innerHTML='This page was updated, but the server behind it is still the old version, so some parts won\'t work. Restart it: run the start script again (<code>startServer.sh</code>, or <code>startServer.cmd</code> on Windows).';
  document.body.prepend(d);
}
function needKey(){
  if(document.getElementById('stale'))return;
  const d=document.createElement('div');d.id='stale';d.setAttribute('role','alert');
  d.innerHTML='Open Claude Sessions with its start script (<code>startServer.sh</code>, or <code>startServer.cmd</code> on Windows) or the app menu. It hands this page a key, so only you can read your sessions, not other users of this computer.';
  document.body.prepend(d);
}
const $=id=>document.getElementById(id);
const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shq=s=>`'${String(s).replace(/'/g,`'\\''`)}'`; // quote for pasting into a shell
// Your home folder, from the server, so paths show as ~/… on any system (/home/you, /Users/you, /var/home/you, …)
const HOME_DIR=document.querySelector('meta[name=home]')?.content||'';
// Paths can come from Windows (C:\Users\…) as well as Linux and macOS (/home/…): these helpers accept either slash
const WIN=/^[A-Za-z]:[\\/]/.test(HOME_DIR);
const pathParts=p=>String(p??'').split(/[\\/]/).filter(Boolean);
const under=(p,dir)=>p.startsWith(dir+'/')||p.startsWith(dir+'\\'); // p is inside the folder dir
const tilde=p=>{p=String(p??'');return HOME_DIR&&(p===HOME_DIR||under(p,HOME_DIR))?'~'+p.slice(HOME_DIR.length):p};
const ID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
// The key that shows the server this page was opened by you. The start script and the app menu put it in the address once
// (#key=…, never sent to any server); it's kept in this page's own storage and removed from the address right away.
const KEY=(()=>{const m=/^#key=([0-9a-f]{48})$/.exec(location.hash);if(m){store.set('key',m[1]);history.replaceState(null,'',location.pathname+location.search)}return store.get('key')||''})();
// A key handed over to a page that is already open (only the #… part changed): reload, so everything starts with it
window.addEventListener('hashchange',()=>{if(/^#key=[0-9a-f]{48}$/.test(location.hash))location.reload()});
const smooth=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';
const narrow=()=>matchMedia('(max-width:860px)').matches;
const wide=()=>matchMedia('(min-width:1241px)').matches;

// Text size: the root font size; every size on the page is in rem, so everything scales together
const SIZES={small:15,medium:16,large:17.5};
function setSize(k){if(!SIZES[k])k='medium';document.documentElement.style.fontSize=SIZES[k]+'px';store.set('size',k)}
setSize(store.get('size'));

const DAY=864e5;
const plural=(n,w)=>`${n} ${n===1?w:/[^aeiou]y$/.test(w)?w.slice(0,-1)+'ies':w+'s'}`; // reply → replies, entry → entries
const ago=t=>{const s=(Date.now()-t)/1000;return s<60?'just now':s<3600?Math.floor(s/60)+' min ago':s<86400?Math.floor(s/3600)+' h ago':s<604800?plural(Math.floor(s/86400),'day')+' ago':new Date(t).toLocaleDateString()};
const dur=ms=>{const s=Math.max(0,Math.round(ms/1000));if(s<60)return s+'s';const m=Math.floor(s/60);
  if(m<60)return `${m}m ${String(s%60).padStart(2,'0')}s`;const h=Math.floor(m/60);return h<24?`${h}h ${m%60}m`:`${Math.floor(h/24)}d ${h%24}h`};
const clock=t=>new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
const midnight=()=>{const n=new Date();return new Date(n.getFullYear(),n.getMonth(),n.getDate()).getTime()};
const when=t=>t>=midnight()?'today '+clock(t):t>=midnight()-DAY?'yesterday '+clock(t):new Date(t).toLocaleDateString([],{day:'numeric',month:'short'})+' '+clock(t);
// Short time for the tree: 14:32 today, "Tue" this week, "3 Dec" this year, else with the year
function stamp(t){const d=new Date(t);if(t>=midnight())return clock(t);if(t>=midnight()-6*DAY)return d.toLocaleDateString([],{weekday:'short'});
  return d.toLocaleDateString([],d.getFullYear()===new Date().getFullYear()?{day:'numeric',month:'short'}:{day:'numeric',month:'short',year:'numeric'})}
// Numbers use your locale's decimal mark, like the dates do (12,3k in German, 12.3k in English)
const num=(x,d)=>x.toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});
const kb=n=>n<1e3?n+' B':n<1e6?num(n/1e3,0)+' KB':n<1e9?num(n/1e6,1)+' MB':num(n/1e9,2)+' GB';
const tok=n=>n<1e3?String(Math.round(n)):n<1e6?num(n/1e3,n<1e4?1:0)+'k':n<1e9?num(n/1e6,2)+'M':num(n/1e9,2)+'B';
// claude-opus-5-5 → Opus 5.5, claude-sonnet-4-20250514 → Sonnet 4, older claude-3-5-sonnet-… → Sonnet 3.5;
// cloud provider prefixes (us.anthropic.…, anthropic.…) are dropped
const modelName=m=>{const id=String(m||'').replace(/^([a-z]{2}\.)?anthropic\./,'');const cap=w=>w[0].toUpperCase()+w.slice(1);
  let r=/^claude-([a-z]+)-(\d+)(?:-(\d{1,2})(?!\d))?/.exec(id);if(r)return cap(r[1])+' '+r[2]+(r[3]?'.'+r[3]:'');
  r=/^claude-(\d+)(?:-(\d{1,2})(?!\d))?-([a-z]+)/.exec(id);if(r)return cap(r[3])+' '+r[1]+(r[2]?'.'+r[2]:'');return m||''};

// Folders: each gets a stable hue from its path, so a project keeps its colour everywhere
const hue=p=>{let h=0;for(const c of String(p))h=(h*31+c.charCodeAt(0))%360;return h};
const folderOf=s=>s.cwd||s.project;
const baseName=p=>{const t=tilde(p);return t==='~'?'Home':pathParts(t).pop()||t};
const LIVE_MS=90e3; // a session file written to this recently is probably open in a terminal
const isLive=s=>Date.now()-s.mtime<LIVE_MS;
// What the green dot means: Claude is busy right now. proc: what a running Claude Code says it's doing (busy, idle or
// waiting); without it (an older Claude Code, or the terminal is closed), a recently written file counts as busy.
const isWorking=s=>(s.proc?s.proc==='busy':isLive(s))&&(s.state==='working'||s.state==='tool');
function tally(n){const cap=40;return `<span class="tally" aria-hidden="true">${'<i></i>'.repeat(Math.min(n,cap))}${n>cap?`<i class="more">+${n-cap}</i>`:''}</span>`}
const ICON_TERM='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m3 5 3 3-3 3M8 11h5"/></svg>';
const ICON_MEM='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 2.5h8v11l-4-2.7-4 2.7z"/></svg>';
// The command to continue a session in the terminal. Windows terminals (PowerShell) quote with '' and chain with ;
const psq=s=>`'${String(s).replace(/'/g,"''")}'`;
const resumeCmd=s=>!s.cwd?`claude --resume ${s.id}`:WIN?`cd ${psq(s.cwd)}; claude --resume ${s.id}`:`cd ${shq(s.cwd)} && claude --resume ${s.id}`;
const copyBtn=(t,label='Copy')=>`<button class="btn small" data-act="copy" data-copy="${esc(t)}">${label}</button>`;

