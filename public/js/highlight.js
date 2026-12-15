/* ---------- Syntax colours for code ---------- */
// A small highlighter of our own, no library: it colours comments, strings, numbers, keywords, function and type names,
// and a few things per language (shell commands, flags and $variables, HTML tags, JSON and YAML keys, CSS properties).
// Made for reading code comfortably, not a parser: rare constructs (regex literals, nested template strings) stay plain.
// Code is marked with data-hl="<family>" when it's drawn, and only gets its colours once it's on screen (bottom of
// this file): a long session holds thousands of code blocks, most of them folded away.

// File extensions and ```labels → language family
const HL_ALIAS={js:'js',jsx:'js',mjs:'js',cjs:'js',ts:'js',tsx:'js',mts:'js',javascript:'js',typescript:'js',node:'js',
  json:'json',jsonc:'json',jsonl:'json',json5:'json',
  py:'py',python:'py',pyw:'py',gd:'py',gdscript:'py',rb:'py',ruby:'py',
  sh:'sh',bash:'sh',zsh:'sh',shell:'sh',console:'sh',fish:'sh',ksh:'sh',terminal:'sh',ps1:'sh',powershell:'sh',bat:'sh',cmd:'sh',
  css:'css',scss:'css',less:'css',html:'html',htm:'html',xml:'html',svg:'html',vue:'html',svelte:'html',astro:'html',
  yaml:'yaml',yml:'yaml',toml:'yaml',ini:'yaml',cfg:'yaml',conf:'yaml',env:'yaml',properties:'yaml',tscn:'yaml',tres:'yaml',godot:'yaml',
  c:'c',h:'c',cpp:'c',cc:'c',cxx:'c',hpp:'c',cs:'c',java:'c',kt:'c',kts:'c',go:'c',rs:'c',rust:'c',swift:'c',dart:'c',php:'c',scala:'c',
  glsl:'c',gdshader:'c',shader:'c',hlsl:'c',wgsl:'c',zig:'c',sql:'sql',lua:'lua'};
// Files known by name rather than extension
const HL_NAMES={makefile:'sh',dockerfile:'sh','.bashrc':'sh','.zshrc':'sh','.profile':'sh','.env':'yaml','.gitignore':'yaml','.gitattributes':'yaml'};
function langOf(path){
  const name=String(path||'').split(/[\\/]/).pop().toLowerCase();
  return HL_NAMES[name]||HL_ALIAS[name.includes('.')?name.slice(name.lastIndexOf('.')+1):'']||'';
}
const hlAttr=lang=>{const f=HL_ALIAS[String(lang||'').toLowerCase()];return f?` data-hl="${f}"`:''}; // a family is its own alias

const KW=s=>new Set(s.split(' '));
const HL_LANGS={
  js:{line:'//',block:['/*','*/'],str:'\'"`',multi:'`',caps:true,
    kw:KW('async await break case catch class const continue debugger default delete do else enum export extends finally for from function get if implements import in instanceof interface let new of return set static switch throw try type typeof var void while with yield as declare namespace abstract readonly private protected public keyof satisfies'),
    lit:KW('true false null undefined NaN Infinity this super')},
  json:{str:'"',lit:KW('true false null'),keys:true},
  py:{line:'#',str:'\'"',triple:true,caps:true,deco:true,
    kw:KW('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case func var const signal extends class_name onready export enum static tool preload setget end do module unless elsif begin rescue ensure then require'),
    lit:KW('True False None self true false null nil')},
  sh:{line:'#',str:'\'"',multi:'\'"',shell:true,dash:true,
    kw:KW('if then else elif fi for in do done while until case esac function return local export source exit set unset readonly declare eval exec trap shift break continue select')},
  css:{block:['/*','*/'],str:'\'"',css:true,dash:true,kw:KW('important media import supports keyframes font-face layer container')},
  yaml:{line:'#',str:'\'"',keys:true,dash:true,lit:KW('true false null yes no on off')},
  c:{line:'//',block:['/*','*/'],str:'\'"`',caps:true,deco:true,
    kw:KW('auto break case catch char class const continue default delete do double else enum extern final finally float for fn func go goto if impl implements import int interface let long loop match mod mut namespace new package private protected public pub return short signed sizeof static struct switch template throw throws trait try typedef typename union unsigned use using var virtual void volatile where while defer chan select range type override sealed val when fun object inline suspend bool string uniform varying shader_type vec2 vec3 vec4 mat4 async await'),
    lit:KW('true false null nil None NULL nullptr self this super')},
  sql:{line:'--',block:['/*','*/'],str:'\'"',nocase:true,
    kw:KW('select from where insert into values update set delete create table drop alter add index primary key foreign references join left right inner outer full on as and or not is in like between order by group having limit offset distinct union all case when then else end begin commit rollback default unique check exists returning with view trigger'),
    lit:KW('null true false')},
  lua:{line:'--',str:'\'"',kw:KW('and break do else elseif end for function goto if in local not or repeat return then until while'),lit:KW('true false nil self')},
};

