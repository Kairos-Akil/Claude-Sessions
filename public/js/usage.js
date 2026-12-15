/* ---------- Usage ---------- */
// Everything Claude Code saves about your usage, added up by the server (server/usage.cjs): from the transcripts
// (exact, per reply) and, for the days before the oldest transcript, from Claude Code's /stats cache (fewer details).
// "API value" is what the same work would cost at API prices, with Claude Code's own price list.
let usageData=null,usageAt=0,usagePeriod=store.get('usagePeriod')||'30';
let usageGroup=store.get('usageGroup')||'model'; // how the token chart is split: by model or by token type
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

// The page is a column of sections, each about one thing: Tokens (the headline), Over time, Activity, Models,
// Projects & sessions, Tools & work, and Value at the end (an estimate, kept apart from what you actually used).
const TYPES=[['cr','Read from cache'],['cw','Written to cache'],['inp','New input'],['out','Written by Claude']];
function renderUsage(){
  const U=usageData,H=U.history,P=['7','30','90','all'].includes(usagePeriod)?usagePeriod:'30',now=new Date(),today=midnight(); // a damaged saved setting falls back to 30 days
  const firstKey=[Object.keys(H?.days||{}).sort()[0],U.firstDay].filter(Boolean).sort()[0]||dkey(today);
  const from=P==='all'?kt(firstKey):new Date(now.getFullYear(),now.getMonth(),now.getDate()-(+P-1)).getTime();
  const days=dayRecords(U,from,today),nDays=days.length;
  const hasHist=days.some(d=>d.src==='h'),since=U.firstDay?fmtDay(kt(U.firstDay),{day:'numeric',month:'short'}):'';
  const sinceNote=hasHist?` <span class="since">(since ${esc(since)})</span>`:'';
  const sum=f=>days.reduce((a,d)=>a+(d[f]||0),0);
  const R={inp:0,cw:0,cr:0,out:0,think:0,web:0},C=[0,0,0,0];for(const d of days)if(d.r){for(const k in R)R[k]+=d.r[k];d.cost.forEach((x,i)=>C[i]+=x)}
  const T={tok:sum('tok'),val:sum('val'),est:sum('est'),prompts:sum('prompts'),work:sum('work'),active:days.filter(d=>d.act>0||d.prompts>0).length};
  const S=streaks(U),pl=plan(),label=P==='all'?'All time':`Last ${nDays} days`;
  const pct=(v,t)=>t?num(v/t*100,v/t<.01&&v>0?1:0)+'%':'0%';

  // Long periods are drawn per week so the bars stay readable
  const weekly=nDays>92,buckets=[];
  for(const d of days){if(weekly&&buckets.length&&new Date(d.t).getDay()!==1)buckets.at(-1).ds.push(d);else buckets.push({t:d.t,ds:[d]})}
  const whenOf=b=>(weekly?'Week of ':'')+fmtDay(b.t);
  const xlab=`<div class="xlab" aria-hidden="true">${(buckets.length>1?[buckets[0],buckets[Math.floor(buckets.length/2)],buckets.at(-1)]:buckets).map(b=>`<span>${esc(fmtDay(b.t))}</span>`).join('')}</div>`;
  // A bar chart over the buckets. parts(b): [{cls, v, name}] stacked bottom up, or null when it isn't known for that
  // bucket (days before the oldest transcript only have what /stats keeps)
  // The dashed line at the top marks the tallest bar, with its value and unit: the chart's scale
  const yTop=(text)=>`<span class="ymax" aria-hidden="true"><em>${text}</em></span>`;
  const barChart=(name,parts,fmt,size='',unit='')=>{
    const vals=buckets.map(parts),max=Math.max(1e-9,...vals.map(v=>v?v.reduce((a,s)=>a+s.v,0):0)),fu=v=>fmt(v)+(unit?' '+unit:'');
    return `<div class="bars ${size}" role="img" aria-label="${esc(name)}">${yTop(esc(fu(max)))}${buckets.map((b,i)=>{const v=vals[i];
      if(!v)return `<div class="bar nodata" data-i="${i}" data-tip="${esc(`${whenOf(b)}: not known (before ${since}, /stats only keeps activity, tokens and value)`)}"></div>`;
      const tot=v.reduce((a,s)=>a+s.v,0),est=b.ds.every(d=>d.src!=='t')&&b.ds.some(d=>d.src==='h'),shown=v.filter(s=>s.v>0);
      const tip=`${whenOf(b)}: ${fu(tot)}${est?' (estimated from /stats)':''}${shown.length>1?' · '+shown.map(s=>`${s.name} ${fmt(s.v)}`).join(' · '):''}`;
      return `<div class="bar${est?' est':''}" data-i="${i}" data-tip="${esc(tip)}"><div class="stack">${shown.map(s=>`<i${s.cls?` class="${s.cls}"`:''} style="height:${s.v/max*100}%"></i>`).join('')}</div></div>`}).join('')}</div>`};
  const tokNum=n=>tok(n);

  // ---- Tokens: the headline number, and the chart that explains it
  const byModel=b=>{const f={};for(const d of b.ds)for(const[k,x]of Object.entries(d.fam))f[k]=(f[k]||0)+x.tok;return FAMS.map(k=>({cls:'f-'+k.toLowerCase(),v:f[k]||0,name:k}))};
  const byType=b=>{const r={cr:0,cw:0,inp:0,out:0,unk:0};for(const d of b.ds){if(d.r){r.cr+=d.r.cr;r.cw+=d.r.cw;r.inp+=d.r.inp;r.out+=d.r.out}r.unk+=d.h?.tok||0}
    return [...TYPES.map(([k,n])=>({cls:'s-'+k,v:r[k],name:n})),{cls:'s-unk',v:r.unk,name:'type unknown (/stats)'}]};
  const group=usageGroup==='type'?'type':'model';
  const famsSeen=FAMS.filter(f=>days.some(d=>d.fam[f]?.tok>0));
  const legend=(group==='model'?famsSeen.map(f=>`<span>${famDot(f)}${f}</span>`):TYPES.map(([k,n])=>`<span><span class="fdot s-${k}"></span>${n}</span>`)).join('')
    +(hasHist?(group==='type'?'<span><span class="fdot s-unk"></span>type unknown (from /stats)</span>':'<span><span class="fdot estdot"></span>estimated, from /stats</span>'):'');
  const readAll=R.cr+R.cw+R.inp,words=Math.round(R.out*WORDS_PER_TOKEN);
  const tokens=`<section class="usec">
    <div class="uhead"><div><h2 class="sh">Tokens</h2><p>Everything Claude read and wrote${P==='all'?'':` in the ${esc(label.toLowerCase())}`}. Hover a bar for its numbers.</p></div>
      <div class="seg small" role="group" aria-label="Split the bars by">${[['model','By model'],['type','By type']].map(([k,l])=>`<button data-ugroup="${k}" aria-pressed="${k===group}">${l}</button>`).join('')}</div></div>
    <div class="ucard hero">
      <div class="bignum">${tok(T.tok)}<small>tokens</small></div>
      <p class="bigsub">${hasHist?`Since ${esc(since)}, `:''}Claude wrote <b>${tok(R.out)}</b>${R.out?` (${pct(R.think,R.out)} of it thinking)`:''} and read <b>${tok(readAll)}</b>, ${pct(R.cr,readAll)} of that from the cache.${hasHist?` Plus about <b>${tok(T.tok-readAll-R.out)}</b> in older, deleted sessions, from <code>/stats</code>.`:''}</p>
      <div class="ulegend">${legend}</div>
      ${barChart('Tokens per '+(weekly?'week':'day'),group==='model'?byModel:byType,tokNum,'tall','tokens')}${xlab}
      ${words?`<p class="fun">About ${tok(words)} words written, roughly ${num(words/NOVEL_WORDS,words<NOVEL_WORDS*10?1:0)} novel${words>=NOVEL_WORDS*1.5?'s':''}. (A token is about ¾ of an English word; German and code need more tokens per word.)</p>`:''}
    </div></section>`;

  // ---- Over time: small charts on the same days, one per measure (different units, so never on one axis)
  const one=(f,cls='')=>b=>{const known=b.ds.filter(d=>d[f]!=null);return known.length?[{v:known.reduce((a,d)=>a+d[f],0),cls,name:''}]:null};
  const mult=[['Your messages',T.prompts.toLocaleString()+' in total',one('prompts'),n=>Math.round(n).toLocaleString(),'messages'],
    ['Claude wrote',tok(R.out)+' tokens in total',one('out'),tokNum,'tokens'],['Claude read',tok(readAll)+' tokens in total',one('read'),tokNum,'tokens'],['Claude worked',dur(T.work)+' in total',one('work'),dur,'']];
  const overtime=`<section class="usec"><h2 class="sh">Over time</h2><p class="sp">The same ${weekly?'weeks':'days'} in each chart; hover one to see it in all of them${hasHist?`. Before ${esc(since)} these aren't known`:''}.</p>
    <div class="ucard mult">${mult.map(([n,tot,fn,fmt,unit])=>`<div class="mrow"><div class="mhead"><span>${n}</span><b>${tot}</b></div>${barChart(n+' per '+(weekly?'week':'day'),fn,fmt,'short',unit)}</div>`).join('')}${xlab}</div></section>`;

  // ---- Activity: a calendar like GitHub's (a block per month), facts, and when you work
  const lv=(()=>{const vals=days.map(d=>d.act).filter(v=>v>0).sort((a,b)=>a-b),q=p=>vals[Math.floor((vals.length-1)*p)]||0,c=[q(.25),q(.5),q(.75)];return v=>!v?0:v<=c[0]?1:v<=c[1]?2:v<=c[2]?3:4})();
  const months=[];for(const d of days){const k=d.k.slice(0,7);let M=months.at(-1);if(!M||M.k!==k)months.push(M={k,t:d.t,ds:[]});M.ds.push(d)}
  const wd=t=>(new Date(t).getDay()+6)%7;
  const cal=`<div class="cal" role="img" aria-label="Activity per day"><div class="cal-wd" aria-hidden="true"><span></span>${['Mon','','Wed','','Fri','',''].map(w=>`<span>${w}</span>`).join('')}</div>
    ${months.map((M,i)=>{const off=wd(M.ds[0].t);const first=new Date(M.t);
      return `<div class="cal-m"><span class="cal-l">${esc(first.toLocaleDateString([],{month:'short',...(first.getMonth()===0||i===0?{year:'numeric'}:{})}))}</span><div class="cal-g">${M.ds.map((d,j)=>{const r=wd(d.t)+1,c=Math.floor((off+j)/7)+1;
        return `<span class="hc l${lv(d.act)}" style="grid-area:${r}/${c}" data-tip="${esc(`${fmtDay(d.t)}: ${d.act?`${d.act.toLocaleString()} transcript entries`:'no activity'}${d.prompts?` · ${plural(d.prompts,'message')} from you`:''}${d.tok?` · ${tok(d.tok)} tokens`:''}${d.src==='h'?' (from /stats)':''}`)}"></span>`}).join('')}</div></div>`}).join('')}</div>
    <div class="heat-key"><span>Less</span>${[0,1,2,3,4].map(l=>`<span class="hc l${l}"></span>`).join('')}<span>More</span></div>`;
  const busiest=days.reduce((a,d)=>d.act>(a?.act||0)?d:a,null),sessionsIn=U.sessions.map(s=>{let tk=0,w=0,pr=0;for(const d of days){const x=s.days[d.k];if(x){tk+=x[1];w+=x[2];pr+=x[3]}}return{...s,tok:tk,work:w,prompts:pr}}).filter(s=>s.tok>0);
  const fact=(v,l)=>`<div class="fact"><b>${v}</b><span>${l}</span></div>`;
  // When you work: averages, so every weekday and hour gets a fair comparison (a period can hold five Sundays and only
  // four Mondays); the totals are in the tips. Only days whose messages are known count (the transcripts' days).
  const hours=Array(24).fill(0),wds=Array(7).fill(0),wdN=Array(7).fill(0);let activeN=0;
  for(const d of days){if(d.src==='h'||(U.firstDay&&d.k<U.firstDay))continue;wdN[wd(d.t)]++;if(d.prompts>0)activeN++;
    if(d.T){d.T.h.forEach((n,i)=>hours[i]+=n);wds[wd(d.t)]+=d.prompts}}
  const WD=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],WDL=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const avg=(n,of)=>of?n/of:0,fmtAvg=v=>num(v,v>0&&v<10?1:0);
  const simple=(list,tip,labels,name)=>{const max=Math.max(1e-9,...list);return `<div class="bars short" role="img" aria-label="${esc(name)}">${yTop(fmtAvg(max)+' messages')}${list.map((n,i)=>`<div class="bar" data-tip="${esc(tip(n,i))}"><div class="stack"><i style="height:${n/max*100}%"></i></div></div>`).join('')}</div><div class="xlab">${labels.map(l=>`<span>${l}</span>`).join('')}</div>`};
  const hourAvg=hours.map(n=>avg(n,activeN)),wdAvg=wds.map((n,i)=>avg(n,wdN[i]));
  const activity=`<section class="usec"><h2 class="sh">Activity</h2><p class="sp">Days you used Claude Code, as in <code>/stats</code>.</p>
    <div class="facts">${fact(`${T.active}<small> of ${nDays}</small>`,'active days')}${fact(plural(S.now,'day'),'current streak')}${fact(plural(S.best,'day'),'longest streak')}
      ${fact(sessionsIn.length.toLocaleString(),'sessions'+(hasHist?` since ${esc(since)}`:''))}${fact(T.prompts.toLocaleString(),'messages from you'+(hasHist?` since ${esc(since)}`:''))}${busiest?.act?fact(esc(fmtDay(busiest.t,{day:'numeric',month:'short'})),'busiest day'):''}</div>
    <div class="ucard">${cal}<p class="fun">A square's colour is the day's activity: every entry in its transcripts (your messages, Claude's replies, tool calls and their results), counted like <code>/stats</code> does, so older days show up too. The darkest are the busiest quarter of days in this period.</p></div>
    <div class="ugrid"><div class="ucard"><h3>Time of day</h3><p>Your messages per hour on an average day you worked${sinceNote}. Hover for totals.</p>
        ${simple(hourAvg,(v,h)=>`${String(h).padStart(2,'0')}:00–${String(h+1).padStart(2,'0')}:00: ${fmtAvg(v)} messages on an average active day · ${hours[h].toLocaleString()} in total, over ${plural(activeN,'active day')}`,['00:00','06:00','12:00','18:00','23:00'],'Your messages per hour on an average active day')}</div>
      <div class="ucard"><h3>Weekday</h3><p>Your messages on an average Monday, Tuesday and so on${sinceNote}. Hover for totals.</p>
        ${simple(wdAvg,(v,i)=>`${WDL[i]}s: ${fmtAvg(v)} messages on average · ${wds[i].toLocaleString()} in total, over ${wdN[i]} ${WDL[i]}${wdN[i]===1?'':'s'}`,WD.map((w,i)=>`${w}<b>${fmtAvg(wdAvg[i])}</b>`),'Your messages on an average weekday')}</div></div></section>`;

  // ---- Models: a table, like the Console's
  const models=new Map();for(const d of days){
    if(d.T)for(const[m,r]of Object.entries(d.T.m)){const x=models.get(m)||{tok:0,out:0,cr:0,cw:0,inp:0,val:0};x.tok+=r[0]+r[1]+r[2]+r[3]+r[4];x.out+=r[4];x.cr+=r[3];x.cw+=r[1]+r[2];x.inp+=r[0];x.val+=r[8];models.set(m,x)}
    if(d.h)for(const[m,[n,v]]of Object.entries(d.h.m)){const x=models.get(m)||{tok:0,out:0,cr:0,cw:0,inp:0,val:0};x.tok+=n;x.val+=v;x.est=(x.est||0)+n;models.set(m,x)}}
  const mRows=[...models].sort((a,b)=>b[1].tok-a[1].tok),mTot=mRows.reduce((a,r)=>a+r[1].tok,0)||1;
  const cell=(v,x)=>x.est&&x.est===x.tok?'<span class="muted">–</span>':tok(v);
  const modelsSec=`<section class="usec"><h2 class="sh">Models</h2><p class="sp">Tokens per model${hasHist?`; before ${esc(since)} only the total is known (–)`:''}.</p>
    <div class="ucard tablecard"><table class="utable"><thead><tr><th>Model</th><th class="n">Tokens</th><th class="bar-c">Share</th><th class="n">Wrote</th><th class="n">Read from cache</th><th class="n">Written to cache</th><th class="n">New input</th></tr></thead><tbody>
      ${mRows.map(([m,x])=>`<tr><td>${famDot(famOf(m))}${esc(modelName(m)||m)}${x.est?` <small class="muted" title="Partly from /stats">≈</small>`:''}</td><td class="n">${tok(x.tok)}</td><td class="bar-c"><span class="mini"><i class="f-${famOf(m).toLowerCase()}" style="width:${x.tok/mTot*100}%"></i></span><small>${pct(x.tok,mTot)}</small></td><td class="n">${cell(x.out,x)}</td><td class="n">${cell(x.cr,x)}</td><td class="n">${cell(x.cw,x)}</td><td class="n">${cell(x.inp,x)}</td></tr>`).join('')||'<tr><td colspan="7" class="muted">Nothing in this period.</td></tr>'}
    </tbody></table></div></section>`;

  // ---- Projects & sessions: where the work happened
  const projects=U.projects.map(p=>{const x=[0,0,0,0,0];for(const d of days){const y=p.days[d.k];if(y)y.forEach((v,i)=>x[i]+=v)}return{p,x}}).filter(r=>r.x[1]>0).sort((a,b)=>b.x[1]-a.x[1]);
  const pMax=Math.max(1,...projects.map(r=>r.x[1]));
  const top=[...sessionsIn].sort((a,b)=>b.tok-a.tok).slice(0,6);
  const placesSec=`<section class="usec"><h2 class="sh">Projects &amp; sessions</h2><p class="sp">Where the work happened${sinceNote}.</p>
    <div class="ucard tablecard"><table class="utable"><thead><tr><th>Folder</th><th class="n">Messages</th><th class="n">Tokens</th><th class="bar-c"></th><th class="n">Claude worked</th></tr></thead><tbody>
      ${projects.map(({p,x})=>`<tr><td><span class="sw" style="--h:${hue(p.path)}"></span><span title="${esc(tilde(p.path))}">${esc(baseName(p.path))}</span></td><td class="n">${x[0].toLocaleString()}</td><td class="n">${tok(x[1])}</td><td class="bar-c"><span class="mini"><i style="width:${x[1]/pMax*100}%"></i></span></td><td class="n">${x[4]?dur(x[4]):'–'}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">Nothing in this period.</td></tr>'}
    </tbody></table></div>
    <div class="ucard tablecard"><h3>Biggest sessions</h3><table class="utable"><thead><tr><th>Session</th><th class="n">Messages</th><th class="n">Tokens</th><th class="n">Claude worked</th></tr></thead><tbody>
      ${top.map(s=>`<tr><td><a href="#${esc(s.id)}" class="stitle">${esc(s.title)}</a><small class="muted"> · ${esc(baseName(s.cwd))}</small></td><td class="n">${s.prompts}</td><td class="n">${tok(s.tok)}</td><td class="n">${s.work?dur(s.work):'–'}</td></tr>`).join('')||'<tr><td colspan="4" class="muted">No sessions in this period.</td></tr>'}
    </tbody></table>${H?.longest?.duration?`<p class="fun">Your longest session ever ran ${esc(dur(H.longest.duration))} (from <code>/stats</code>).</p>`:''}</div></section>`;

  // ---- Tools & work
  const tools=Object.create(null),fileSet=new Set();let calls=0,fail=0,add=0,del=0,compact=0,sub=[0,0]; // tool names come from transcripts: no prototype
  for(const d of days)if(d.T){for(const[k,n]of Object.entries(d.T.tools)){const g=k.startsWith('mcp__')?'MCP · '+k.split('__')[1]:k;tools[g]=(tools[g]||0)+n;calls+=n}
    fail+=d.T.fail;add+=d.T.add;del+=d.T.del;(d.T.files||[]).forEach(f=>fileSet.add(f));compact+=d.T.compact;sub[0]+=d.T.sub[0];sub[1]+=d.T.sub[1]}
  const histCalls=days.reduce((a,d)=>a+(d.src==='h'?d.h?.tools||0:0),0);
  let tRows=Object.entries(tools).sort((a,b)=>b[1]-a[1]);if(tRows.length>9){const rest=tRows.splice(8);tRows.push([`Other (${rest.length})`,rest.reduce((a,x)=>a+x[1],0)])}
  const tMax=Math.max(1,...tRows.map(x=>x[1]));
  const toolsSec=`<section class="usec"><h2 class="sh">Tools &amp; work</h2><p class="sp">What Claude did with its tools${sinceNote}.</p>
    <div class="facts">${fact(calls.toLocaleString(),'tool calls'+(histCalls?` (+${histCalls.toLocaleString()} before, from /stats)`:''))}${fact(`${fail.toLocaleString()}<small> ${pct(fail,calls)}</small>`,'failed or rejected')}
      ${fact(`<span class="plus">+${tok(add)}</span> <span class="minus">−${tok(del)}</span>`,`lines changed in ${fileSet.size.toLocaleString()} files`)}${fact(tok(sub[0]),'tokens used by subagents')}
      ${fact(((tools.WebSearch||0)+(tools.WebFetch||0)).toLocaleString(),'web searches and pages')}${fact(compact.toLocaleString(),'times compacted')}</div>
    <div class="ucard"><div class="hbars">${tRows.map(([k,n])=>`<div class="hrow" data-tip="${esc(`${k}: ${plural(n,'call')}`)}"><span class="lab"><span>${esc(k)}</span></span><span class="track"><i style="width:${n/tMax*100}%"></i></span><span class="val">${n.toLocaleString()}</span></div>`).join('')||'<p class="rempty">No tool calls.</p>'}</div></div></section>`;

  // ---- Value: what it would cost at API prices (an estimate, so it comes last and stays apart)
  const byMonth=new Map();for(const d of days){const m=d.k.slice(0,7),x=byMonth.get(m)||{val:0,est:0,t:d.t};x.val+=d.val;x.est+=d.est;byMonth.set(m,x)}
  const mList=[...byMonth.values()],mMax=Math.max(1,pl?.price||0,...mList.map(m=>m.val)),perMonth=T.val/Math.max(nDays/30.44,1/30.44);
  const monthBars=`<div class="bars mbars" role="img" aria-label="API value per month">${pl?`<span class="planline" style="bottom:${pl.price/mMax*100}%"><span>${esc(pl.name)} ${money(pl.price)}</span></span>`:''}${yTop(money(mMax))}
    ${mList.map(m=>`<div class="bar" data-tip="${esc(`${fmtDay(m.t,{month:'long',year:'numeric'})}: ${money(m.val)}${m.est?` (${money(m.est)} estimated)`:''}${pl?` · ${num(m.val/pl.price,1)}× ${pl.name}`:''}`)}"><div class="stack">${m.est?`<i class="est" style="height:${m.est/mMax*100}%"></i>`:''}<i style="height:${(m.val-m.est)/mMax*100}%"></i></div></div>`).join('')}</div>
    <div class="xlab">${mList.map(m=>`<span>${esc(fmtDay(m.t,{month:'short'}))}</span>`).join('')}</div>`;
  const volT=readAll+R.out||1,costT=C.reduce((a,b)=>a+b,0)||1,costOf={cr:C[2],cw:C[1],inp:C[0],out:C[3]};
  const seg=(get,tot,f)=>`<div class="segbar">${TYPES.map(([k,n])=>{const v=get(k);if(!(v>0))return '';const p=v/tot*100;return `<span class="sg s-${k}" style="flex-basis:${Math.max(p,.6)}%" data-tip="${esc(`${n}: ${f(v)} (${num(p,p<1?1:0)}%)`)}">${p>=9?num(p,0)+'%':''}</span>`}).join('')}</div>`;
  const vMax=Math.max(1e-9,...mRows.map(r=>r[1].val)),bg=days.reduce((a,d)=>a+(d.T?.bg||0),0);
  const valueSec=`<section class="usec"><h2 class="sh">Value</h2><p class="sp">What the same work would cost at API prices, with the price list in ${esc(U.pricesAsOf)}. On Pro or Max you pay your plan instead${T.est?`; ${money(T.est)} of it is estimated from /stats`:''}.</p>
    <div class="ucard"><div class="valtop"><div class="bignum">${money(T.val)}<small>API value</small></div>
      <p class="bigsub">${pl?`About <b>${money(perMonth)}</b> a month, <b>${num(perMonth/pl.price,1)}×</b> your ${esc(pl.name)} plan.`:`About <b>${money(perMonth)}</b> a month. <button class="link" data-act="settings">Set your plan</button> to compare.`}</p></div>
      <h3>Per month</h3>${monthBars}</div>
    <div class="ugrid"><div class="ucard"><h3>Where the cost comes from</h3><p>Cache reads are most of the tokens but cheap; what Claude writes is few tokens but dear${sinceNote}.</p>
        <div class="segrow"><span class="segname">Tokens</span>${seg(k=>({cr:R.cr,cw:R.cw,inp:R.inp,out:R.out})[k],volT,tok)}<span class="segtot">${tok(volT)}</span></div>
        <div class="segrow"><span class="segname">Value</span>${seg(k=>costOf[k],costT,money)}<span class="segtot">${money(costT)}</span></div>
        <div class="ulegend seglegend">${TYPES.map(([k,n])=>`<span><span class="fdot s-${k}"></span>${n}: <b>${pct(({cr:R.cr,cw:R.cw,inp:R.inp,out:R.out})[k],volT)}</b> of tokens, <b>${pct(costOf[k],costT)}</b> of value</span>`).join('')}</div></div>
      <div class="ucard"><h3>Per model</h3><p>${hasHist?'Partly estimated. ':''}Hover for details.</p><div class="hbars">
        ${mRows.filter(r=>r[1].val>0).sort((a,b)=>b[1].val-a[1].val).map(([m,x])=>`<div class="hrow" data-tip="${esc(`${modelName(m)||m}: ${money(x.val)}${x.est?' (partly estimated)':''}`)}"><span class="lab">${famDot(famOf(m))}<span>${esc(modelName(m)||m)}</span></span><span class="track"><i class="f-${famOf(m).toLowerCase()}" style="width:${x.val/vMax*100}%"></i></span><span class="val">${money(x.val)}</span></div>`).join('')}
        ${bg?`<div class="hrow" data-tip="${esc('Requests Claude Code makes in the background, which never appear in a transcript (for example to name sessions)')}"><span class="lab"><span class="fdot f-other"></span><span>Background</span></span><span class="track"><i class="f-other" style="width:${bg/vMax*100}%"></i></span><span class="val">${money(bg)}</span></div>`:''}</div></div></div></section>`;

  // The period in one sentence, at the top. Messages, sessions and replies only come from the transcripts, so when the
  // period reaches back further it says since when.
  const replies=days.reduce((a,d)=>a+(d.T?.replies||0),0),when=hasHist?`Since ${esc(since)}`:P==='all'?'Since your first session':`In the last ${nDays} days`;
  const summary=`<p class="usum">${when} you sent <b>${T.prompts.toLocaleString()}</b> message${T.prompts===1?'':'s'} in <b>${sessionsIn.length.toLocaleString()}</b> session${sessionsIn.length===1?'':'s'}. Claude replied <b>${replies.toLocaleString()}</b> time${replies===1?'':'s'}, wrote <b>${tok(R.out)}</b> tokens and read <b>${tok(readAll)}</b>.</p>`;

  // The numbers per day as a table, for screen readers (the charts are pictures to them)
  const srTable=`<div class="sr"><table><caption>${esc(label)}, per day</caption><tr><th>Day</th><th>Your messages</th><th>Tokens</th><th>Written</th><th>Read</th><th>Working time</th><th>API value</th></tr>${days.filter(d=>d.act||d.tok).map(d=>`<tr><td>${esc(fmtDay(d.t))}</td><td>${d.prompts??'unknown'}</td><td>${tok(d.tok)}</td><td>${d.out!=null?tok(d.out):'unknown'}</td><td>${d.read!=null?tok(d.read):'unknown'}</td><td>${d.work!=null?dur(d.work):'unknown'}</td><td>${money(d.val)}${d.src==='h'?' (estimated)':''}</td></tr>`).join('')}</table></div>`;

  $('usage').innerHTML=`<div class="home-in usage-in">
    <div class="u-top"><h1>Usage</h1>
      <div class="seg" role="group" aria-label="Period">${[['7','7 days'],['30','30 days'],['90','90 days'],['all','All time']].map(([k,l])=>`<button data-period="${k}" aria-pressed="${k===P}">${l}</button>`).join('')}</div>
      <button class="btn" data-act="usage-refresh"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.7h-2.7"/></svg>Refresh</button>
      <span class="u-upd">Updated ${esc(new Date(usageAt).toLocaleTimeString())}</span></div>
    ${summary}
    ${hasHist?`<p class="unote">Before ${esc(since)} the numbers come from Claude Code's <code>/stats</code> (${H.asOf?`as of ${esc(fmtDay(kt(H.asOf),{day:'numeric',month:'short'}))}; `:''}it updates when you open it): for those days only activity, tokens per model and value are known. <code>/stats</code> counts a reply once for each line it's stored in, so its token numbers are about twice too high; this page corrects for that.</p>`:''}
    ${tokens}${overtime}${activity}${modelsSec}${placesSec}${toolsSec}${valueSec}${srTable}
  </div>`;
}
// Hovering a day in one of the "Over time" charts shows that day in all of them
document.addEventListener('pointerover',e=>{
  const b=e.target.closest?.('#usage .mult .bar[data-i]'),on=document.querySelectorAll('#usage .mult .bar.hi');
  if(b&&on[0]?.dataset.i===b.dataset.i)return;
  on.forEach(x=>x.classList.remove('hi'));
  if(b)document.querySelectorAll(`#usage .mult .bar[data-i="${b.dataset.i}"]`).forEach(x=>x.classList.add('hi'));
});
// Refresh button: the arrow spins while the numbers load, then the "Updated" time lights up briefly
async function refreshUsage(btn){btn.classList.add('busy');btn.disabled=true;await loadUsage(600);$('usage').querySelector('.u-upd')?.classList.add('fresh')}
