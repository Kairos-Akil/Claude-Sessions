/* ---------- Usage ---------- */
// Everything Claude Code saves about your usage, added up by the server (server/usage.cjs): from the transcripts
// (exact, per reply) and, for the days before the oldest transcript, from Claude Code's /stats cache (fewer details).
// "API value" is what the same work would cost at API prices, with Claude Code's own price list.
let usageData=null,usageAt=0,usagePeriod=store.get('usagePeriod')||'30';
let usageMetric=store.get('usageMetric')||'val',projMetric=store.get('projMetric')||'prompts';
async function showUsage(){
  cur=null;view++;showView('usage');document.title='Usage · Claude Sessions';renderTree();
  if(!usageData)$('usage').innerHTML='<div class="home-in"><p class="note">Adding up your usage…</p></div>';
  await loadUsage();
}
async function loadUsage(minMs=0){
  const t0=Date.now();
  try{usageData=await getJSON('/api/usage',60e3);usageAt=Date.now();if(Date.now()-t0<minMs)await new Promise(r=>setTimeout(r,minMs-(Date.now()-t0)))}
  catch(e){$('usage').innerHTML=`<div class="home-in"><p class="note err">Couldn't load your usage: ${esc(e.message)}</p></div>`;return}
  if(!$('usage').classList.contains('hidden'))renderUsage();
}

// Model families: the bars are split by family (a few fixed colours), the Models card lists each version
const FAMS=['Opus','Sonnet','Fable','Haiku','Mythos','Other'];
const famOf=m=>{const x=String(m).toLowerCase();return FAMS.find(f=>x.includes(f.toLowerCase()))||'Other'};
const famDot=f=>`<span class="fdot f-${f.toLowerCase()}"></span>`;
// Your plan, for "value per month" (set in Settings; not stored on your computer by Claude Code)
const PLANS={pro:['Pro',20],max5:['Max 5×',100],max20:['Max 20×',200]};
const plan=()=>{const p=store.get('plan')||'';return PLANS[p]?{name:PLANS[p][0],price:PLANS[p][1]}:null};
const money=v=>'$'+num(v,v<10?2:0);
const dkey=t=>{const d=new Date(t);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const kt=k=>new Date(k+'T00:00').getTime();
const fmtDay=(t,opt={weekday:'short',day:'numeric',month:'short'})=>new Date(t).toLocaleDateString([],opt);
const WORDS_PER_TOKEN=.75,NOVEL_WORDS=80000;

// One record per calendar day: from the transcripts where they exist, else from /stats (src 'h': only activity,
// tokens per model and an estimated value are known; the rest is null)
function dayRecords(U,from,to){
  const H=U.history,out=[],start=new Date(from),end=new Date(to);
  for(let d=new Date(start.getFullYear(),start.getMonth(),start.getDate());d<=end;d.setDate(d.getDate()+1)){
    // h: what /stats knows of sessions deleted since (before the oldest transcript, or alongside ones still on disk)
    const t=d.getTime(),k=dkey(t),T=U.days[k],h=H?.days[k],fam={};
    if(h)for(const[m,[n,v]]of Object.entries(h.m)){const f=fam[famOf(m)]??={tok:0,out:0,read:0,val:0};f.tok+=n;f.val+=v}
    if(T){const p=[0,0,0,0],r0={inp:0,cw:0,cr:0,out:0,think:0,web:0};let val=T.bg;
      for(const[m,r]of Object.entries(T.m)){const f=fam[famOf(m)]??={tok:0,out:0,read:0,val:0};
        f.tok+=r[0]+r[1]+r[2]+r[3]+r[4];f.out+=r[4];f.read+=r[0]+r[1]+r[2]+r[3];f.val+=r[8];val+=r[8];
        r0.inp+=r[0];r0.cw+=r[1]+r[2];r0.cr+=r[3];r0.out+=r[4];r0.think+=r[5];r0.web+=r[6];p[0]+=r[9];p[1]+=r[10];p[2]+=r[11];p[3]+=r[12]}
      out.push({t,k,src:'t',prompts:T.prompts,out:r0.out,read:r0.inp+r0.cw+r0.cr,tok:r0.inp+r0.cw+r0.cr+r0.out+(h?.tok||0),val:val+(h?.val||0),est:h?.val||0,
        work:T.work,act:T.entries,fam,T,h,r:r0,cost:p})}
    else if(h)out.push({t,k,src:'h',prompts:null,out:null,read:null,tok:h.tok,val:h.val,est:h.val,work:null,act:h.act,fam,h});
    else out.push({t,k,src:'',prompts:0,out:0,read:0,tok:0,val:0,est:0,work:0,act:0,fam:{}});
  }
  return out;
}
// Streaks over everything known: days on which you used Claude Code
function streaks(U){
  const on=new Set([...Object.entries(U.days).filter(([,d])=>d.entries>0).map(([k])=>k),...Object.entries(U.history?.days||{}).filter(([,d])=>d.act>0).map(([k])=>k)]);
  if(!on.size)return{now:0,best:0};
  const ks=[...on].sort();let best=0,run=0,prev=0;
  for(const k of ks){const t=kt(k);run=prev&&Math.round((t-prev)/DAY)===1?run+1:1;best=Math.max(best,run);prev=t}
  // The current streak may end yesterday: today isn't over yet
  const back=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()-n);return dkey(x)};
  let now=0,s=on.has(dkey(midnight()))?0:1;while(on.has(back(midnight(),s+now)))now++;
  return{now,best};
}

