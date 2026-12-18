// Alexios Library shelf and page-turning reader. Adapted from "Alexios Library.html".
// LibraryPage.jsx supplies the books; nothing here talks to Supabase.
(function(){
const SHELL="<div id=\"shelfView\">\n<header class=\"hall\" style=\"padding-left:0;padding-right:0\">\n<svg viewBox=\"0 0 64 64\" aria-hidden=\"true\"><path d=\"M32 6c-9 9-9 21 0 30 9-9 9-21 0-30z\" fill=\"none\" stroke=\"var(--theme-accent,#d8b45c)\" stroke-width=\"2\"/><path d=\"M10 56h44M14 56V30M50 56V30M22 56V36M42 56V36M32 56V42\" stroke=\"var(--theme-accent,#d8b45c)\" stroke-width=\"2.4\" fill=\"none\"/><circle cx=\"32\" cy=\"20\" r=\"3\" fill=\"var(--theme-accent,#f3e2a8)\"/></svg>\n<div><h1>Alexios Library</h1><p>Books of Nocturne, from the stacks of Elthizar Academy and from wherever else they turned up. Choose a book to open it, then turn the pages.</p></div>\n</header>\n<div class=\"filters\" id=\"filters\" role=\"toolbar\" aria-label=\"Filter by where the book was found\"></div>\n<div class=\"shelf\" id=\"shelf\"></div>\n<div class=\"tools\"><button class=\"btn\" id=\"manageBtn\" aria-expanded=\"false\" aria-controls=\"manage\">Manage location tags</button></div>\n<section id=\"manage\" hidden aria-label=\"Manage location tags\"></section>\n</div>\n<div id=\"readerView\" hidden>\n<div class=\"rbar\"><button class=\"btn\" id=\"backBtn\">Back to the shelf</button><h2 id=\"rtitle\"></h2><button class=\"btn\" id=\"tocBtn\" hidden></button><div class=\"type-tools\" role=\"group\" aria-label=\"Book text size\"><button class=\"btn\" id=\"textDown\" type=\"button\" title=\"Decrease text size\" aria-label=\"Decrease text size\">A−</button><output id=\"textScaleValue\" aria-live=\"polite\">100%</output><button class=\"btn\" id=\"textUp\" type=\"button\" title=\"Increase text size\" aria-label=\"Increase text size\">A+</button></div><span class=\"count\" id=\"count\" aria-live=\"polite\"></span></div>\n<div class=\"stage\" id=\"stage\"><div class=\"book spread\" id=\"book\"><div class=\"slot L\" id=\"sL\"></div><div class=\"slot R\" id=\"sR\"></div></div></div>\n<div class=\"nav\"><button class=\"btn\" id=\"prevBtn\">Previous page</button><button class=\"btn solid\" id=\"nextBtn\">Turn the page</button></div>\n<p class=\"hint\">Click or tap a page, swipe, or use the arrow keys to turn. Escape returns to the shelf.</p>\n</div>";
const PENCIL=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><filter id="pencil" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/></filter></defs></svg>`;
const G='currentColor';
const star=(x,y,r)=>`<path d="M${x} ${y-r}L${x+r*.28} ${y-r*.28}L${x+r} ${y}L${x+r*.28} ${y+r*.28}L${x} ${y+r}L${x-r*.28} ${y+r*.28}L${x-r} ${y}L${x-r*.28} ${y-r*.28}Z" fill="${G}"/>`;
const MOTIF={
 primer:`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M58 14A34 34 0 1 0 86 70A27 27 0 1 1 58 14Z" fill="none" stroke="${G}" stroke-width="2.2"/>${star(80,22,5)}${star(90,40,3)}${star(70,8,2.5)}<path d="M20 84q30 14 60 0" fill="none" stroke="${G}" stroke-width="2"/><path d="M26 84v6M74 84v6" stroke="${G}" stroke-width="2"/></svg>`,
 ledger:(()=>{let s='';for(let i=0;i<18;i++){const a=i*20;s+=`<ellipse cx="50" cy="12" rx="4" ry="9" transform="rotate(${a} 50 50) rotate(25 50 12)" fill="none" stroke="${G}" stroke-width="1.6"/>`}return `<svg viewBox="0 0 100 100" aria-hidden="true">${s}<path d="M36 56l4-16 10 9 10-9 4 16z" fill="none" stroke="${G}" stroke-width="2"/><circle cx="40" cy="38" r="2" fill="${G}"/><circle cx="50" cy="46" r="2" fill="${G}"/><circle cx="60" cy="38" r="2" fill="${G}"/></svg>`})(),
 heroes:(()=>{let p=[],s='';for(let i=0;i<6;i++){const a=(i*60-90)*Math.PI/180;p.push([50+36*Math.cos(a),50+36*Math.sin(a)])}s+=`<path d="M${p[0]}L${p[2]}L${p[4]}Z M${p[1]}L${p[3]}L${p[5]}Z" fill="none" stroke="${G}" stroke-width="1.4"/>`;p.forEach(q=>s+=star(q[0],q[1],6));return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="none" stroke="${G}" stroke-width="2"/><circle cx="50" cy="50" r="40" fill="none" stroke="${G}" stroke-width=".8"/>${s}</svg>`})(),
 tide:(()=>{let s='';for(let i=0;i<8;i++){const a=i*45,l=i%2?24:40;s+=`<path d="M50 50L47 50L50 ${50-l}L53 50Z" transform="rotate(${a} 50 50)" fill="${G}" opacity="${i%2?.7:1}"/>`}return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="30" fill="none" stroke="${G}" stroke-width="1.6"/><circle cx="50" cy="50" r="44" fill="none" stroke="${G}" stroke-width="1" stroke-dasharray="2 3"/>${s}<circle cx="50" cy="50" r="3" fill="${G}"/></svg>`})(),
 remedies:`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M22 52h56q-4 30-28 30t-28-30z" fill="none" stroke="${G}" stroke-width="2.2"/><path d="M40 82l-4 8h28l-4-8" fill="none" stroke="${G}" stroke-width="2"/><path d="M58 50L80 14" stroke="${G}" stroke-width="5" stroke-linecap="round"/><path d="M30 50q-6-18 4-30M30 34q-8-2-10-8M32 28q8-4 9-10M34 42q6-4 12-2" fill="none" stroke="${G}" stroke-width="1.6"/></svg>`,
 wild:(()=>{let s='';for(let i=0;i<12;i++){const a=i*30+(i%3)*7,r1=30,r2=i%2?44:48;s+=`<path d="M50 ${50-r1}l3 -5 -4 -3 3 ${-(r2-r1-8)}" transform="rotate(${a} 50 50)" fill="none" stroke="${G}" stroke-width="1.6"/>`}return `<svg viewBox="0 0 100 100" aria-hidden="true">${s}<path d="M50 50m0-2a2 2 0 1 1-2 2a5 5 0 0 1 7-5a9 9 0 0 1 2 12a13 13 0 0 1-17 2a17 17 0 0 1-2-22a21 21 0 0 1 27-3" fill="none" stroke="${G}" stroke-width="2"/></svg>`})(),
 diary:`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M54 14A32 32 0 1 0 84 66A25 25 0 1 1 54 14Z" fill="none" stroke="${G}" stroke-width="2"/><path d="M30 50q10-22 30-24q-4 20-30 24zM30 50l26-20" fill="none" stroke="${G}" stroke-width="1.6"/><path d="M8 52h12M80 52h12" stroke="${G}" stroke-width="3" stroke-linecap="round"/></svg>`
};
MOTIF.arcane=(()=>{let s='';for(let i=0;i<9;i++){const a=(i*40-90)*Math.PI/180,x=50+38*Math.cos(a),y=50+38*Math.sin(a);s+=i===4?`<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="${G}" stroke-dasharray="1.5 2"/>`:`<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="${G}" stroke-width="1.6"/>`}return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="none" stroke="${G}" stroke-width="2"/>${s}</svg>`})();
MOTIF.beasts=`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M44 50q-4 24 6 34q10-10 6-34z" fill="none" stroke="${G}" stroke-width="2"/><path d="M44 50Q30 30 18 22M36 38l-12 2M30 30l-4-14M56 50Q70 30 82 22M64 38l12 2M70 30l4-14" fill="none" stroke="${G}" stroke-width="2"/></svg>`;
MOTIF.boxes=`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 12L86 38L72 82H28L14 38Z M50 30L68 43L61 65H39L32 43Z M50 12V30M86 38L68 43M72 82L61 65M28 82L39 65M14 38L32 43" fill="none" stroke="${G}" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
const MOONVIG=`<svg class="vig" viewBox="0 0 100 50" aria-hidden="true"><path d="M48 6A20 20 0 1 0 64 40A16 16 0 1 1 48 6Z" fill="#a9863a" opacity=".8"/>${star(72,12,4).replace(G,'#a9863a')}${star(82,26,2.5).replace(G,'#a9863a')}${star(26,16,3).replace(G,'#a9863a')}<path d="M10 44h80" stroke="#a9863a" stroke-width=".6"/></svg>`;
const DEFAULT_SETUP={"tags":[{"id":"lib","name":"Alexios Library","color":"#d8b45c"},{"id":"world","name":"Found in the world","color":"#6fb3a8"}],"assign":null};

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- Markdown to book pages ----------
// Book text is trusted to the DM, but imported files may not be: drop anything that can run.
function safeNodes(html){
  const doc=new DOMParser().parseFromString(html,'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta,base,form,svg,math').forEach(n=>n.remove());
  doc.querySelectorAll('*').forEach(n=>[...n.attributes].forEach(a=>{
    if(/^on/i.test(a.name)||a.name==='id'||a.name==='srcdoc'||(/^(href|src|action|formaction|xlink:href)$/i.test(a.name)&&/^(javascript|vbscript|data:(?!image\/))/i.test(a.value.replace(/[\s\u0000-\u001f]/g,''))))n.removeAttribute(a.name)}));
  return doc.body}
function renderMarkdown(text){
  if(window.marked&&typeof window.marked.parse==='function')return safeNodes(window.marked.parse(String(text||''))).innerHTML;
  const d=document.createElement('div');d.textContent=text||'';return d.innerHTML.replace(/\n/g,'<br>')}
const onlyChild=(el,sel)=>{if(!el||el.tagName!=='P')return null;const kids=[...el.childNodes].filter(n=>n.nodeType!==3||n.textContent.trim());return kids.length===1&&kids[0].nodeType===1&&kids[0].matches(sel)?kids[0]:null};
function loadImage(img){return new Promise(done=>{const probe=new Image(),t=setTimeout(done,8000),end=()=>{clearTimeout(t);done()};
  probe.onload=()=>{img.setAttribute('width',probe.naturalWidth);img.setAttribute('height',probe.naturalHeight);end()};probe.onerror=end;probe.src=img.getAttribute('src')||''})}
async function prepare(b){
  if(b.loadBody)b.body=await b.loadBody();
  const box=document.createElement('div');box.innerHTML=renderMarkdown(b.body);
  // pictures, with a caption line directly beneath when it repeats the picture's description
  [...box.querySelectorAll('p')].forEach(p=>{const img=onlyChild(p,'img');if(!img)return;
    const fig=document.createElement('figure');fig.className='pic';const cap=p.nextElementSibling,em=onlyChild(cap,'em');
    p.replaceWith(fig);fig.appendChild(img);
    if(em&&(em.textContent.trim()===(img.alt||'').trim()||/^(Plate|Fig)\b/.test(em.textContent.trim()))){const c=document.createElement('figcaption');c.innerHTML=em.innerHTML;fig.appendChild(c);cap.remove()}});
  // everything from an opening "# Title" to the first rule is the title page
  let tp='';const first=box.firstElementChild;
  if(first&&first.tagName==='H1'){const rule=document.createElement('div');rule.className='tp';
    while(box.firstElementChild&&!/^(HR|H2|H3|TABLE)$/.test(box.firstElementChild.tagName))rule.appendChild(box.firstElementChild);
    const line=document.createElement('div');line.className='rule';rule.firstElementChild.after(line);
    if(rule.textContent.length<700)tp=rule.outerHTML;else{line.remove();box.prepend(...rule.children)}}
  if(!tp)tp=`<div class="tp"><h1>${esc(b.title)}</h1><div class="rule"></div>${b.sub?`<p class="sub">${esc(b.sub)}</p>`:''}${MOONVIG}${b.author?`<p>${esc(b.author)}</p>`:''}</div>`;
  // headings already start a new page, so a rule beside one is not needed
  [...box.children].forEach(n=>{if(n.tagName==='HR'&&(!n.previousElementSibling||!n.nextElementSibling||/^H[12]$/.test(n.nextElementSibling.tagName)))n.remove()});
  b.toc=null;b.tocSel='';b.tocName='Contents';
  [...box.children].forEach(h=>{const ul=h.nextElementSibling;if(b.tocSel||h.tagName!=='H2'||!/^(the )?(contents|catalogue)$/i.test(h.textContent.trim())||!ul||!/^(UL|OL)$/.test(ul.tagName))return;
    const t=document.createElement('div');t.className='tocpage';t.dataset.title=h.textContent.trim();b.tocName=/catalogue/i.test(h.textContent)?'Catalogue':'Contents';b.tocSel=b.theme==='cat'?'h3,h2':'h2';ul.remove();h.replaceWith(t)});
  // in the bestiary each plate faces its entry
  if(b.theme==='cat'){b.breakAt='H3';[...box.children].forEach(f=>{if(f.matches('figure')&&f.nextElementSibling&&f.nextElementSibling.tagName==='H3'){const d=document.createElement('div');d.className='solo';f.replaceWith(d);d.appendChild(f)}})}
  const holder=document.createElement('div');holder.innerHTML=tp;
  await Promise.all([...box.querySelectorAll('img'),...holder.querySelectorAll('img')].map(loadImage));
  b.pages=[holder.innerHTML];b.flow=box.innerHTML}

// pages are measured once, so the fonts must be in place first
const BOOK_FONTS=['16px Gelasio','italic 16px Gelasio','600 16px Gelasio','700 16px "Cormorant Garamond"','italic 600 16px "Cormorant Garamond"','16px "IM Fell English"','italic 16px "IM Fell English"','500 16px Caveat','16px Kalam'];
window.renderLibraryMarkdown=renderMarkdown;
window.mountAlexiosLibrary=function(root,onAction){
root.innerHTML=SHELL;
const COLORS=['#d8b45c','#6fb3a8','#c98bd8','#e08a6e','#8fb36f','#7f9be0'];
const KEY='alexios-library-v1';
const $=id=>root.querySelector(`#${CSS.escape(id)}`);
const baseAssign=()=>Object.fromEntries(BOOKS.map(b=>[b.id,[...b.tags]]));
function fresh(){return{tags:DEFAULT_SETUP.tags.map(t=>({...t})),assign:DEFAULT_SETUP.assign?JSON.parse(JSON.stringify(DEFAULT_SETUP.assign)):baseAssign()}}
function clean(st){
  if(!st||!Array.isArray(st.tags))return fresh();
  st.tags=st.tags.filter(t=>t&&typeof t.id==='string'&&typeof t.name==='string').map(t=>({id:t.id,name:t.name.slice(0,40),color:COLORS.includes(t.color)?t.color:COLORS[0]}));
  // keep tags for books not loaded yet; if the DM has since moved a book, the new location wins
  const ids=new Set(st.tags.map(t=>t.id)),a={},base={...(st.base||{})};
  for(const k in st.assign||{})if(Array.isArray(st.assign[k]))a[k]=st.assign[k];
  for(const b of BOOKS){const now=b.tags.join(),moved=base[b.id]!==undefined&&base[b.id]!==now;a[b.id]=(a[b.id]&&!moved?a[b.id]:b.tags).filter(x=>ids.has(x));base[b.id]=now}
  st.assign=a;st.base=base;return st}
let BOOKS=[],canManage=false,emptyText='';
let S;try{S=clean(JSON.parse(localStorage.getItem(KEY)))}catch(e){S=fresh()}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const tagById=id=>S.tags.find(t=>t.id===id);
let filter='all',confirmDel=null,manageOpen=false;

// ---------- covers and shelf ----------
function coverHTML(b){if(b.coverUrl)return `<div class="cover uploaded" style="--c1:${b.c1};--c2:${b.c2};--g:${b.g}"><img src="${esc(b.coverUrl)}" alt=""></div>`;if(b.art)return `<div class="cover art" style="--c1:${b.c1};--c2:${b.c2};--g:${b.g}">${b.art}</div>`;return `<div class="cover${b.plain?' plain':''}" style="--c1:${b.c1};--c2:${b.c2};--g:${b.g}"><div class="fr"></div>${b.plain?'':`<div class="ct">${esc(b.title)}${b.sub?`<span class="cs">${esc(b.sub)}</span>`:''}</div>`}${MOTIF[b.motif]}${b.author?`<div class="ca">${esc(b.author)}</div>`:''}</div>`}
const chip=(t,on,attr)=>`<button class="chip" aria-pressed="${on}" ${attr}><span class="dot" style="background:${t.color}"></span>${esc(t.name)}</button>`;
function renderShelf(){
  $('filters').innerHTML=`<button class="chip" aria-pressed="${filter==='all'}" data-f="all">All books</button>`+S.tags.map(t=>chip(t,filter===t.id,`data-f="${esc(t.id)}"`)).join('');
  const list=BOOKS.filter(b=>filter==='all'||S.assign[b.id].includes(filter));
  $('manageBtn').hidden=!BOOKS.length;
  $('shelf').innerHTML=list.length?list.map(b=>`<div class="card-wrap${canManage&&b.row&&!b.isPublic?' private':''}"><a class="card" href="#book-${b.id}" aria-label="Open ${esc(b.title)}">${coverHTML(b)}<h3>${esc(b.title)}</h3><div class="ctags">${S.assign[b.id].map(id=>{const t=tagById(id);return t?`<span class="tag"><span class="dot" style="background:${t.color}"></span>${esc(t.name)}</span>`:''}).join('')}</div></a>${canManage&&b.row?`<div class="dmrow"><button class="btn vis" type="button" data-public="${b.isPublic}" data-act="visibility" data-id="${esc(b.id)}" aria-label="${esc(b.title)} is ${b.isPublic?'public. Make it private':'private. Make it public'}">${b.isPublic?'Public':'Private'}</button><button class="btn" type="button" data-act="edit" data-id="${esc(b.id)}" aria-label="Edit ${esc(b.title)}">Edit</button><button class="btn warn" type="button" data-act="delete" data-id="${esc(b.id)}" aria-label="Delete ${esc(b.title)}">Delete</button></div>`:''}</div>`).join(''):`<p class="empty">${BOOKS.length?'No books carry this tag yet. Add it to a book under Manage location tags.':esc(emptyText)}</p>`;
  renderManage()}
function renderManage(){
  const m=$('manage');m.hidden=!manageOpen;$('manageBtn').setAttribute('aria-expanded',manageOpen);
  if(!manageOpen)return;
  m.innerHTML=`<h2>Location tags</h2><p>Tags mark where each book was found. Add a place, then switch it on for the books found there.</p>
  <h3>Your tags</h3>${S.tags.map(t=>{const n=BOOKS.filter(b=>S.assign[b.id].includes(t.id)).length;return `<div class="trow"><span class="dot" style="background:${t.color}"></span><span class="nm">${esc(t.name)} <span class="count">(${n} ${n===1?'book':'books'})</span></span>${confirmDel===t.id?`<span class="note">Delete this tag from every book?</span><button class="btn warn" data-del-yes="${esc(t.id)}">Delete</button><button class="btn" data-del-no>Keep</button>`:`<button class="btn warn" data-del="${esc(t.id)}" aria-label="Delete tag ${esc(t.name)}">Delete</button>`}</div>`}).join('')||'<p>No tags yet.</p>'}
  <h3>Add a tag</h3><form class="addf" id="addForm"><label for="newTag" class="count">Place name</label><input type="text" id="newTag" maxlength="40" placeholder="For example: Sylviess Palace" autocomplete="off"><div class="sw" role="radiogroup" aria-label="Tag colour">${COLORS.map((c,i)=>`<input type="radio" name="col" id="col${i}" value="${c}" ${i===S.tags.length%COLORS.length?'checked':''}><label for="col${i}" style="background:${c}" title="Colour ${i+1}"></label>`).join('')}</div><button class="btn solid" type="submit">Add tag</button></form>
  <h3>Where each book was found</h3>${BOOKS.map(b=>`<div class="brow"><b>${esc(b.title)}</b><div class="opts">${S.tags.map(t=>chip(t,S.assign[b.id].includes(t.id),`data-book="${b.id}" data-tag="${esc(t.id)}"`)).join('')}</div></div>`).join('')}
  <h3>Share this setup</h3><p>Tags are saved in this browser only. To use the same tags in another browser, copy the setup here and paste it there.</p>
  <div class="tools" style="margin-top:8px"><button class="btn" id="copyBtn">Copy setup</button><button class="btn" id="resetBtn">Reset to the starting tags</button><span class="note" id="copyNote" aria-live="polite"></span></div>
  <details style="margin-top:12px"><summary class="count">Paste a setup</summary><textarea id="pasteBox" aria-label="Paste a copied setup"></textarea><button class="btn" id="pasteBtn" style="margin-top:8px">Load pasted setup</button></details>`}
document.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!root.contains(t))return;
  if(t.dataset.act){const b=BOOKS.find(x=>x.id===t.dataset.id);if(b&&onAction)onAction(t.dataset.act,b.row);return}
  if(t.dataset.f){filter=t.dataset.f;renderShelf();return}
  if(t.id==='manageBtn'){manageOpen=!manageOpen;renderManage();if(manageOpen)$('manage').scrollIntoView({behavior:'smooth',block:'start'});return}
  if(t.dataset.del){confirmDel=t.dataset.del;renderManage();return}
  if('delNo' in t.dataset){confirmDel=null;renderManage();return}
  if(t.dataset.delYes){const id=t.dataset.delYes;S.tags=S.tags.filter(x=>x.id!==id);for(const k in S.assign)S.assign[k]=S.assign[k].filter(x=>x!==id);if(filter===id)filter='all';confirmDel=null;save();renderShelf();return}
  if(t.dataset.book){const a=S.assign[t.dataset.book],id=t.dataset.tag,i=a.indexOf(id);i<0?a.push(id):a.splice(i,1);save();renderShelf();return}
  if(t.id==='copyBtn'){const txt=JSON.stringify(S);const done=()=>$('copyNote').textContent='Setup copied.';try{navigator.clipboard.writeText(txt).then(done,()=>{$('pasteBox').value=txt;$('pasteBox').closest('details').open=true;$('copyNote').textContent='Copy the text in the box below.'})}catch(err){$('pasteBox').value=txt;$('pasteBox').closest('details').open=true}return}
  if(t.id==='resetBtn'){S=fresh();filter='all';save();renderShelf();return}
  if(t.id==='pasteBtn'){try{S=clean(JSON.parse($('pasteBox').value));save();filter='all';renderShelf();$('copyNote').textContent='Setup loaded.'}catch(err){$('copyNote').textContent='That text is not a valid setup.'}return}
});
document.addEventListener('submit',e=>{if(e.target.id!=='addForm')return;e.preventDefault();const name=$('newTag').value.trim().slice(0,40);if(!name)return;if(S.tags.some(t=>t.name.toLowerCase()===name.toLowerCase())){$('newTag').value='';return}const col=(e.target.querySelector('input[name=col]:checked')||{}).value||COLORS[0];S.tags.push({id:'t'+Date.now().toString(36),name,color:col});save();renderShelf();$('newTag').focus()});


