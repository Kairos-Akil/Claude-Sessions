/* ---------- Dialogs ---------- */
function openModal(title,sub,html){$('mtitle').textContent=title;$('msub').innerHTML=sub||'';$('mbody').innerHTML=html;$('mbody').scrollTop=0;if(!$('modal').open)$('modal').showModal()}
// One file Claude changed, three ways: each edit in order, the whole file before → now, or the original file
let chg=null; // {path, edits html, before/after data once loaded}
function showChanges(p){
  const items=[];
  for(const m of lines){if(m.type!=='assistant'||!Array.isArray(m.message?.content))continue;
    for(const b of m.message.content){const i=b?.input||{};if(b?.type!=='tool_use'||!EDIT_TOOLS.has(b.name)||(i.file_path||i.notebook_path)!==p||RA?.bad.has(b.id))continue; // rejected or failed: nothing changed
      const ts=Date.parse(m.timestamp)||0;
      const body=b.name==='Write'?diff('',i.content):b.name==='MultiEdit'?(i.edits||[]).map(e=>diff(e?.old_string,e?.new_string)).join('<hr>'):b.name==='Edit'?diff(i.old_string,i.new_string):esc(JSON.stringify(i,null,2));
      items.push(`<div class="change"><h3>${b.name==='Write'?'Wrote the whole file':b.name}<span>${ts?esc(when(ts)):''}</span><button class="btn small" data-act="jump" data-id="${esc(b.id)}" style="margin-left:auto">Show in conversation</button></h3><pre class="code">${body}</pre></div>`)}}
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
  if(r.error){box.innerHTML=`<p class="note">${esc(r.error)}. Claude Code saves originals (for /rewind) only for files it changed in a session.</p>`;return}
  if(v==='orig'){
    box.innerHTML=r.created?'<p class="note">Claude created this file in this session, so there was no original.</p>'
      :!r.before?'<p class="note">The saved original of this file is gone (Claude Code may have cleaned it up).</p>'
      :cant(r.before)?`<p class="note">Can't show the original: ${cant(r.before)}.</p>`
      :`<p class="note">The file as it was before Claude's first change in this session.</p><pre class="code">${esc(r.before.text)}</pre>`;return}
  // Before → now
  const why=cant(r.before)||cant(r.now);if(why){box.innerHTML=`<p class="note">Can't compare: ${why}.</p>`;return}
  if(!r.created&&!r.before){box.innerHTML='<p class="note">The saved original of this file is gone (Claude Code may have cleaned it up).</p>';return}
  const a=r.created?[]:r.before.text.split('\n'),b=r.now?r.now.text.split('\n'):[],ops=lineDiff(a,b);
  if(!ops){box.innerHTML='<p class="note">This file changed too much to compare line by line. Use "Original" to see how it was.</p>';return}
  const add=ops.filter(o=>o[0]==='+').length,del=ops.filter(o=>o[0]==='-').length;
  const what=r.created?(r.now?'Claude created this file in this session, so every line is new. Shown as it is on disk now.':'Claude created this file in this session, and it doesn\'t exist anymore.')
    :r.now?'Before Claude\'s first change in this session → as it is on disk now (this includes any later changes, also your own).':'Before Claude\'s first change in this session → the file doesn\'t exist anymore.';
  box.innerHTML=`<p class="note">${what} <span class="plus">+${add}</span> <span class="minus">−${del}</span> lines.</p>${diffHtml(ops)}`;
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
function diffHtml(ops){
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
  return `<pre class="code">${html}</pre>`;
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