function renderUsage(){
  const U=usageData,H=U.history,P=usagePeriod,today=midnight();
  const firstKey=[Object.keys(H?.days||{}).sort()[0],U.firstDay].filter(Boolean).sort()[0]||dkey(today);
  const from=P==='all'?kt(firstKey):today-(+P-1)*DAY,days=dayRecords(U,from,today),nDays=days.length;
  const hasHist=days.some(d=>d.src==='h'),since=U.firstDay?fmtDay(kt(U.firstDay),{day:'numeric',month:'short'}):'';
  const sumOf=(f,src)=>days.reduce((a,d)=>a+((src&&d.src!==src)?0:(d[f]||0)),0);
  const T={val:sumOf('val'),est:sumOf('est'),prompts:sumOf('prompts'),out:sumOf('out'),read:sumOf('read'),tok:sumOf('tok'),work:sumOf('work'),
    think:days.reduce((a,d)=>a+(d.r?.think||0),0),active:days.filter(d=>d.act>0||d.prompts>0).length};
  const S=streaks(U),pl=plan(),months=nDays/30.44,perMonth=T.val/Math.max(months,1/30.44);
  const sessionsIn=U.sessions.map(s=>{let v=0,tk=0,w=0,pr=0;for(const d of days){const x=s.days[d.k];if(x){v+=x[0];tk+=x[1];w+=x[2];pr+=x[3]}}return{...s,val:v,tok:tk,work:w,prompts:pr}}).filter(s=>s.tok>0);
  const nSessions=sessionsIn.length; // like your messages: counted from the transcripts
  const label=P==='all'?'All time':`Last ${nDays} days`;

  // --- tiles: the headline numbers
  const tile=(name,big,small,tip)=>`<div class="tile"${tip?` data-tip="${esc(tip)}"`:''}><span class="t-name">${name}</span><span class="t-big">${big}</span><span class="t-small">${small}</span></div>`;
  const tiles=[
    tile('API value',money(T.val),pl?`${num(perMonth/pl.price,1)}× your ${esc(pl.name)} plan per month`:'<button class="link" data-act="settings">Set your plan</button> to compare',
      `What this would cost at API prices${T.est?`, ${money(T.est)} of it estimated from /stats`:''}`),
    tile('Your messages',T.prompts.toLocaleString(),`in ${plural(nSessions,'session')}${hasHist?` · counted since ${since}`:''}`),
    tile('Claude wrote',tok(T.out)+' <small>tokens</small>',`≈ ${tok(Math.round(T.out*WORDS_PER_TOKEN))} words · ${T.out?Math.round(T.think/T.out*100):0}% thinking${hasHist?` · since ${since}`:''}`,'About ¾ of a word per token in English; German and code take more tokens per word'),
    tile('Working time',T.work?dur(T.work):'–',`Claude busy answering · ${dur(T.work/Math.max(1,days.filter(d=>d.work>0).length))} per active day${hasHist?` · since ${since}`:''}`),
    tile('Active days',`${T.active} <small>of ${nDays}</small>`,`streak ${plural(S.now,'day')} · longest ${S.best}`)].join('');

  // --- value per month, with your plan's price as a line
  const byMonth=new Map();for(const d of days){const m=d.k.slice(0,7),x=byMonth.get(m)||{val:0,est:0,t:d.t};x.val+=d.val;x.est+=d.est;byMonth.set(m,x)}
  const mList=[...byMonth.values()],mMax=Math.max(1,pl?.price||0,...mList.map(m=>m.val));
  const monthBars=`<div class="bars mbars" role="img" aria-label="API value per month">${pl?`<span class="planline" style="bottom:${pl.price/mMax*100}%"><span>${esc(pl.name)} ${money(pl.price)}</span></span>`:''}<span class="ymax">${money(mMax)}</span>
    ${mList.map(m=>`<div class="bar" data-tip="${esc(`${fmtDay(m.t,{month:'long',year:'numeric'})}: ${money(m.val)} API value${m.est?` (${money(m.est)} estimated)`:''}${pl?` · ${num(m.val/pl.price,1)}× ${pl.name}`:''}`)}"><div class="stack">${m.est?`<i class="est" style="height:${m.est/mMax*100}%"></i>`:''}<i style="height:${(m.val-m.est)/mMax*100}%"></i></div></div>`).join('')}</div>
    <div class="xlab">${mList.map(m=>`<span>${esc(fmtDay(m.t,{month:'short'}))}</span>`).join('')}</div>`;

  // --- over time: one metric at a time, stacked by model family where it's about tokens or value
  const MET={prompts:['Messages','Your messages'],out:['Written','Tokens Claude wrote'],read:['Read','Tokens Claude read (cache and new input)'],tok:['All tokens','All tokens'],val:['Value','API value'],work:['Time','Claude\'s working time']};
  const M=MET[usageMetric]?usageMetric:'val',stacked=M!=='prompts'&&M!=='work',fmt=M==='val'?money:M==='work'?dur:M==='prompts'?n=>n.toLocaleString():tok;
  const weekly=nDays>92,buckets=[];
  for(const d of days){if(weekly&&buckets.length&&new Date(d.t).getDay()!==1){buckets.at(-1).ds.push(d)}else buckets.push({t:d.t,ds:[d]})}
  const famsSeen=FAMS.filter(f=>days.some(d=>d.fam[f]));
  const bv=b=>{const known=b.ds.filter(d=>d[M]!=null);if(!known.length)return null;const fam={};let total=0;
    for(const d of known){total+=d[M]||0;if(stacked)for(const[f,x]of Object.entries(d.fam)){const v=M==='val'?x.val:M==='tok'?x.tok:M==='out'?x.out:x.read;fam[f]=(fam[f]||0)+(v||0)}}
    // est: the bar is (mostly) an estimate; part: how much of it is estimated, for the tip
    const part=M==='val'?b.ds.reduce((a,d)=>a+d.est,0):M==='tok'?b.ds.reduce((a,d)=>a+(d.h?.tok||0),0):0;
    return{total,fam,est:b.ds.every(d=>d.src!=='t'),part}};
  const bvals=buckets.map(bv),bMax=Math.max(1e-9,...bvals.map(v=>v?.total||0));
  const overBars=`<div class="bars obars" role="img" aria-label="${esc(MET[M][1])} per ${weekly?'week':'day'}"><span class="ymax">${fmt(bMax)}</span>
    ${buckets.map((b,i)=>{const v=bvals[i],when=(weekly?'Week of ':'')+fmtDay(b.t);
      if(!v)return `<div class="bar nodata" data-tip="${esc(`${when}: not known (from before ${since}, /stats only keeps activity, tokens and value)`)}"></div>`;
      const parts=stacked?FAMS.filter(f=>v.fam[f]>0).map(f=>`<i class="f-${f.toLowerCase()}" style="height:${v.fam[f]/bMax*100}%"></i>`).join(''):`<i style="height:${v.total/bMax*100}%"></i>`;
      const tip=`${when}: ${fmt(v.total)} ${MET[M][1].toLowerCase()}${v.est?' (estimated from /stats)':v.part>0?` (${fmt(v.part)} of it estimated, from sessions deleted since)`:''}${stacked&&Object.keys(v.fam).length>1?' · '+FAMS.filter(f=>v.fam[f]>0).map(f=>`${f} ${fmt(v.fam[f])}`).join(' · '):''}`;
      return `<div class="bar${v.est?' est':''}" data-tip="${esc(tip)}"><div class="stack">${parts}</div></div>`}).join('')}</div>
    <div class="xlab">${(buckets.length>1?[buckets[0],buckets[Math.floor(buckets.length/2)],buckets.at(-1)]:buckets).map(b=>`<span>${esc(fmtDay(b.t))}</span>`).join('')}</div>`;
  const legend=(stacked&&famsSeen.length>1?famsSeen.map(f=>`<span>${famDot(f)}${f}</span>`).join(''):'')+(hasHist&&(M==='val'||M==='tok')?'<span><span class="fdot estdot"></span>estimated, from /stats</span>':'');

  // --- calendar: one square per day, darker = more activity
  const lv=(()=>{const vals=days.map(d=>d.act).filter(v=>v>0).sort((a,b)=>a-b);const q=p=>vals[Math.floor((vals.length-1)*p)]||0;const c=[q(.25),q(.5),q(.75)];return v=>!v?0:v<=c[0]?1:v<=c[1]?2:v<=c[2]?3:4})();
  const pad=(new Date(days[0].t).getDay()+6)%7,cells=[...Array(pad).fill(null),...days];
  const heat=`<div class="heat" role="img" aria-label="Activity per day" style="--weeks:${Math.ceil(cells.length/7)}">${cells.map(d=>d?`<span class="hc l${lv(d.act)}" data-tip="${esc(`${fmtDay(d.t)}: ${d.act?`${d.act.toLocaleString()} transcript entries`:'no activity'}${d.prompts?` · ${plural(d.prompts,'message')} from you`:''}${d.val?` · ${money(d.val)}`:''}${d.src==='h'?' (from /stats)':''}`)}"></span>`:'<span class="hc pad"></span>').join('')}</div>
    <div class="heat-key"><span>Less</span>${[0,1,2,3,4].map(l=>`<span class="hc l${l}"></span>`).join('')}<span>More</span></div>`;

  // --- time of day and weekday (your messages; transcripts only)
  const hours=Array(24).fill(0),wd=Array(7).fill(0);for(const d of days)if(d.T){d.T.h.forEach((n,i)=>hours[i]+=n);wd[(new Date(d.t).getDay()+6)%7]+=d.prompts}
  const WD=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

  // --- where the tokens go: volume and cost, split by what they're for
  const R={inp:0,cw:0,cr:0,out:0,think:0,web:0},C=[0,0,0,0];for(const d of days)if(d.r){for(const k in R)R[k]+=d.r[k];d.cost.forEach((x,i)=>C[i]+=x)}
  const vol=[['cr','Read from cache',R.cr],['cw','Written to cache',R.cw],['inp','New input',R.inp],['out','Written by Claude',R.out]],volT=vol.reduce((a,x)=>a+x[2],0)||1;
  const cost=[['cr','Read from cache',C[2]],['cw','Written to cache',C[1]],['inp','New input',C[0]],['out','Written by Claude',C[3]]],costT=cost.reduce((a,x)=>a+x[2],0)||1;
  const seg=(list,tot,f)=>`<div class="segbar">${list.filter(x=>x[2]>0).map(([k,n,v])=>{const pc=v/tot*100;return `<span class="sg s-${k}" style="flex-basis:${Math.max(pc,.6)}%" data-tip="${esc(`${n}: ${f(v)} (${num(pc,pc<1?1:0)}%)`)}">${pc>=9?`${num(pc,0)}%`:''}</span>`}).join('')}</div>`;
  const pct=(v,t)=>num(v/t*100,v/t<.01?1:0)+'%';

  // --- models: every version used, with its value
  const models=new Map();for(const d of days){
    if(d.T)for(const[m,r]of Object.entries(d.T.m)){const x=models.get(m)||{tok:0,out:0,read:0,val:0};x.tok+=r[0]+r[1]+r[2]+r[3]+r[4];x.out+=r[4];x.read+=r[0]+r[1]+r[2]+r[3];x.val+=r[8];models.set(m,x)}
    if(d.h)for(const[m,[n,v]]of Object.entries(d.h.m)){const x=models.get(m)||{tok:0,out:null,read:null,val:0};x.tok+=n;x.val+=v;x.est=true;models.set(m,x)}}
  const bg=days.reduce((a,d)=>a+(d.T?.bg||0),0);
  const mRows=[...models].sort((a,b)=>b[1].val-a[1].val),mMaxV=Math.max(1e-9,...mRows.map(r=>r[1].val),bg);
  const modelRows=mRows.map(([m,x])=>`<div class="hrow" data-tip="${esc(`${modelName(m)||m}: ${money(x.val)}${x.est?' (partly estimated)':''} · ${tok(x.tok)} tokens${x.out!=null?` · wrote ${tok(x.out)}, read ${tok(x.read)}`:''}`)}"><span class="lab">${famDot(famOf(m))}<span>${esc(modelName(m)||m)}</span></span><span class="track"><i class="f-${famOf(m).toLowerCase()}" style="width:${x.val/mMaxV*100}%"></i></span><span class="val">${money(x.val)}</span></div>`).join('')
    +(bg?`<div class="hrow" data-tip="${esc(`Requests Claude Code makes in the background, which never appear in a transcript (${Object.keys(U.bgModels).map(m=>modelName(m)||m).join(', ')}), for example to name sessions`)}"><span class="lab"><span class="fdot f-other"></span><span>Background</span></span><span class="track"><i class="f-other" style="width:${bg/mMaxV*100}%"></i></span><span class="val">${money(bg)}</span></div>`:'');

  // --- projects
  const PM={prompts:['Messages',0,n=>n.toLocaleString()],tok:['Tokens',1,tok],val:['Value',3,money],work:['Time',4,dur]},pm=PM[projMetric]?projMetric:'prompts';
  const projects=U.projects.map(p=>{let v=0;for(const d of days){const x=p.days[d.k];if(x)v+=x[PM[pm][1]]}return{p,v}}).filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
  const shown=projects.length>8?[...projects.slice(0,7),{other:projects.slice(7)}]:projects,pMax=Math.max(1e-9,...projects.map(x=>x.v));
  const projRows=shown.map(x=>x.other?`<div class="hrow"><span class="lab"><span>Other (${x.other.length})</span></span><span class="track"><i style="width:${x.other.reduce((a,y)=>a+y.v,0)/pMax*100}%"></i></span><span class="val">${PM[pm][2](x.other.reduce((a,y)=>a+y.v,0))}</span></div>`
    :`<div class="hrow" data-tip="${esc(`${tilde(x.p.path)}: ${PM[pm][2](x.v)}`)}"><span class="lab"><span class="sw" style="--h:${hue(x.p.path)}"></span><span>${esc(baseName(x.p.path))}</span></span><span class="track"><i style="width:${x.v/pMax*100}%"></i></span><span class="val">${PM[pm][2](x.v)}</span></div>`).join('');

  // --- tools, subagents, code
  const tools={};let calls=0,fail=0,add=0,del=0,files=0,compact=0,sub=[0,0];
  for(const d of days)if(d.T){for(const[k,n]of Object.entries(d.T.tools)){const g=k.startsWith('mcp__')?'MCP · '+k.split('__')[1]:k;tools[g]=(tools[g]||0)+n;calls+=n}
    fail+=d.T.fail;add+=d.T.add;del+=d.T.del;files+=d.T.files;compact+=d.T.compact;sub[0]+=d.T.sub[0];sub[1]+=d.T.sub[1]}
  const histCalls=days.reduce((a,d)=>a+(d.h?.tools||0),0);
  let tRows=Object.entries(tools).sort((a,b)=>b[1]-a[1]);if(tRows.length>8){const rest=tRows.splice(7);tRows.push([`Other (${rest.length})`,rest.reduce((a,x)=>a+x[1],0)])}
  const tMax=Math.max(1,...tRows.map(x=>x[1]));
  const toolRows=tRows.map(([k,n])=>`<div class="hrow" data-tip="${esc(`${k}: ${plural(n,'call')}`)}"><span class="lab"><span>${esc(k)}</span></span><span class="track"><i style="width:${n/tMax*100}%"></i></span><span class="val">${n.toLocaleString()}</span></div>`).join('');
  const kv=(k,v,tip)=>`<dt${tip?` data-tip="${esc(tip)}"`:''}>${k}</dt><dd>${v}</dd>`;

  // --- sessions: the five worth the most
  const top=[...sessionsIn].sort((a,b)=>b.val-a.val).slice(0,5);
  const topRows=top.map(s=>`<li><a href="#${esc(s.id)}" class="tops"><span class="tt">${esc(s.title)}</span><span class="tm">${esc(baseName(s.cwd))} · ${tok(s.tok)} tokens${s.work?` · ${dur(s.work)}`:''}</span></a><span class="tv">${money(s.val)}</span></li>`).join('');

  const vbars=(list,val,tip,labels,name,fmtv=n=>n.toLocaleString())=>{const max=Math.max(1,...list.map(val));
    return `<div class="bars" role="img" aria-label="${esc(name)}"><span class="ymax">${fmtv(max)}</span>${list.map((b,i)=>`<div class="bar" data-tip="${esc(tip(b,i))}"><div class="stack"><i style="height:${val(b)/max*100}%"></i></div></div>`).join('')}</div>
      <div class="xlab" aria-hidden="true">${labels.map(l=>`<span>${esc(l)}</span>`).join('')}</div>`};
  // The same numbers as a table, for screen readers (the charts are pictures to them)
  const srTable=`<div class="sr"><table><caption>${esc(label)} per day</caption><tr><th>Day</th><th>Your messages</th><th>Tokens written</th><th>Tokens read</th><th>All tokens</th><th>API value</th><th>Working time</th></tr>${days.filter(d=>d.act||d.tok).map(d=>`<tr><td>${esc(fmtDay(d.t))}</td><td>${d.prompts??'unknown'}</td><td>${d.out!=null?tok(d.out):'unknown'}</td><td>${d.read!=null?tok(d.read):'unknown'}</td><td>${tok(d.tok)}</td><td>${money(d.val)}${d.src==='h'?' (estimated)':''}</td><td>${d.work!=null?dur(d.work):'unknown'}</td></tr>`).join('')}</table></div>`;
  const words=Math.round(T.out*WORDS_PER_TOKEN);

  $('usage').innerHTML=`<div class="home-in">
    <div class="u-top"><h1>Usage</h1>
      <div class="seg" role="group" aria-label="Period">${[['7','7 days'],['30','30 days'],['all','All time']].map(([k,l])=>`<button data-period="${k}" aria-pressed="${k===P}">${l}</button>`).join('')}</div>
      <button class="btn" data-act="usage-refresh"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.7h-2.7"/></svg>Refresh</button>
      <span class="u-upd">Updated ${esc(new Date(usageAt).toLocaleTimeString())}</span></div>
    <p class="unote">${esc(label)}. API value at the prices in ${esc(U.pricesAsOf)}.${hasHist?` Before ${esc(since)} the numbers come from Claude Code's <code>/stats</code> (as of ${esc(fmtDay(kt(H.asOf),{day:'numeric',month:'short'}))}, updated whenever you open it there): for those days only activity, tokens per model and an estimated value are known.
      <code>/stats</code> counts a reply once for every line it's stored in, so its token numbers are about twice too high; the estimates here correct for that.`:''}</p>
    <div class="tiles">${tiles}</div>
    <div class="ucard"><h2>Value per month</h2><p>What your use of Claude Code would have cost at API prices${pl?`, against your ${esc(pl.name)} plan`:''}.</p>${monthBars}</div>
    <div class="ucard"><div class="uhead"><div><h2>Over time</h2><p>${esc(MET[M][1])} per ${weekly?'week':'day'}. Hover a bar for its numbers.</p></div>
      <div class="seg small" role="group" aria-label="What to show">${Object.entries(MET).map(([k,[l]])=>`<button data-umetric="${k}" aria-pressed="${k===M}">${l}</button>`).join('')}</div></div>
      ${legend?`<div class="ulegend">${legend}</div>`:''}${overBars}${srTable}</div>
    <div class="ugrid">
      <div class="ucard"><h2>Calendar</h2><p>Activity per day, as in <code>/stats</code>.</p>${heat}</div>
      <div class="ucard"><h2>When you work</h2><p>Your messages by time of day and weekday${hasHist?` (since ${esc(since)})`:''}.</p>
        ${vbars(hours.map((n,h)=>({n,h})),b=>b.n,b=>`${String(b.h).padStart(2,'0')}:00–${String(b.h+1).padStart(2,'0')}:00: ${plural(b.n,'message')}`,['00:00','06:00','12:00','18:00','23:00'],'Your messages by hour of day')}
        <div class="wdays">${vbars(wd.map((n,i)=>({n,i})),b=>b.n,b=>`${WD[b.i]}: ${plural(b.n,'message')}`,WD,'Your messages by weekday')}</div></div>
    </div>
    <div class="ucard"><h2>Where the tokens go</h2><p>Every reply re-reads the whole conversation from a cache. That's most of the tokens, but cache reads are cheap, so the cost is spread differently${hasHist?` (since ${esc(since)})`:''}.</p>
      <div class="segrow"><span class="segname">Tokens</span>${seg(vol,volT,tok)}<span class="segtot">${tok(volT)}</span></div>
      <div class="segrow"><span class="segname">Value</span>${seg(cost,costT,money)}<span class="segtot">${money(costT)}</span></div>
      <div class="ulegend seglegend">${vol.map(([k,n,v],i)=>`<span><span class="fdot s-${k}"></span>${n} <b>${pct(v,volT)}</b> of tokens · <b>${pct(cost[i][2],costT)}</b> of value</span>`).join('')}</div>
      <p class="fun">${R.think?`${pct(R.think,R.out||1)} of what Claude wrote was thinking. `:''}${words?`Claude wrote about ${tok(words)} words, roughly ${num(words/NOVEL_WORDS,words<NOVEL_WORDS*10?1:0)} novel${words>=NOVEL_WORDS*1.5?'s':''} of 80,000 words.`:''}</p></div>
    <div class="ugrid">
      <div class="ucard"><h2>Models</h2><p>API value per model${hasHist?', partly estimated before '+esc(since):''}. Hover for tokens.</p><div class="hbars">${modelRows||'<p class="rempty">Nothing in this period.</p>'}</div></div>
      <div class="ucard"><div class="uhead"><div><h2>Projects</h2><p>Per folder${hasHist?` (since ${esc(since)})`:''}.</p></div>
        <div class="seg small" role="group" aria-label="What to compare">${Object.entries(PM).map(([k,[l]])=>`<button data-pmetric="${k}" aria-pressed="${k===pm}">${l}</button>`).join('')}</div></div>
        <div class="hbars">${projRows||'<p class="rempty">Nothing in this period.</p>'}</div></div>
    </div>
    <div class="ugrid">
      <div class="ucard"><h2>Tools &amp; work</h2><p>Tool calls${hasHist?` since ${esc(since)} (plus ${histCalls.toLocaleString()} before, from /stats)`:''}.</p><div class="hbars">${toolRows||'<p class="rempty">No tool calls.</p>'}</div>
        <dl class="ukv">${kv('Failed',`${fail.toLocaleString()} <small>${calls?pct(fail,calls):''}</small>`,'Tool calls that returned an error, including ones you rejected')}
          ${kv('Code changed',`<span class="plus">+${add.toLocaleString()}</span> <span class="minus">−${del.toLocaleString()}</span> <small>lines in ${files.toLocaleString()} files</small>`,'Lines Claude added and removed, with Edit, Write and the commands Claude Code recorded')}
          ${kv('Subagents',`${tok(sub[0])} tokens · ${money(sub[1])} <small>${T.val?pct(sub[1],T.val):''} of the value</small>`)}
          ${kv('Web',`${((tools.WebSearch||0)+(tools.WebFetch||0)+days.reduce((a,d)=>a+(d.r?.web||0),0)).toLocaleString()} <small>searches and pages read</small>`)}
          ${kv('Compacted',plural(compact,'time'),'How often a conversation was shrunk to fit the context')}</dl></div>
      <div class="ucard"><h2>Top sessions</h2><p>By API value${hasHist?` (since ${esc(since)})`:''}.</p><ol class="toplist">${topRows||'<p class="rempty">No sessions in this period.</p>'}</ol>
        ${H?.longest?.duration?`<p class="fun">Your longest session ever ran ${esc(dur(H.longest.duration))} (from /stats).</p>`:''}</div>
    </div>
  </div>`;
}
// Refresh button: the arrow spins while the numbers load, then the "Updated" time lights up briefly
async function refreshUsage(btn){btn.classList.add('busy');btn.disabled=true;await loadUsage(600);$('usage').querySelector('.u-upd')?.classList.add('fresh')}
