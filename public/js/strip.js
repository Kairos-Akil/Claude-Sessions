/* ---------- Scrolling and the message strip ---------- */
let stick=false,rafPending=false,curTick=-1;
function onChatScroll(){
  if(!mainR)return;const c=$('chat'),P=mainR.hist.prompts;stick=c.scrollHeight-c.scrollTop-c.clientHeight<80;
  if(stick)$('jump').classList.add('hidden');
  // The current message is the last one of yours whose top has scrolled past the upper part of the view
  let i=-1;const top=c.scrollTop+c.clientHeight*.3;
  for(let k=0;k<P.length;k++){if(P[k].el.offsetTop<=top)i=k;else break}
  if(i<0&&P.length)i=0;
  if(i!==curTick){curTick=i;const ticks=$('strip').children;
    for(let k=0;k<ticks.length;k++){ticks[k].classList.toggle('on',k===i);ticks[k].tabIndex=k===i?0:-1}
    document.querySelectorAll('#rail .tl-b').forEach(b=>b.classList.toggle('on',+b.dataset.i===i)); // the timeline follows along
    // Keep the address bar and the saved spot on the message you're reading (replaceState doesn't add history steps)
    if(posReady&&cur){const n=i+1;history.replaceState(null,'',n>1?`#${cur}/m${n}`:`#${cur}`);savePos(cur,n)}}
  $('stripPos').textContent=P.length?`${i+1} of ${P.length}`:'';
}
$('chat').addEventListener('scroll',()=>{if(!rafPending){rafPending=true;requestAnimationFrame(()=>{rafPending=false;onChatScroll()})}});
function updStrip(){$('stripWrap').classList.toggle('hidden',!mainR.hist.prompts.length);curTick=-2;onChatScroll()}
function jumpTo(i){const P=mainR?.hist.prompts||[];const p=P[Math.max(0,Math.min(P.length-1,i))];if(p)p.el.scrollIntoView({block:'start',behavior:smooth()})}
const strip=$('strip');
strip.addEventListener('click',e=>{const t=e.target.closest('.tick');if(t)jumpTo(+t.dataset.i)});
strip.addEventListener('keydown',e=>{const t=e.target.closest('.tick');if(!t)return;
  const n=strip.children.length,i=+t.dataset.i,to={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:n-1}[e.key];
  if(to==null)return;e.preventDefault();const next=strip.children[Math.max(0,Math.min(n-1,to))];
  [...strip.children].forEach(x=>x.tabIndex=-1);next.tabIndex=0;next.focus()});
function showTip(t){const p=mainR.hist.prompts[+t.dataset.i];if(!p)return;const tip=$('tip');
  tip.innerHTML=`<b>${+t.dataset.i+1}</b>${esc(p.text)}`;tip.classList.remove('hidden');
  const r=t.getBoundingClientRect(),w=tip.offsetWidth;tip.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';tip.style.top=(r.bottom+6)+'px'}
const hideTip=()=>$('tip').classList.add('hidden');
strip.addEventListener('pointerover',e=>{const t=e.target.closest('.tick');if(t)showTip(t)});
strip.addEventListener('pointerleave',hideTip);
strip.addEventListener('focusin',e=>{const t=e.target.closest('.tick');if(t)showTip(t)});
strip.addEventListener('focusout',hideTip);