// ---------- automatic pagination for long books ----------
function paginate(b){
  const box=document.createElement('div');box.style.cssText='position:absolute;left:-9999px;top:0;width:420px;height:630px';
  box.innerHTML=`<div class="page right ${b.theme||''}"><div class="pin"></div></div>`;root.appendChild(box);
  const pin=box.querySelector('.pin'),src=document.createElement('div');pin.style.bottom='13.5cqw'; // a little slack: text wraps slightly differently at display size
  src.innerHTML=b.flow;
  const q=[...src.children],pages=[];
  // headings and date lines stay with the text that follows them
  const leads=n=>/^H[2-4]$/.test(n.tagName)||(n.tagName==='P'&&n.textContent.length<60&&!!onlyChild(n,'strong,em'));
  const over=()=>pin.scrollHeight>pin.clientHeight+1;
  const flush=()=>{const carry=[];while(pin.children.length>1&&leads(pin.lastElementChild)){const h=pin.lastElementChild;h.remove();carry.unshift(h)}
    if(pin.children.length)pages.push(pin.innerHTML);pin.innerHTML='';carry.forEach(c=>pin.appendChild(c))};
  const splitList=(el)=>{const items=[...el.children],tb=el.tagName==='TABLE';let A,rows;
    if(tb){A=el.cloneNode(false);const th=el.querySelector('thead');if(th)A.appendChild(th.cloneNode(true));const body=document.createElement('tbody');A.appendChild(body);rows=[...el.querySelectorAll('tbody tr')];pin.appendChild(A);let k=0;for(;k<rows.length;k++){body.appendChild(rows[k].cloneNode(true));if(over()){body.lastChild.remove();break}}A.remove();if(!k)return null;const B=el.cloneNode(false);if(th)B.appendChild(th.cloneNode(true));const b2=document.createElement('tbody');rows.slice(k).forEach(r=>b2.appendChild(r));B.appendChild(b2);return[A,B]}
    A=el.cloneNode(false);pin.appendChild(A);let k=0;for(;k<items.length;k++){A.appendChild(items[k].cloneNode(true));if(over()){A.lastChild.remove();break}}A.remove();if(!k)return null;const B=el.cloneNode(false);items.slice(k).forEach(i=>B.appendChild(i));if(el.tagName==='OL')B.setAttribute('start',(+el.getAttribute('start')||1)+k);return[A,B]};
  const splitPara=(el)=>{const tok=el.innerHTML.split(/(<[^>]+>|\s+)/).filter(t=>t!=='');const cuts=[];tok.forEach((t,i)=>{if(/^\s+$/.test(t))cuts.push(i)});if(cuts.length<4)return null;
    const build=(n)=>{const st=[];let h='';for(let i=0;i<n;i++){const t=tok[i];h+=t;const m=t.match(/^<(\/?)(\w+)/);if(m&&!t.endsWith('/>')){if(m[1])st.pop();else st.push(t)}}return[h+st.slice().reverse().map(o=>'</'+o.match(/^<(\w+)/)[1]+'>').join(''),st.join('')+tok.slice(n).join('')]};
    const A=el.cloneNode(false);pin.appendChild(A);let lo=0,hi=cuts.length-1,best=-1;while(lo<=hi){const mid=(lo+hi)>>1;A.innerHTML=build(cuts[mid])[0];if(over())hi=mid-1;else{best=mid;lo=mid+1}}A.remove();if(best<2)return null;
    const [h1,h2]=build(cuts[best]);A.innerHTML=h1;const B=el.cloneNode(false);B.innerHTML=h2.replace(/^\s+/,'');return[A,B]};
  const split=el=>/^(UL|OL|TABLE)$/.test(el.tagName)?splitList(el):el.tagName==='P'?splitPara(el):/^(DIV|BLOCKQUOTE)$/.test(el.tagName)?splitBox(el):null;
  // a wrapper (handwriting, quotes) that runs past the page continues in a copy of itself
  const splitBox=el=>{const kids=[...el.children],A=el.cloneNode(false);pin.appendChild(A);let k=0;for(;k<kids.length;k++){A.appendChild(kids[k].cloneNode(true));if(over()){break}}if(k===kids.length){A.remove();return null}while(k>1&&leads(kids[k-1]))k--;A.remove();if(!k)return null;A.replaceChildren(...kids.slice(0,k).map(c=>c.cloneNode(true)));const B=el.cloneNode(false);kids.slice(k).forEach(c=>B.appendChild(c));return[A,B]};
  while(q.length){const el=q.shift();
    if(el.classList.contains('solo')){flush();if((b.pages.length+pages.length)%2===0)pages.push(`<div class="soloin"><p class="small ctr" style="font-style:italic;max-width:60cqw">The plates in this catalogue were drawn by the author from the evidence described beside each one.</p>${MOONVIG}</div>`);pages.push(`<div class="soloin">${el.innerHTML}</div>`);continue}
    if(el.classList.contains('tocpage')){flush();pages.push(`<h2>${esc(el.dataset.title||'Contents')}</h2><!--TOC-->`);continue}
    if(el.classList.contains('blankpages')){flush();for(let i=0;i<(+el.dataset.n||1);i++)pages.push('');continue}
    if((el.tagName==='H2'||el.tagName===b.breakAt)&&pin.children.length&&!(pin.children.length===1&&/^H2$/.test(pin.lastElementChild.tagName)))flush();
    pin.appendChild(el);if(!over())continue;el.remove();
    const parts=split(el);
    if(parts){pin.appendChild(parts[0]);flush();q.unshift(parts[1]);continue}
    if(pin.children.length){flush();q.unshift(el)}else{pin.appendChild(el);flush()}}
  if(pin.children.length)flush();box.remove();return pages}
