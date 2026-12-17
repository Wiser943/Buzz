(()=>{
const $=s=>document.querySelector(s), authed=()=>!!localStorage.getItem('buzzerToken');
document.head.insertAdjacentHTML('beforeend',`<style>
.bottom-nav [data-view=create]{display:none!important}
#fab{display:none}
@media(max-width:900px){body[data-view=home] #fab{display:grid;place-items:center;position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom,0px));width:56px;height:56px;border-radius:50%;border:0;background:#18d978;color:#000;font-size:32px;z-index:36}}
body.guest :is(#msgBtn,#moreBtn,#mSearch,.top-search){display:none!important}
.toast{background:#fff!important;color:#000!important;font-weight:600;backdrop-filter:none!important}
.toast *{color:#000!important}
body[data-view=communities] #main{zoom:.86}
@media(min-width:901px){.topbar{position:sticky!important;top:0;z-index:40}
.app-shell :is(.sidebar,.rightbar){position:sticky;top:56px;align-self:start;max-height:calc(100vh - 56px);overflow-y:auto}}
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
.bz-layer{top:56px!important;justify-content:flex-end!important;align-items:flex-start!important;background:none!important;backdrop-filter:none!important}
.bz-layer .bz-sheet{position:static!important;transform:none!important;width:380px!important;margin:0 12px 0 auto!important;border-radius:0 0 18px 18px!important;max-height:calc(100vh - 70px);overflow:auto}}
</style>`);
document.body.insertAdjacentHTML('beforeend','<button id="fab" aria-label="Create post">+</button>');
$('#fab').onclick=()=>authed()?$('.bottom-nav [data-view=create]').click():authOpen('register');
let ads=[['Advertise where sport lives','Reach fans, athletes and clubs on Buzzer.']],tv=[];
const h=v=>String(v||'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let i=0;
function paint(){const b=$('.promo-slides');if(!b)return;const a=ads[i%ads.length];b.innerHTML=`<small>Sponsored</small>${a[2]?`<img src="${h(a[2])}" alt="" style="width:100%;border-radius:10px">`:''}<h3>${h(a[0])}</h3><p>${h(a[1])}</p>`;b.onclick=()=>a[3]?open(a[3],'_blank','noopener'):$('#resAds').click()}
function arena(){const r=$('.arena-row');if(!r||!tv.length||r.dataset.tv)return;r.dataset.tv=1;r.innerHTML=tv.map((t,n)=>`<div class="arena-card" data-tv="${n}"><div class="eyebrow">${h(t.category)}</div><strong>${h(t.title)}</strong></div>`).join('')}
addEventListener('click',e=>{const c=e.target.closest('[data-tv]:not(.arena-row)');if(!c)return;e.stopPropagation();const t=tv[c.dataset.tv];fetch('/api/manage/view/'+t._id,{method:'POST'});
document.body.insertAdjacentHTML('beforeend',`<div id="tvPage"><button aria-label="Back">←</button>${t.mediaUrl?`<img src="${h(t.mediaUrl)}" alt="">`:''}<article><small>👁 ${t.views+1} · ${h(t.category)}</small><h1>${h(t.title)}</h1><small>${Math.ceil((t.body||'').split(/\s+/).length/200)} minutes read · ${new Date(t.createdAt).toLocaleDateString()}</small><hr><p>${h(t.body)}</p></article></div>`);$('#tvPage button').onclick=()=>$('#tvPage').remove()},true);
fetch('/api/manage/public').then(r=>r.json()).then(d=>{if(d.ads?.length)ads=d.ads.map(a=>[a.title,a.text,a.mediaUrl,a.ctaUrl]);tv=d.arena||[];paint();arena()}).catch(()=>{});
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
new MutationObserver(sync).observe(document.body,{childList:true,subtree:true});sync();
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