// The text cut into [class, text] pieces (class '' = uncoloured)
function hlTokens(src,L){
  const out=[],n=src.length;let i=0,plain='',cmd=true,depth=0;
  const push=(c,t)=>{if(plain){out.push(['',plain]);plain=''}out.push([c,t])};
  const at=(re)=>{re.lastIndex=i;return re.exec(src)?.[0]};
  const word=L.dash?(L.css?/-{0,2}[A-Za-z_][\w-]*/y:/[A-Za-z_][\w-]*/y):/[A-Za-z_$][\w$]*/y;
  const lineStart=()=>{const b=src.lastIndexOf('\n',i-1)+1;return /^\s*(-\s+)?$/.test(src.slice(b,i))};
  while(i<n){
    const ch=src[i],prev=src[i-1]||'\n';
    if(L.block&&src.startsWith(L.block[0],i)){let e=src.indexOf(L.block[1],i+2);e=e<0?n:e+L.block[1].length;push('com',src.slice(i,e));i=e;continue}
    if(L.line&&src.startsWith(L.line,i)&&(!L.shell||/\s/.test(prev))&&!(L.line==='//'&&prev===':')){ // not the // in http://
      let e=src.indexOf('\n',i);if(e<0)e=n;push('com',src.slice(i,e));i=e;continue}
    if(L.str&&L.str.includes(ch)&&!(L.shell&&ch==='\''&&/\w/.test(prev))){
      const q=L.triple&&src.startsWith(ch+ch+ch,i)?ch+ch+ch:ch,multi=q.length>1||(L.multi||'').includes(ch);let j=i+q.length;
      while(j<n){if(src[j]==='\\'&&!(L.shell&&q==='\'')){j+=2;continue}if(src.startsWith(q,j)){j+=q.length;break}if(src[j]==='\n'&&!multi)break;j++}
      j=Math.min(j,n);const t=src.slice(i,j);i=j;
      push(L.keys&&/^[ \t]*:/.test(src.slice(j,j+12))?'attr':'str',t);continue}
    if(L.shell&&ch==='$'){const v=at(/\$(\{[^}\n]*\}|[A-Za-z_]\w*|[0-9#?@*!$-])/y);if(v){push('var',v);i+=v.length;cmd=false;continue}}
    if(L.shell&&ch==='-'&&/[\s=]/.test(prev)){const f=at(/--?[A-Za-z0-9][\w-]*/y); /* -v, --amend, -50 */if(f){push('attr',f);i+=f.length;continue}}
    if(L.css&&ch==='#'&&depth>0){const h=at(/#[\da-fA-F]{3,8}\b/y);if(h){push('num',h);i+=h.length;continue}}
    if(/\d/.test(ch)&&!/[\w$.-]/.test(prev)||ch==='.'&&/\d/.test(src[i+1]||'')&&!/[\w$)\]]/.test(prev)){
      const v=at(L.css?/\d*\.?\d+(?:[a-z]+|%)?/y:/0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?/y); // CSS: with its unit
      if(v){push('num',v);i+=v.length;continue}}
    if((L.deco||L.css)&&ch==='@'){const d=at(/@[\w.-]+/y);if(d){push(L.css?'kw':'attr',d);i+=d.length;continue}}
    if(/[A-Za-z_$-]/.test(ch)){const w=at(word);if(w){
      const key=L.nocase?w.toLowerCase():w,after=src.slice(i+w.length,i+w.length+12);let c='';
      if(L.shell){
        if(cmd&&/^=/.test(after)){ // NAME=value before a command: the value isn't the command
          push('var',w);i+=w.length;const v=at(/=(?:"[^"\n]*"|'[^'\n]*'|[^\s;|&]*)/y);push(/^=["']/.test(v)?'str':'',v);i+=v.length;continue}
        if(L.kw.has(w)){c='kw';cmd=/^(then|do|else|elif|if|while|until|in)$/.test(w)}
        else if(cmd){c='fn';cmd=/^(sudo|time|env|exec|nohup|xargs|command|builtin|nice|timeout)$/.test(w)}}
      else if(L.css){ // a selector if a { comes before the next ; or }, a property if a : follows, otherwise a value
        const next=/[{;}]/.exec(src.slice(i,i+300))?.[0];
        if(/^\(/.test(after))c='fn';else if(L.kw.has(w))c='kw';else if(next==='{')c='tag';else if(/^\s*:/.test(after))c='attr'}
      else if(L.keys&&lineStart()&&/^\s*[:=]/.test(after))c='attr';
      else if(L.kw?.has(key))c='kw';
      else if(L.lit?.has(key))c='lit';
      else if(L.caps&&/^[A-Z][a-z]/.test(w))c='type';
      else if(/^\s?\(/.test(after))c='fn';
      if(c)push(c,w);else plain+=w;i+=w.length;continue}}
    if(L.shell&&/[\n|;&(`{]/.test(ch))cmd=true;
    if(L.css){if(ch==='{')depth++;else if(ch==='}')depth=Math.max(0,depth-1)}
    plain+=ch;i++;
  }
  if(plain)out.push(['',plain]);
  return out;
}
// HTML and XML: tags, attributes and their values, comments; what's inside <script> and <style> as JS and CSS
function hlMarkup(src){
  const out=[],n=src.length;let i=0,text='';
  const push=(c,t)=>{if(text){out.push(['',text]);text=''}out.push([c,t])};
  while(i<n){
    if(src.startsWith('<!--',i)){let e=src.indexOf('-->',i+4);e=e<0?n:e+3;push('com',src.slice(i,e));i=e;continue}
    const m=src[i]==='<'&&/^<\/?[A-Za-z!?][\w:.-]*/.exec(src.slice(i,i+80));
    if(!m){text+=src[i++];continue}
    push('tag',m[0]);i+=m[0].length;
    while(i<n&&src[i]!=='>'){
      const a=/^\s+|^[^\s=>\/"']+|^=|^"[^"]*"?|^'[^']*'?|^\//.exec(src.slice(i,i+2000))[0];
      push(/^\s|^=|^\//.test(a)?'':/^["']/.test(a)?'str':'attr',a);i+=a.length}
    if(i<n){push('tag','>');i++}
    const inner=/^<(script|style)\b/i.exec(m[0]);
    if(inner&&!m[0].startsWith('</')){const e=src.toLowerCase().indexOf('</'+inner[1].toLowerCase(),i),stop=e<0?n:e;
      out.push(...hlTokens(src.slice(i,stop),HL_LANGS[inner[1].toLowerCase()==='style'?'css':'js']));i=stop}
  }
  if(text)out.push(['',text]);
  return out;
}
// One HTML string per line (a piece that spans lines, like a block comment, is coloured on each of them)
function hlLines(src,family){
  const toks=family==='html'?hlMarkup(src):HL_LANGS[family]?hlTokens(src,HL_LANGS[family]):[['',src]],lines=[''];
  for(const[c,t]of toks)t.split('\n').forEach((p,k)=>{if(k)lines.push('');if(p)lines[lines.length-1]+=c?`<span class="h-${c}">${esc(p)}</span>`:esc(p)});
  return lines;
}

// Colour one marked element. Three kinds: a diff (lines as span.add/.del/.same: the old and the new side are each
// coloured as a whole, so a comment or string that spans lines stays right), a file shown with line numbers in front
// (what the Read tool returns), and plain code.
const HL_MAX=300e3; // bigger texts stay plain
const LN_RE=/^(\s*\d+(?:\t|→))/;
function hlApply(el){
  const family=el.dataset.hl;if(!family||el.dataset.hlDone)return;el.dataset.hlDone='1';
  const rows=[...el.querySelectorAll('span.add,span.del,span.same')];
  if(rows.length){
    const old=rows.filter(r=>!r.classList.contains('add')),now=rows.filter(r=>!r.classList.contains('del'));
    if(rows.reduce((s,r)=>s+r.textContent.length,0)>HL_MAX)return;
    const a=hlLines(old.map(r=>r.textContent).join('\n'),family),b=hlLines(now.map(r=>r.textContent).join('\n'),family);
    let ia=0,ib=0;
    for(const r of rows){if(r.classList.contains('add'))r.innerHTML=b[ib++]??'';else{r.innerHTML=a[ia++]??'';if(r.classList.contains('same'))ib++}}
    return}
  const text=el.textContent;if(!text||text.length>HL_MAX)return;
  if('hlLn' in el.dataset){
    const L=text.split('\n'),pre=L.map(l=>LN_RE.exec(l)?.[0]||''),body=hlLines(L.map((l,k)=>l.slice(pre[k].length)).join('\n'),family);
    el.innerHTML=body.map((h,k)=>(pre[k]?`<span class="h-ln">${esc(pre[k])}</span>`:'')+h).join('\n');return}
  el.innerHTML=hlLines(text,family).join('\n');
}
// Only what's on screen (or about to be): code in folded tool calls gets its colours when you open them
const hlSeen=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){hlSeen.unobserve(e.target);hlApply(e.target)}},{rootMargin:'800px 0px'});
new MutationObserver(ms=>{for(const m of ms)for(const nd of m.addedNodes){if(nd.nodeType!==1)continue;
  if(nd.matches('[data-hl]'))hlSeen.observe(nd);for(const x of nd.querySelectorAll('[data-hl]'))hlSeen.observe(x)}})
  .observe(document.body,{childList:true,subtree:true});