async function ready(b){if(!b._paged){await prepare(b);b.pages=b.pages.concat(paginate(b));b._paged=true}
  if(b.tocSel&&!b.toc){const at=b.pages.findIndex(p=>p.includes('<!--TOC-->'));const d=document.createElement('div');const seen=new Set();b.toc={at,items:[]};
    b.pages.forEach((p,ci)=>{if(ci<=at)return;d.innerHTML=p;d.querySelectorAll(b.tocSel).forEach(h=>{const t=h.textContent.trim();if(t&&!seen.has(t)){seen.add(t);const pl=ci>0&&b.pages[ci-1].startsWith('<div class="soloin"')&&!b.pages[ci-1].includes('plates in this catalogue');b.toc.items.push({t,ci:pl?ci-1:ci})}})});
    b.toc.items.sort((x,y)=>x.ci-y.ci)}}
const tocList=b=>`<ul class="toc toclinks">${b.toc.items.map(it=>`<li><a href="#" data-go="${it.ci+2}"><span>${esc(it.t)}</span><span>${it.ci+1}</span></a></li>`).join('')}</ul>`;

// ---------- reader ----------
let B=null,N=0,mode='spread',pos=0,busy=false,readerTextSize=100;
const DUR=matchMedia('(prefers-reduced-motion: reduce)').matches?0:720;
function fitPageText(){
  $('textScaleValue').textContent=`${readerTextSize}%`;
  $('book').querySelectorAll('.page').forEach(page=>{
    const pin=page.querySelector('.pin');
    if(pin){
      const content=pin.querySelector('.fit-content');
      content.style.zoom=1;
      const fit=Math.min(pin.clientWidth/Math.max(content.scrollWidth,1),pin.clientHeight/Math.max(content.scrollHeight,1));
      content.style.zoom=Math.min(readerTextSize/100,fit);
    }
    const titlePage=page.querySelector('.tp');
    if(titlePage){
      titlePage.style.transform='scale(1)';
      const fit=Math.min(titlePage.clientWidth/Math.max(titlePage.scrollWidth,1),titlePage.clientHeight/Math.max(titlePage.scrollHeight,1));
      titlePage.style.transform=`scale(${Math.min(readerTextSize/100,fit)})`;
    }
  });
}
function changeTextSize(delta){readerTextSize=Math.max(80,Math.min(125,readerTextSize+delta));if(B)draw();else $('textScaleValue').textContent=`${readerTextSize}%`}
function bookplate(b){const ids=S.assign[b.id],lib=ids.includes('lib');const others=ids.filter(i=>i!=='lib').map(i=>tagById(i)).filter(Boolean).map(t=>esc(t.name));
  return `<div class="plate-ex"><div class="ex">Ex Libris</div>${MOONVIG}<div class="wh">${lib?'Alexios Library<br><span class="small">Elthizar Academy</span>':'Found'}</div>${others.length?`<div class="k">${lib?'Also noted: ':''}${others.join(', ')}</div>`:''}${lib?'<div class="k">Please return to Alexios Library at Elthizar Academy.</div>':''}</div>`}
