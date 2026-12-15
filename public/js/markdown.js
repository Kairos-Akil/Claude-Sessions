/* ---------- Markdown ---------- */
// A small Markdown renderer. Everything is HTML-escaped first, and only known patterns then become tags,
// so a reply can never inject its own HTML into this page.
function mdInline(s){
  if(s.length>10000)return esc(s); // a huge single line: show it plainly instead of risking slow pattern matching
  const keep=[],stash=h=>`\u0000${keep.push(h)-1}\u0000`; // finished pieces are parked so later rules can't touch them
  const link=(u,t)=>stash(`<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`);
  return esc(s)
    .replace(/`([^`\n]+)`/g,(_,c)=>stash(`<code>${c}</code>`))
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,(_,t,u)=>link(u,t))
    .replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g,(_,u)=>link(u,u))
    .replace(/(^|[\s(])(https?:\/\/[^\s<]*[^\s<.,;:!?)])/g,(_,p,u)=>p+link(u,u))
    .replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g,'<strong>$1</strong>')
    .replace(/__(?=\S)([^\n]*?\S)__/g,'<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])?\*(?![*\w])/g,(m,p,t)=>t===undefined?m:`${p}<em>${t}</em>`)
    .replace(/~~(?=\S)([^\n]*?\S)~~/g,'<del>$1</del>')
    .replace(/\u0000(\d+)\u0000/g,(_,i)=>keep[i]);
}
const codeBlock=(code,lang)=>`<div class="codeblock"><div class="ch"><span>${esc(lang||'code')}</span>${copyBtn(code)}</div><pre><code${hlAttr(lang)}>${esc(code)}</code></pre></div>`;
const LI=/^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/,HR=/^\s{0,3}([-*_])(\s*\1){2,}\s*$/,FENCE=/^\s*(`{3,}|~{3,})\s*([\w+#.-]*)/;
const TSEP=/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
let mdDepth=0; // quotes and lists render recursively; deep nesting is shown as plain text instead of recursing further
function md(src){
  if(mdDepth>20)return `<p>${esc(src)}</p>`;
  mdDepth++;try{return mdBody(src)}finally{mdDepth--}
}
function mdBody(src){
  const L=String(src??'').replace(/\r\n?/g,'\n').split('\n'),out=[];let para=[],i=0,m;
  const flush=()=>{if(para.length)out.push(`<p>${para.map(mdInline).join('<br>')}</p>`);para=[]};
  while(i<L.length){
    const l=L[i];
    if(m=FENCE.exec(l)){flush();const end=m[1],code=[];i++;
      while(i<L.length&&!L[i].trim().startsWith(end))code.push(L[i++]);i++;
      out.push(codeBlock(code.join('\n'),m[2]));continue}
    if(!l.trim()){flush();i++;continue}
    if(m=/^\s{0,3}(#{1,6})\s+(.*?)[\s#]*$/.exec(l)){flush();const h=Math.min(m[1].length+2,6);out.push(`<h${h}>${mdInline(m[2])}</h${h}>`);i++;continue}
    if(HR.test(l)){flush();out.push('<hr>');i++;continue}
    if(/^\s{0,3}>/.test(l)){flush();const q=[];while(i<L.length&&/^\s{0,3}>/.test(L[i]))q.push(L[i++].replace(/^\s{0,3}>\s?/,''));
      out.push(`<blockquote>${md(q.join('\n'))}</blockquote>`);continue}
    if(l.includes('|')&&/[|]/.test(L[i+1]||'')&&TSEP.test(L[i+1])){flush();
      const cells=r=>r.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(c=>c.trim());
      const al=cells(L[i+1]).map(c=>c.endsWith(':')?(c.startsWith(':')?'center':'right'):'');
      const cell=(tag,c,k)=>`<${tag}${al[k]?` style="text-align:${al[k]}"`:''}>${mdInline(c)}</${tag}>`;
      let h=`<table><thead><tr>${cells(l).map((c,k)=>cell('th',c,k)).join('')}</tr></thead><tbody>`;i+=2;
      while(i<L.length&&L[i].includes('|'))h+=`<tr>${cells(L[i++]).map((c,k)=>cell('td',c,k)).join('')}</tr>`;
      out.push(h+'</tbody></table>');continue}
    if(m=LI.exec(l)){flush();const blk=[],base=m[1].length,num=/\d/.test(m[2]);
      while(i<L.length){const x=L[i],n=LI.exec(x);
        if(n&&n[1].length<=base+1&&/\d/.test(n[2])!==num)break; // bullets → numbers (or back) starts a new list
        if(n||(x.trim()&&/^\s/.test(x)))blk.push(L[i++]); // an item, or an indented line belonging to one
        else if(!x.trim()&&/^(\s*([-*+]|\d{1,9}[.)])\s|\s+\S)/.test(L[i+1]||''))blk.push(L[i++]); // blank line inside the list
        else break}
      out.push(mdList(blk));continue}
    para.push(l);i++;
  }
  flush();return out.join('');
}
// Items at the list's own indent start a new <li>; deeper lines belong to the item above and are rendered recursively
function mdList(blk){
  const first=LI.exec(blk[0]),base=first[1].length,ordered=/\d/.test(first[2]),n=parseInt(first[2]);
  const items=[];
  for(const x of blk){const m=LI.exec(x);
    if(m&&m[1].length<=base+1)items.push({t:m[3],sub:[]});
    else items.at(-1).sub.push(x.replace(new RegExp(`^\\s{0,${base+3}}`),''))}
  const li=it=>{const c=/^\[([ xX])\]\s+/.exec(it.t);
    const t=c?`<span class="md-check">${c[1]===' '?'☐':'☑'}</span> ${mdInline(it.t.slice(c[0].length))}`:mdInline(it.t);
    const sub=it.sub.join('\n');return `<li>${t}${sub.trim()?md(sub):''}</li>`};
  const tag=ordered?'ol':'ul';
  return `<${tag}${ordered&&n!==1?` start="${n}"`:''}>${items.map(li).join('')}</${tag}>`;
}

