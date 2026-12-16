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
</style>`);
document.body.insertAdjacentHTML('beforeend','<button id="fab" aria-label="Create post">+</button>');
$('#fab').onclick=()=>authed()?$('.bottom-nav [data-view=create]').click():authOpen('register');
const ads=[['Advertise where sport lives','Reach fans, athletes and clubs on Buzzer.'],['Stand out as an athlete','Get a highlighted badge with AthletePro.'],['Buzzer Arena TV','Watch live sports free on Buzzer.']];
let i=0;
function paint(){const b=$('.promo-slides');if(b)b.innerHTML=`<small>Sponsored</small><h3>${ads[i][0]}</h3><p>${ads[i][1]}</p>`}
function sync(){
 document.body.classList.toggle('guest',!authed());
 const r=$('#rightbar');
 if(r&&!r.querySelector('.promo-slides')){r.insertAdjacentHTML('beforeend','<div class="promo-slides"></div>');r.lastChild.onclick=()=>$('#resAds').click();paint()}
 const p=$('#ptPhases');
 if(p){const d=[...p.querySelectorAll(':scope>.done')];if(d.length&&!p.firstElementChild?.matches('.done,.cap')){p.querySelectorAll(':scope>.cap').forEach(c=>c.remove());p.prepend(...d)}}
}
new MutationObserver(sync).observe(document.body,{childList:true,subtree:true});sync();
setInterval(()=>{i=(i+1)%ads.length;paint()},5000);
let last=0;
addEventListener('scroll',()=>{if($('#authLayer'))last=Date.now();else if(!authed()&&scrollY>250&&Date.now()-last>20000){last=Date.now();authOpen('register')}},{passive:true,capture:true});
})();