function pageHTML(i,side){
  if(i<0||i>=N)return '';
  const th=B.theme||'';
  if(i===0)return `<div class="page ${side}">${coverHTML(B)}</div>`;
  if(i===N-1&&B.backCoverUrl)return `<div class="page ${side} back"><div class="cover uploaded" style="--c1:${B.c1};--c2:${B.c2};--g:${B.g}"><img src="${esc(B.backCoverUrl)}" alt=""></div></div>`;
  if(i===N-1)return `<div class="page ${side} back"><div class="cover${B.plain?' plain':''}" style="--c1:${B.c1};--c2:${B.c2};--g:${B.g}"><div class="fr"></div>${MOTIF[B.motif]}</div></div>`;
  if(i===1)return `<div class="page ${side} ${th}">${bookplate(B)}</div>`;
  const ci=i-2;let html=B.pages[ci];if(html&&B.toc&&html.includes('<!--TOC-->'))html=html.replace('<!--TOC-->',tocList(B));
  if(html===undefined)return `<div class="page ${side} ${th}"></div>`;
  if(html==='')return `<div class="page ${side} ${th}"><div class="folio">${ci+1}</div></div>`;
  const pc=(B.pageCls&&B.pageCls[ci])||'';
  const isTP=html.startsWith('<div class="tp"'),isPlate=html.startsWith('<div class="plate"')||html.startsWith('<div class="soloin"');
  return `<div class="page ${side} ${th} ${pc}">${isTP||isPlate||B.theme==='diary'?'':`<div class="rh">${esc(B.short)}</div>`}${isTP?html:isPlate?html:`<div class="pin"><div class="fit-content">${html}</div></div>`}${isTP?'':`<div class="folio">${ci+1}</div>`}</div>`}
