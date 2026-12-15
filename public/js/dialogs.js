/* ---------- Dialogs ---------- */
function openModal(title,sub,html){$('mtitle').textContent=title;$('msub').innerHTML=sub||'';$('mbody').innerHTML=html;$('mbody').scrollTop=0;if(!$('modal').open)$('modal').showModal()}
// One file Claude changed, three ways: each edit in order, the whole file before → now, or the original file
let chg=null; // {path, edits html, before/after data once loaded}
// Each change in order, from the session and its subagents (collected in changes.js), as Claude Code saved it
function showChanges(p){
  const list=(CH?.edits||[]).filter(x=>x.path===p&&!(x.bad&&!x.byCmd)).sort((a,b)=>(a.end||a.start)-(b.end||b.start)); // rejected edits changed nothing
  const items=list.map(x=>{
    const go=x.agent?`<button class="btn small" data-act="subagent" data-agent="${esc(x.agent.id)}" style="margin-left:auto">Open the subagent</button>`
      :`<button class="btn small" data-act="jump" data-id="${esc(x.id)}" style="margin-left:auto">Show in conversation</button>`;
    const title=x.byCmd?`${x.wrote?'Created':x.gone?'Deleted':'Changed'} by a command`:x.tool==='Write'?(x.hunks?'Rewrote the whole file':'Wrote the whole file'):x.tool;
    const c=x.byCmd&&CH.cmds.find(k=>k.id===x.id);
    const notes=[x.agent&&`By a subagent: ${x.agent.desc}`,c&&(c.desc||c.cmd.split('\n')[0].slice(0,160)),
      x.userModified&&'You edited Claude\'s change before accepting it. This is what was saved.'].filter(Boolean).map(t=>`<p class="note">${esc(t)}</p>`).join('');
    const i=x.input||{},code=`<pre class="code"${hlAttr(langOf(p))}>`;
    const body=x.hunks?.length?hunksHtml(x):x.noDiff?(x.gone?'':'<p class="note">Claude Code saved no diff for this change: it isn\'t a text file, or it\'s too big.</p>')
      :x.tool==='Write'?`${code}${diff('',i.content)}</pre>`:x.tool==='MultiEdit'?`${code}${(i.edits||[]).map(e=>diff(e?.old_string,e?.new_string)).join('<hr>')}</pre>`
      :x.tool==='Edit'?`${code}${diff(i.old_string,i.new_string)}</pre>`:`<pre class="code" data-hl="json">${esc(JSON.stringify(i,null,2))}</pre>`;
    return `<div class="change"><h3>${title}<span>${x.end||x.start?esc(when(x.end||x.start)):''}</span>${go}</h3>${notes}${body}</div>`});
  chg={path:p,edits:items.join('')||'<p class="note">No changes found.</p>',ba:null};
  openModal(pathParts(relPath(p)).pop()||p,`${esc(tilde(p))} · ${plural(items.length,'change')} ${copyBtn(p,'Copy path')}`,
    `<div class="seg" role="group" aria-label="How to show the changes">${[['edits','Each edit'],['diff','Before → now'],['orig','Original']].map(([k,l])=>`<button data-chgview="${k}" aria-pressed="${k==='edits'}">${l}</button>`).join('')}</div><div id="chgBody">${chg.edits}</div>`);
}
async function chgView(v){
  document.querySelectorAll('[data-chgview]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.chgview===v)));
  const box=$('chgBody');if(v==='edits'){box.innerHTML=chg.edits;return}
  if(!chg.ba){box.innerHTML='<p class="note">Loading…</p>';const p=chg.path;
    try{chg.ba=await getJSON(`/api/before?id=${encodeURIComponent(cur)}&path=${encodeURIComponent(p)}`)}
    catch(e){chg.ba={error:e.message}}
    if(chg?.path!==p)return}
  const r=chg.ba,cant=x=>x?.binary?'it isn\'t a text file':x?.tooBig?'it is too big to show':'';
  if(r.error){box.innerHTML=`<p class="note">${esc(r.error)}. Claude Code saves originals (for /rewind) only for files changed with Edit or Write, not for ones only commands changed. For those, "Each edit" shows what was recorded.</p>`;return}
  if(v==='orig'){
    box.innerHTML=r.created?'<p class="note">Claude created this file in this session, so there was no original.</p>'
      :!r.before?'<p class="note">The saved original of this file is gone (Claude Code may have cleaned it up).</p>'
      :cant(r.before)?`<p class="note">Can't show the original: ${cant(r.before)}.</p>`
      :`<p class="note">The file as it was before Claude's first change in this session.</p><pre class="code"${hlAttr(langOf(chg.path))}>${esc(r.before.text)}</pre>`;return}
  // Before → now
  const why=cant(r.before)||cant(r.now);if(why){box.innerHTML=`<p class="note">Can't compare: ${why}.</p>`;return}
  if(!r.created&&!r.before){box.innerHTML='<p class="note">The saved original of this file is gone (Claude Code may have cleaned it up).</p>';return}
  const a=r.created?[]:r.before.text.split('\n'),b=r.now?r.now.text.split('\n'):[],ops=lineDiff(a,b);
  if(!ops){box.innerHTML='<p class="note">This file changed too much to compare line by line. Use "Original" to see how it was.</p>';return}
  const add=ops.filter(o=>o[0]==='+').length,del=ops.filter(o=>o[0]==='-').length;
  const what=r.created?(r.now?'Claude created this file in this session, so every line is new. Shown as it is on disk now.':'Claude created this file in this session, and it doesn\'t exist anymore.')
    :r.now?'Before Claude\'s first change in this session → as it is on disk now (this includes any later changes, also your own).':'Before Claude\'s first change in this session → the file doesn\'t exist anymore.';
  box.innerHTML=`<p class="note">${what} <span class="plus">+${add}</span> <span class="minus">−${del}</span> lines.</p>${diffHtml(ops,langOf(chg.path))}`;
}
// Line-by-line diff (longest common subsequence after trimming the identical start and end). null if too big.
function lineDiff(a,b){
  let s=0;while(s<a.length&&s<b.length&&a[s]===b[s])s++;
  let ea=a.length,eb=b.length;while(ea>s&&eb>s&&a[ea-1]===b[eb-1]){ea--;eb--}
  const n=ea-s,m=eb-s,W=m+1;if(n*m>4e6)return null;
  const L=new Uint16Array((n+1)*W);
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i*W+j]=a[s+i]===b[s+j]?L[(i+1)*W+j+1]+1:Math.max(L[(i+1)*W+j],L[i*W+j+1]);
  const out=[];for(let k=0;k<s;k++)out.push([' ',a[k]]);
  let i=0,j=0;
  while(i<n&&j<m){if(a[s+i]===b[s+j]){out.push([' ',a[s+i]]);i++;j++}else if(L[(i+1)*W+j]>=L[i*W+j+1])out.push(['-',a[s+i++]]);else out.push(['+',b[s+j++]])}
  while(i<n)out.push(['-',a[s+i++]]);while(j<m)out.push(['+',b[s+j++]]);
  for(let k=ea;k<a.length;k++)out.push([' ',a[k]]);
  return out;
}
// Changed lines with 3 lines of context; longer unchanged stretches fold into "N unchanged lines" you can open
function diffHtml(ops,lang=''){
  const line=([t,s])=>t==='+'?`<span class="add">${esc(s)}</span>`:t==='-'?`<span class="del">${esc(s)}</span>`:`<span class="same">${esc(s)}</span>`;
  let html='',k=0;
  while(k<ops.length){
    if(ops[k][0]!==' '){html+=line(ops[k++]);continue}
    let e=k;while(e<ops.length&&ops[e][0]===' ')e++;
    const run=ops.slice(k,e),head=k===0?0:3,tail=e===ops.length?0:3;
    if(run.length>head+tail+2)html+=run.slice(0,head).map(line).join('')+`<details class="fold"><summary>${run.length-head-tail} unchanged lines</summary>${run.slice(head,run.length-tail).map(line).join('')}</details>`+run.slice(run.length-tail).map(line).join('');
    else html+=run.map(line).join('');
    k=e;
  }
  return `<pre class="code"${hlAttr(lang)}>${html}</pre>`;
}
// A subagent's own transcript, drawn with the same view mode as the main conversation
async function showSubagent(agent){
  openModal('Subagent','Loading…','');
  let r;try{r=await getJSON(`/api/subagent?id=${encodeURIComponent(cur)}&agent=${encodeURIComponent(agent)}`)}catch(e){$('mbody').innerHTML=`<p class="note err">${esc(e.message)}</p>`;return}
  $('mtitle').textContent=r.description||'Subagent';
  $('msub').textContent=[r.agentType,r.model&&`model ${r.model}`,r.effort&&`effort ${r.effort}`,plural(r.lines.length,'entry')].filter(Boolean).join(' · ');
  const col=el('div','col');col.style.padding='0';$('mbody').innerHTML='';$('mbody').appendChild(col);drawInto(col,r.lines);
}
const SHORTCUTS=[['/','Search sessions'],['J / K','Next / previous of your messages'],['Ctrl+O','Switch view: Answers only, Normal, Full context'],['D','Show or hide session details'],
  ['O','Overview'],['U','Usage'],['S','Claude setup'],['I','About this app'],['?','This list'],['Esc','Close a dialog, or clear the search']];
