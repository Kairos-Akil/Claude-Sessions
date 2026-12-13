/* ---------- Basics ---------- */
// Every API call carries this page's token; the server refuses requests without it
const TOKEN=document.querySelector('meta[name=token]')?.content||'';
// The server sends its version with every answer. An older server (still running from before an update) lacks
// the newest features, so say so plainly instead of failing with "Not found".
const UI_VERSION='6';
async function getJSON(url){const r=await fetch(url,{headers:{'X-Token':TOKEN}});
  if(r.headers.get('X-UI-Version')!==UI_VERSION)staleServer();
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||`Server answered ${r.status}`);return j}
function staleServer(){
  if(document.getElementById('stale'))return;
  const d=document.createElement('div');d.id='stale';d.setAttribute('role','alert');
  d.innerHTML='This page was updated, but the server behind it is still the old version, so some parts won\'t work. Restart it by running <code>./startServer.sh</code> again (in the claude-ui folder).';
  document.body.prepend(d);
}
const $=id=>document.getElementById(id);
const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shq=s=>`'${String(s).replace(/'/g,`'\\''`)}'`; // quote for pasting into a shell
const tilde=p=>String(p??'').replace(/^\/home\/[^/]+/,'~');
const ID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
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
const kb=n=>n<1e3?n+' B':n<1e6?Math.round(n/1e3)+' KB':n<1e9?(n/1e6).toFixed(1)+' MB':(n/1e9).toFixed(2)+' GB';
const tok=n=>n<1e3?String(n):n<1e6?(n/1e3).toFixed(n<1e4?1:0)+'k':(n/1e6).toFixed(2)+'M';
// claude-opus-5-5 → Opus 5.5, claude-sonnet-4-20250514 → Sonnet 4
const modelName=m=>{const r=/^claude-([a-z]+)-(\d+)(?:-(\d{1,2})(?!\d))?/.exec(m||'');return r?r[1][0].toUpperCase()+r[1].slice(1)+' '+r[2]+(r[3]?'.'+r[3]:''):m||''};

// Folders: each gets a stable hue from its path, so a project keeps its colour everywhere
const hue=p=>{let h=0;for(const c of String(p))h=(h*31+c.charCodeAt(0))%360;return h};
const folderOf=s=>s.cwd||s.project;
const baseName=p=>{const t=tilde(p);return t==='~'?'Home':t.split('/').filter(Boolean).pop()||t};
const LIVE_MS=90e3; // a session file written to this recently is probably open in a terminal
const isLive=s=>Date.now()-s.mtime<LIVE_MS;
function tally(n){const cap=40;return `<span class="tally" aria-hidden="true">${'<i></i>'.repeat(Math.min(n,cap))}${n>cap?`<i class="more">+${n-cap}</i>`:''}</span>`}
const ICON_TERM='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m3 5 3 3-3 3M8 11h5"/></svg>';
const ICON_MEM='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 2.5h8v11l-4-2.7-4 2.7z"/></svg>';
const resumeCmd=s=>s.cwd?`cd ${shq(s.cwd)} && claude --resume ${s.id}`:`claude --resume ${s.id}`;
const copyBtn=(t,label='Copy')=>`<button class="btn small" data-act="copy" data-copy="${esc(t)}">${label}</button>`;