function size(){
  const st=$('stage'),w=st.clientWidth-16,h=Math.max(320,innerHeight-($('readerView').querySelector('.rbar').offsetHeight+120));
  const bk=$('book');
  if(mode==='spread'){const W=Math.min(w,h*4/3,1240);bk.style.width=W+'px';bk.style.height=W*3/4+'px'}
  else{const W=Math.min(w,h*2/3,560);bk.style.width=W+'px';bk.style.height=W*3/2+'px'}}
const kMax=()=>N/2;
function draw(){
  const bk=$('book');bk.className='book '+mode;
  if(mode==='spread'){$('sL').innerHTML=pageHTML(2*pos-1,'left');$('sR').innerHTML=pageHTML(2*pos,'right');bk.classList.toggle('front',pos===0);bk.classList.toggle('backc',pos===kMax())}
  else{$('sR').innerHTML=pageHTML(pos,'right')}
  fitPageText();status()}
function status(){
  let a,b,c;
  if(mode==='spread'){const l=2*pos-1,r=2*pos;a=pos===0;b=pos===kMax();c=a?'Front cover':b?'Back cover':`Pages ${l+1} and ${r+1} of ${N}`}
  else{a=pos===0;b=pos===N-1;c=a?'Front cover':b?'Back cover':`Page ${pos+1} of ${N}`}
  $('prevBtn').disabled=a;$('nextBtn').disabled=b;$('count').textContent=c;
  $('nextBtn').textContent=a?'Open the book':'Turn the page'}
