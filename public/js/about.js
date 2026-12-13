/* ---------- About this app: the README, behind the i next to the title ---------- */
// Fetched the first time the page opens, so after editing README.md a page reload shows the new text
let readme=null;
async function openAbout(){
  showPage('about','About this app');
  if(readme)return;
  $('aview').innerHTML='<p class="note">Loading…</p>';
  try{readme=(await getJSON('/api/readme')).content}catch(e){$('aview').innerHTML=`<p class="note err">Couldn't load the README: ${esc(e.message)}</p>`;return}
  $('aview').innerHTML=`<article class="md about">${md(readme.replace(/^# .*\n/,''))}</article>`; // its title is the page's title
}
