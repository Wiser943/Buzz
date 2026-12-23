(()=>{
const $=s=>document.querySelector(s), authed=()=>!!localStorage.getItem('buzzerToken');
document.head.insertAdjacentHTML('beforeend',`<style>
.bottom-nav [data-view=create]{display:none!important}
#fab{display:none}
@media(max-width:900px){body[data-view=home] #fab,body[data-view=profile] #fab{display:grid;place-items:center;position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom,0px));width:56px;height:56px;border-radius:50%;border:0;background:#18d978;color:#000;font-size:32px;z-index:36}}
body.guest :is(#msgBtn,#moreBtn,#mSearch,.top-search){display:none!important}
.toast{background:#fff!important;color:#000!important;font-weight:600;backdrop-filter:none!important}
.toast *{color:#000!important}
body[data-view=communities] #main{zoom:.86}

.promo-slides{margin-top:14px;border-radius:16px;padding:20px;min-height:170px;background:linear-gradient(135deg,#0d3b26,#111827);color:#fff;cursor:pointer}
.promo-slides h3{margin:0 0 8px}.promo-slides p{margin:0;color:#c5ccd1}
#ptPhases>:is(.pt-phase,.pt-next){position:relative;margin-left:30px}
#ptPhases>:is(.pt-phase,.pt-next)::before{content:'';position:absolute;left:-26px;top:8px;width:12px;height:12px;border-radius:50%;background:#444a50;z-index:1}
#ptPhases>:is(.pt-phase,.pt-next):not(:last-child)::after{content:'';position:absolute;left:-21px;top:20px;bottom:-40px;width:2px;background:#33383d}
#ptPhases>.done::before,#ptPhases>.done::after{background:#18d978!important}
#ptPhases>.pt-phase::before{background:#18d978;box-shadow:0 0 0 5px #18d97833}
.auth-layer{background:#000!important}
.auth-card{background:#000!important;border:0!important;box-shadow:none!important;text-align:center;width:min(420px,100%)}
.auth-card .brand{justify-content:center}
.auth-card input{height:54px;border-radius:14px;background:#000;border:1px solid #2a2d31}
.auth-card form button{height:52px;border-radius:12px}

.home-row{display:flex;align-items:center;overflow-x:auto;scrollbar-width:none;gap:8px}
.home-row>#feedTabs{position:sticky;left:0;z-index:3;flex:none;background:#000;margin:0;padding:8px}
.home-row>.home-quick{flex:none;flex-wrap:nowrap;overflow:visible;margin:0;padding:0}
#tvPage{position:fixed;inset:0;z-index:200;overflow:auto;background:#141515;color:#eee}
#tvPage button{position:fixed;top:12px;left:12px;width:40px;height:40px;border-radius:50%;border:0;background:#000a;color:#fff}
#tvPage img{display:block;width:100%;max-width:720px;margin:auto}
#tvPage article{max-width:720px;margin:auto;padding:56px 20px;white-space:pre-line;line-height:1.6}
@media(min-width:901px){body .topbar{display:flex!important}
.bz-layer:not(.has-pop){top:56px!important;justify-content:flex-end!important;align-items:flex-start!important;background:none!important;backdrop-filter:none!important}
.bz-layer:not(.has-pop) .bz-sheet{position:static!important;transform:none!important;width:380px!important;margin:0 12px 0 auto!important;border-radius:0 0 18px 18px!important;max-height:calc(100vh - 70px);overflow:auto}}
</style>`);
document.body.insertAdjacentHTML('beforeend','<button id="fab" aria-label="Create post">+</button>');
$('#fab').onclick=()=>authed()?$('.bottom-nav [data-view=create]').click():authOpen('register');
let ads=[['Advertise where sport lives','Reach fans, athletes and clubs on Buzzer.']],tv=[];
const h=v=>String(v||'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let i=0;
function paint(){const b=$('.promo-slides');if(!b)return;const a=ads[i%ads.length];b.innerHTML=`<small>Sponsored</small>${a[2]?`<img src="${h(a[2])}" alt="" style="width:100%;border-radius:10px">`:''}<h3>${h(a[0])}</h3><p>${h(a[1])}</p><button class="promo-cta" type="button">${h(a[4]||(a[3]?'Learn more':'Advertise with us'))}</button>`;b.onclick=()=>a[3]?open(a[3],'_blank','noopener'):$('#resAds').click()}
let tvClosed=false;
// Arena TV exists on Home only while the admin has published items
function arena(){const c=$('#postComposer');if(!c||tvClosed||!tv.length||$('#tvRow'))return;c.insertAdjacentHTML('afterend',`<div class="block-heading" id="tvHead">Arena TV <button class="arena-x" aria-label="Close Arena TV">×</button></div><div class="arena-row" id="tvRow">${tv.map((t,n)=>`<div class="arena-card" data-tv="${n}"><div class="eyebrow">${h(t.category)}</div><strong>${h(t.title)}</strong></div>`).join('')}</div>`)}
addEventListener('click',e=>{if(e.target.closest('.arena-x')){tvClosed=true;$('#tvHead')?.remove();$('#tvRow')?.remove()}});
addEventListener('click',e=>{const c=e.target.closest('[data-tv]:not(.arena-row)');if(!c)return;e.stopPropagation();const t=tv[c.dataset.tv];fetch('/api/manage/view/'+t._id,{method:'POST'});
document.body.insertAdjacentHTML('beforeend',`<div id="tvPage"><button aria-label="Back">←</button>${t.mediaUrl?`<img src="${h(t.mediaUrl)}" alt="">`:''}<article><small>👁 ${t.views+1} · ${h(t.category)}</small><h1>${h(t.title)}</h1><small>${Math.ceil((t.body||'').split(/\s+/).length/200)} minutes read · ${new Date(t.createdAt).toLocaleDateString()}</small><hr><p>${h(t.body)}</p></article></div>`);$('#tvPage button').onclick=()=>$('#tvPage').remove()},true);
fetch('/api/manage/public').then(r=>r.json()).then(d=>{if(d.ads?.length)ads=d.ads.map(a=>[a.title,a.text,a.mediaUrl,a.ctaUrl,a.ctaLabel]);tv=d.arena||[];paint();arena()}).catch(()=>{});
function sync(){
 document.body.classList.toggle('guest',!authed());
 const r=$('#rightbar');
 if(r&&!r.querySelector('.promo-slides')){r.insertAdjacentHTML('beforeend','<div class="promo-slides"></div>');paint()}
 arena();
 const t=$('#feedTabs'),q=$('.home-quick');
 if(t&&q&&t.parentNode!==q.parentNode?.closest('.home-row')){const w=document.createElement('div');w.className='home-row';q.before(w);w.append(t,q)}
 const p=$('#ptPhases');
 if(p){const d=[...p.querySelectorAll(':scope>.done')];if(d.length&&!p.firstElementChild?.matches('.done,.cap')){p.querySelectorAll(':scope>.cap').forEach(c=>c.remove());p.prepend(...d)}}
}
function readMore(){document.querySelectorAll('.fp2 .fp-stage+.post-text:not([data-rm]),.sp-copy p:not([data-rm])').forEach(p=>{p.dataset.rm=1;if(p.scrollHeight<=p.clientHeight+1)return;const b=document.createElement('button');b.type='button';b.className='rm-btn';b.textContent='Read more';b.onclick=e=>{e.stopPropagation();const o=p.classList.toggle('rm-open');b.textContent=o?'Show less':'Read more'};p.after(b)})}
new MutationObserver(()=>{sync();readMore()}).observe(document.body,{childList:true,subtree:true});sync();readMore();
setInterval(()=>{i=(i+1)%ads.length;paint()},5000);
let last=0;
addEventListener('scroll',()=>{if($('#authLayer'))last=Date.now();else if(!authed()&&scrollY>250&&Date.now()-last>20000){last=Date.now();authOpen('register')}},{passive:true,capture:true});
})();
/* fixes: sign-up layout and roadmap clipping */
document.head.insertAdjacentHTML('beforeend',`<style>
.auth-card{position:relative;max-height:100%;overflow-y:auto;scrollbar-width:none}
.auth-card::-webkit-scrollbar{display:none}
.auth-card label{text-align:left;padding-left:4px}
.auth-card #authClose{position:absolute!important;top:8px!important;right:8px!important;left:auto!important;width:40px;height:40px;margin:0;float:none;border:0;border-radius:50%;background:#16181a;color:#fff;font-size:22px}
.auth-card .brand{margin-top:44px}
#ptPhases>:is(.pt-phase,.pt-next){margin-left:28px!important}
</style>`);
(()=>{
const $=s=>document.querySelector(s), embed=window!==top;
document.head.insertAdjacentHTML('beforeend',`<style>
html.embed :is(.topbar,.sidebar,.rightbar,.bottom-nav,#fab){display:none!important}
html.embed #main{margin:0!important;padding:8px!important;width:100%!important;max-width:none!important}
.bub{touch-action:pan-y;white-space:pre-wrap;transition:transform .15s}
.bub[data-r]:not([data-r=""])::after{content:attr(data-r);display:block;width:max-content;margin-top:4px;padding:1px 8px;border-radius:12px;background:#22272b}
#rx{position:fixed;left:50%;transform:translateX(-50%);bottom:90px;z-index:90;display:flex;gap:4px;padding:8px;border-radius:28px;background:#1c1f23;white-space:nowrap}
#rx button{background:none;border:0;color:#fff;font-size:20px;padding:4px}
#rx button[data-a]{font-size:13px}
</style>`);
if(embed){document.documentElement.classList.add('embed')}

function menu(m){
 $('#rx')?.remove();
 document.body.insertAdjacentHTML('beforeend',`<div id="rx">${['❤️','😂','🔥','👏','👍','😮'].map(x=>`<button>${x}</button>`).join('')}<button data-a="reply">Reply</button><button data-a="copy">Copy</button></div>`);
 const text=[...m.childNodes].filter(n=>n.nodeName!=='SMALL').map(n=>n.textContent).join('').trim();
 $('#rx').onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;$('#rx').remove();
  if(b.dataset.a==='copy')return navigator.clipboard.writeText(text);
  if(b.dataset.a==='reply'){const i=$('#chIn');if(i){i.value=`↪ ${text.replace(/\s+/g,' ').slice(0,40)}: `;i.focus()}return}
  try{const d=await api('/api/messages/react/'+m.dataset.mid,'POST',{emoji:b.textContent});m.dataset.r=d.reactions.join('')}catch(err){notify(err.message)}
 };
}
let el,x,y,timer;
const reset=()=>{clearTimeout(timer);if(el)el.style.transform='';el=null};
addEventListener('pointerdown',e=>{if(!e.target.closest('#rx'))$('#rx')?.remove();el=e.target.closest('.bub[data-mid]');if(!el)return;x=e.clientX;y=e.clientY;const m=el;timer=setTimeout(()=>{menu(m);reset()},500)});
addEventListener('pointermove',e=>{if(!el)return;const dx=e.clientX-x;if(Math.abs(dx)>8||Math.abs(e.clientY-y)>8)clearTimeout(timer);if(dx>0&&Math.abs(e.clientY-y)<30)el.style.transform=`translateX(${Math.min(dx,70)}px)`});
addEventListener('pointerup',e=>{if(el&&e.clientX-x>50)menu(el);reset()});
addEventListener('pointercancel',reset);
addEventListener('contextmenu',e=>{const m=e.target.closest('.bub[data-mid]');if(m){e.preventDefault();menu(m)}});
})();
/* desktop: header stays at the top on every page */
if(window===top)document.head.insertAdjacentHTML('beforeend','<style>@media(min-width:901px){body .topbar{position:fixed!important;top:0;left:0;right:0;width:100%;z-index:40}body .main-content{padding-top:calc(var(--tb,58px) + 12px)!important}}</style>');