function leafEl(front,back,cls,start){
  const lf=document.createElement('div');lf.className='leaf';Object.assign(lf.style,cls);
  lf.innerHTML=`<div class="face">${front}</div><div class="face bk">${back}</div>`;
  lf.style.transform=`rotateY(${start}deg)`;$('book').appendChild(lf);fitPageText();return lf}
function animate(lf,end,done){
  if(!DUR){lf.remove();done();fitPageText();return}
  lf.getBoundingClientRect();
  lf.style.transition=`transform ${DUR}ms cubic-bezier(.35,.1,.25,1)`;
  requestAnimationFrame(()=>{lf.style.transform=`rotateY(${end}deg)`});
  let fin=false;const f=()=>{if(fin)return;fin=true;lf.remove();done();fitPageText()};
  lf.addEventListener('transitionend',f,{once:true});setTimeout(f,DUR+120)}
function turn(dir){
  if(!B||busy)return;
  const bk=$('book');
  if(mode==='spread'){
    const k=pos,nk=k+dir;if(nk<0||nk>kMax())return;busy=true;
    if(dir>0){
      const lf=leafEl(pageHTML(2*k,'right'),pageHTML(2*k+1,'left'),{left:'50%',width:'50%',transformOrigin:'0 50%'},0);
      $('sR').innerHTML=pageHTML(2*k+2,'right');pos=nk;bk.classList.toggle('front',false);bk.classList.toggle('backc',pos===kMax());status();
      animate(lf,-180,()=>{$('sL').innerHTML=pageHTML(2*pos-1,'left');busy=false})}
    else{
      const lf=leafEl(pageHTML(2*k-1,'left'),pageHTML(2*k-2,'right'),{left:'0',width:'50%',transformOrigin:'100% 50%'},0);
      $('sL').innerHTML=pageHTML(2*k-3,'left');pos=nk;bk.classList.toggle('backc',false);bk.classList.toggle('front',pos===0);status();
      animate(lf,180,()=>{$('sR').innerHTML=pageHTML(2*pos,'right');busy=false})}
  }else{
    const i=pos,ni=i+dir;if(ni<0||ni>=N)return;busy=true;
    const blankBack='<div class="page left"></div>';
    if(dir>0){const lf=leafEl(pageHTML(i,'right'),blankBack,{left:'0',width:'100%',transformOrigin:'0 50%'},0);$('sR').innerHTML=pageHTML(ni,'right');pos=ni;status();animate(lf,-180,()=>{busy=false})}
    else{const lf=leafEl(pageHTML(ni,'right'),blankBack,{left:'0',width:'100%',transformOrigin:'0 50%'},-180);pos=ni;status();animate(lf,0,()=>{$('sR').innerHTML=pageHTML(pos,'right');busy=false})}
  }}
