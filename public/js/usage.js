/* ---------- Usage ---------- */
// Added up from every session file: your messages, and how many tokens Claude wrote and read, per day, hour, project and model.
let usageData=null,usageAt=0,usagePeriod=store.get('usagePeriod')||'30';
async function showUsage(){
  cur=null;view++;showView('usage');document.title='Usage · Claude Sessions';renderTree();
  if(!usageData)$('usage').innerHTML='<div class="home-in"><p class="note">Adding up your usage…</p></div>';
  await loadUsage();
}
async function loadUsage(minMs=0){
  const t0=Date.now();
  try{usageData=await getJSON('/api/usage');usageAt=Date.now();if(Date.now()-t0<minMs)await new Promise(r=>setTimeout(r,minMs-(Date.now()-t0)))}
  catch(e){$('usage').innerHTML=`<div class="home-in"><p class="note err">Couldn't load your usage: ${esc(e.message)}</p></div>`;return}
  if(!$('usage').classList.contains('hidden'))renderUsage();
}
function renderUsage(){
  const U=usageData,P=usagePeriod,today=midnight(),key=t=>{const d=new Date(t);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
  const first=Object.keys(U.days).sort()[0],firstT=first?new Date(first+'T00:00').getTime():today;
  const nDays=P==='all'?Math.max(1,Math.round((today-firstT)/DAY)+1):+P,now=new Date(today);
  // Calendar days, not 24-hour steps: around a clock change a day is 23 or 25 hours long, and fixed steps would skip one
  const dayList=[];for(let i=nDays-1;i>=0;i--){const t=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i).getTime();dayList.push({t,k:key(t)})}
  const start=dayList[0].t;
  const inRange=new Set(dayList.map(d=>d.k)),E={prompts:0,out:0,read:0,replies:0,h:Array(24).fill(0),m:{}};
  const sum=(a,b)=>{a.prompts+=b.prompts||0;a.out+=b.out||0;a.read+=b.read||0;a.replies+=b.replies||0;b.h?.forEach((n,i)=>a.h[i]+=n);for(const[m,n]of Object.entries(b.m||{}))a.m[m]=(a.m[m]||0)+n;return a};
  const total=dayList.reduce((a,d)=>sum(a,U.days[d.k]||{}),structuredClone(E));
  // Long periods are shown per week so the bars stay readable
  const weekly=nDays>92,buckets=[];
  for(const d of dayList){const b=U.days[d.k]||{};
    if(weekly&&buckets.length&&new Date(d.t).getDay()!==1){sum(buckets.at(-1),b);buckets.at(-1).end=d.t}
    else buckets.push(Object.assign(sum(structuredClone(E),b),{t:d.t,end:d.t}))}
  const sessions=all.filter(s=>!s.auto&&!s.copyOf&&s.mtime>=start).length,label=P==='all'?'Since your first session':`In the last ${nDays} days`;
  const fmtDay=t=>new Date(t).toLocaleDateString([],{weekday:weekly?undefined:'short',day:'numeric',month:'short'});
  // Vertical bars with a hover tip per bar, plus a table for screen readers
  const vbars=(list,val,tip,labels,name)=>{const max=Math.max(1,...list.map(val));
    return `<div class="bars" role="img" aria-label="${esc(name)}"><span class="ymax">${max.toLocaleString()}</span>${list.map((b,i)=>`<div class="bar" data-tip="${esc(tip(b,i))}"><i style="height:${val(b)/max*100}%"></i></div>`).join('')}</div>
      <div class="xlab" aria-hidden="true">${labels.map(l=>`<span>${esc(l)}</span>`).join('')}</div>
      <div class="sr"><table><caption>${esc(name)}</caption>${list.map((b,i)=>`<tr><td>${esc(tip(b,i))}</td></tr>`).join('')}</table></div>`}; // the same numbers for screen readers (a table ignores the hiding styles itself, so it sits in a hidden box)
  // Horizontal bars for "which project / which model"; more than 8 rows fold into "Other"
  const hbars=(rows,unit)=>{rows=rows.filter(r=>r.v>0).sort((a,b)=>b.v-a.v);
    if(rows.length>8){const rest=rows.splice(7);rows.push({label:`Other (${rest.length})`,v:rest.reduce((a,r)=>a+r.v,0),extra:''})}
    const max=Math.max(1,...rows.map(r=>r.v));
    return rows.length?`<div class="hbars">${rows.map(r=>`<div class="hrow" data-tip="${esc(`${r.full||r.label}: ${r.v.toLocaleString()} ${unit}${r.extra?' · '+r.extra:''}`)}"><span class="lab">${r.h!=null?`<span class="sw" style="--h:${r.h}"></span>`:''}<span>${esc(r.label)}</span></span><span class="track"><i style="width:${r.v/max*100}%"></i></span><span class="val">${unit==='tokens'?tok(r.v):r.v.toLocaleString()}</span></div>`).join('')}</div>`:'<p class="note">Nothing in this period.</p>'};
  const projects=U.projects.map(p=>{let v=0,out=0;for(const[d,x]of Object.entries(p.days))if(inRange.has(d)){v+=x.prompts;out+=x.out}
    return{label:baseName(p.path),full:tilde(p.path),v,h:hue(p.path),extra:`Claude wrote ${tok(out)} tokens`}});
  const models=Object.entries(total.m).map(([m,v])=>({label:modelName(m)||m,v}));
  const xl=buckets.length>1?[fmtDay(buckets[0].t),fmtDay(buckets[Math.floor(buckets.length/2)].t),fmtDay(buckets.at(-1).t)]:[fmtDay(buckets[0].t)];
  $('usage').innerHTML=`<div class="home-in">
    <div class="u-top"><h1>Usage</h1>
      <div class="seg" role="group" aria-label="Period">${[['7','7 days'],['30','30 days'],['all','All time']].map(([k,l])=>`<button data-period="${k}" aria-pressed="${k===P}">${l}</button>`).join('')}</div>
      <button class="btn" data-act="usage-refresh"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.7h-2.7"/></svg>Refresh</button>
      <span class="u-upd">Updated ${esc(new Date(usageAt).toLocaleTimeString())}</span></div>
    <p class="usum">${label} you sent <b>${total.prompts.toLocaleString()}</b> message${total.prompts===1?'':'s'} in <b>${sessions}</b> session${sessions===1?'':'s'}. Claude replied <b>${total.replies.toLocaleString()}</b> times, wrote <b>${tok(total.out)}</b> tokens and read <b>${tok(total.read)}</b>.</p>
    <p class="unote">"Read" is so much bigger because Claude re-reads the whole conversation (from a cache) for every reply. Your plan's limits are not stored on your computer, so they can't be shown here.</p>
    <div class="ucard"><h2>Your messages ${weekly?'per week':'per day'}</h2><p>Hover a bar for that ${weekly?'week':'day'}'s numbers.</p>
      ${vbars(buckets,b=>b.prompts,b=>`${weekly?'Week of ':''}${fmtDay(b.t)}: ${plural(b.prompts,'message')} · Claude wrote ${tok(b.out)} tokens`,xl,`Your messages ${weekly?'per week':'per day'}`)}</div>
    <div class="ugrid">
      <div class="ucard"><h2>Time of day</h2><p>When you send messages.</p>
        ${vbars(total.h.map((n,h)=>({n,h})),b=>b.n,b=>`${String(b.h).padStart(2,'0')}:00–${String(b.h+1).padStart(2,'0')}:00: ${plural(b.n,'message')}`,['00:00','06:00','12:00','18:00','23:00'],'Your messages by hour of day')}</div>
      <div class="ucard"><h2>Models</h2><p>Tokens Claude wrote, per model.</p>${hbars(models,'tokens')}</div>
    </div>
    <div class="ucard"><h2>Projects</h2><p>Your messages per folder.</p>${hbars(projects,'messages')}</div>
  </div>`;
}
// Refresh button: the arrow spins while the numbers load, then the "Updated" time lights up briefly
async function refreshUsage(btn){btn.classList.add('busy');btn.disabled=true;await loadUsage(600);$('usage').querySelector('.u-upd')?.classList.add('fresh')}