function goTo(i){if(!B||busy||i<0||i>=N)return;const bk=$('book');bk.classList.add('jump');pos=mode==='spread'?Math.ceil(i/2):i;draw();setTimeout(()=>bk.classList.remove('jump'),260)}
function setMode(){
  const m=innerWidth<760?'single':'spread';
  if(B&&m!==mode){pos=m==='single'?Math.max(0,Math.min(N-1,2*pos-(pos>0?1:0))):Math.ceil(pos/2)}
  mode=m;if(B){size();draw()}}
let opening=0;
async function openBook(id){
  const nb=BOOKS.find(b=>b.id===id);if(!nb){closeBook();return}
  if(!nb._paged)await Promise.race([Promise.all(BOOK_FONTS.map(f=>document.fonts.load(f).catch(()=>{}))),new Promise(r=>setTimeout(r,4000))]);
  const want=++opening;await ready(nb);if(want!==opening)return;B=nb;$('shelf').innerHTML='';
  N=B.pages.length+3;if(N%2)N++;pos=0;busy=false;
  $('shelfView').hidden=true;$('readerView').hidden=false;$('rtitle').textContent=B.title;$('tocBtn').hidden=!B.toc;$('tocBtn').textContent=B.toc?'Back to '+(B.tocName==='Catalogue'?'the catalogue':'contents'):'';document.title=B.title+' | Alexios Library';
  setMode();size();draw();scrollTo(0,0);const main=root.closest('#appMain');if(main)main.scrollTop=0;$('nextBtn').focus({preventScroll:true})}
function closeBook(){opening++;B=null;$('readerView').hidden=true;$('shelfView').hidden=false;document.title='Alexios Library';renderShelf()}
function route(){const h=location.hash.slice(1);if(h.startsWith('book-'))openBook(h.slice(5));else closeBook()}
$('prevBtn').onclick=()=>turn(-1);$('tocBtn').onclick=()=>{if(B&&B.toc)goTo(B.toc.at+2)};
$('textDown').onclick=()=>changeTextSize(-5);$('textUp').onclick=()=>changeTextSize(5);
$('stage').addEventListener('click',e=>{const a=e.target.closest('a[data-go]');if(!a)return;e.preventDefault();goTo(+a.dataset.go)});$('nextBtn').onclick=()=>turn(1);
$('backBtn').onclick=()=>{if(location.hash)location.hash='';else closeBook()};
$('stage').addEventListener('click',e=>{if(!B||e.target.closest('a,button'))return;const r=$('book').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right)return;
  const mid=mode==='spread'&&pos!==0&&pos!==kMax()?r.left+r.width/2:(r.left+r.right)/2;turn(e.clientX>=mid?1:-1)});
let sx=null,sy=0;$('stage').addEventListener('pointerdown',e=>{sx=e.clientX;sy=e.clientY});
$('stage').addEventListener('pointerup',e=>{if(sx===null)return;const dx=e.clientX-sx,dy=e.clientY-sy;sx=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.3){e.preventDefault();turn(dx<0?1:-1);swiped=true;setTimeout(()=>swiped=false,50)}});
let swiped=false;$('stage').addEventListener('click',e=>{if(swiped)e.stopImmediatePropagation()},true);
document.addEventListener('keydown',e=>{if(!B||!root.offsetParent||e.target.matches('input,textarea'))return;if(e.key==='ArrowRight'||e.key==='PageDown'){e.preventDefault();turn(1)}else if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();turn(-1)}else if(e.key==='Escape'){$('backBtn').click()}});
const ro=new ResizeObserver(()=>{if(B){const m=innerWidth<760?'single':'spread';if(m!==mode&&!busy)setMode();else{size();if(!busy)draw()}}});ro.observe(root);
addEventListener('hashchange',route);
root.insertAdjacentHTML('afterbegin',PENCIL);

renderShelf();
return {
  // books: [{id,title,author,body|loadBody,coverUrl,backCoverUrl,c1,c2,g,motif,theme,tags,isPublic,row}]
  setBooks(list,options={}){
    BOOKS=list.map(b=>({sub:'',short:b.title,c1:'#4a357a',c2:'#171222',g:'#d8b45c',motif:'primer',theme:'',...b}));
    canManage=!!options.canManage;emptyText=options.emptyText||'';
    clean(S);
    if(B&&!BOOKS.some(b=>b.id===B.id)){if(location.hash.startsWith('#book-'))history.replaceState(history.state,'',location.pathname+location.search);closeBook()}
    else if(!B){renderShelf();if(location.hash.startsWith('#book-')&&BOOKS.length)route()}
  }
}};
})();
