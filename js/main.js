/* Seri · Olaylar ve açılış. Klasik betik: fonksiyonlar ve değişkenler ortak (global); dosyalar index.html'deki sırayla yüklenir. */
/* ---------- olaylar ---------- */
document.addEventListener('click',e=>{
  const t=e.target;
  let b;
  if(!t.closest('#cPop')&&!$('#cPop').hidden&&!t.closest('#cBtn'))cPop(false);
  if(t.closest('#cBtn'))return cPop($('#cPop').hidden);
  if(hpDay&&!t.closest('.hpop')&&!t.closest('[data-hd]'))hpClose();
  if(b=t.closest('[data-hd]')){if(hpDay===b.dataset.hd)hpClose();else{hpDay=b.dataset.hd;hpShow()}return}
  if(b=t.closest('[data-hdck]')){const sh=$('#detailSheet'),y=sh.scrollTop;retroToggle(b.dataset.hdck,hpDay);openDetail(b.dataset.hdck);sh.scrollTop=y;render();return}
  if(rtOpen&&!t.closest('#rtWrap')){rtOpen=false;const p=$('#rtWrap .rtpop');if(p)p.hidden=true}
  if(b=t.closest('[data-rtb]')){rtOpen=!rtOpen;b.setAttribute('aria-expanded',rtOpen);$('#rtWrap .rtpop').hidden=!rtOpen;return}
  if(b=t.closest('[data-stinfo]')){
    const s2=b.closest('[data-step]');if(lpDone){lpDone=false;return}
    noteOpen=noteOpen===b.dataset.stinfo?null:b.dataset.stinfo;stepRedraw(s2,s2.dataset.step.split('|')[0]);return}
  if(b=t.closest('[data-step] .mk')){
    if(lpDone){lpDone=false;return}
    stepTap(b.closest('[data-step]'),false);return}
  if(t.closest('[data-step]'))return;
  if(t.closest('.qdim'))return closeQuick();
  if(b=t.closest('[data-steps]'))return openQuick(b.dataset.steps);
  if(b=t.closest('[data-stadd]'))return openStep(null);
  if(b=t.closest('[data-sted]'))return openStep(+b.dataset.sted);
  if(b=t.closest('[data-strm]')){addSel.steps.splice(+b.dataset.strm,1);drawSteps();return}
  if(b=t.closest('[data-stk]')){syncStep();stEd.x.k=Math.min(6,Math.max(1,stK(stEd.x)+ +b.dataset.stk));drawStep();return}
  if(t.closest('#stSave'))return saveStep();
  if(t.closest('#stDel')){addSel.steps.splice(stEd.i,1);closeModal('stepModal');drawSteps();return}
  if(b=t.closest('[data-check]')){if(b.classList.contains('on'))return;b.classList.add('on');const id=b.dataset.check;setTimeout(()=>check(id,b),280);return}
  if(b=t.closest('[data-gcheck]')){
    const id=b.dataset.gcheck;
    if(b.closest('#detailModal')){checkGroup(id,b);setTimeout(()=>{if($('#detailModal').classList.contains('open'))openGroupDetail(id)},60);return}
    if(b.classList.contains('on'))return;b.classList.add('on');setTimeout(()=>checkGroup(id,b),280);return}
  if(b=t.closest('[data-undo]'))return undoCheck(b.dataset.undo);
  if(b=t.closest('[data-gundo]'))return undoGroup(b.dataset.gundo);
  if(b=t.closest('[data-edit]'))return openEdit(b.dataset.edit);
  if(b=t.closest('[data-detail]'))return openDetail(b.dataset.detail);
  if(b=t.closest('[data-gdetail]'))return openGroupDetail(b.dataset.gdetail);
  if(t.closest('[data-open-add]'))return openAdd();
  if(t.closest('[data-close]'))return t.closest('.modal').classList.remove('open');
  if(t.classList.contains('modal'))return t.classList.remove('open');
  if(b=t.closest('[data-c]')){addSel.color=b.dataset.c;drawKind();drawPickers();return cPop(false)}
  if(b=t.closest('[data-kind]')){addSel.kind=b.dataset.kind;drawKind();if(addSel.kind==='group'&&!$('#gNick').value)$('#gNick').focus();return}
  if(b=t.closest('[data-mode]')){addSel.mode=b.dataset.mode;return drawKind()}
  if(b=t.closest('[data-inyes]'))return inboxYes(b.dataset.inyes);
  if(b=t.closest('[data-inno]')){INBOX=INBOX.filter(x=>x.id!==b.dataset.inno);fb.deleteDoc(itRef(me,b.dataset.inno)).catch(()=>{});render();return}
  if(b=t.closest('[data-ginv]'))return groupInvite(b);
  if(b=t.closest('[data-nudge]'))return nudge(b);
  if(b=t.closest('[data-unfriend]')){const u=b.dataset.unfriend,n=S.friends[u];if(confirm(`@${n} arkadaşlarından çıkarılsın mı?`)){delete S.friends[u];markGone('f:'+u);save();drawFriends()}return}
  if(b=t.closest('[data-wd]')){const d=+b.dataset.wd;addSel.days=addSel.days.includes(d)?addSel.days.filter(x=>x!==d):[...addSel.days,d];if(addSel.days.length)addSel.every=1;return drawKind()}
  if(b=t.closest('[data-every]')){if(addSel.days.length){addSel.days=[]}addSel.every=Math.min(7,Math.max(1,(addSel.every||1)+Number(b.dataset.every)));return drawKind()}
  if(b=t.closest('[data-share]')){const v=groupView(b.dataset.share);closeModal('detailModal');if(v)showShare(v.id,v.name,v.emoji);return}
  if(b=t.closest('[data-retry]')){location.reload();return}
  if(t.closest('[data-acct]'))return openAccount();
  if(b=t.closest('[data-a2hs]'))return a2hs();
  if(b=t.closest('[data-atab]'))return openAccount(b.dataset.atab);
  if(t.closest('[data-logout]')){if(confirm('Çıkış yapılsın mı? Serilerin hesabında kalır, bu cihazdan kaldırılır.'))logout();return}
  if(t.closest('[data-delacct]')){if(confirm('Hesabın ve tüm serilerin kalıcı olarak silinsin mi?'))purgeAccount(false);return}
  if(b=t.closest('[data-rejoin]')){rejoin(b.dataset.rejoin);return}
  if(b=t.closest('[data-forget]')){const id=b.dataset.forget;unwatch(id);markGone('g:'+id);S.groups=S.groups.filter(x=>x!==id);save();render();return}
  if(b=t.closest('[data-leave]')){if(confirm('Gruptan ayrılmak istiyor musun? Bu gruptaki ilerlemen silinir.'))leaveGroup(b.dataset.leave);return}
  if(b=t.closest('[data-del]')){
    if(confirm('Bu alışkanlık ve tüm geçmişi silinsin mi?')){markGone(b.dataset.del);S.habits=S.habits.filter(h=>h.id!==b.dataset.del);save();pushNow();closeModal('detailModal');closeModal('addModal');render();toast('Silindi')}
    return;
  }
  if(b=t.closest('[data-again]')){
    const h=find(b.dataset.again);
    Object.assign(h,{stageIdx:0,progress:0,mastered:false,rounds:(h.rounds||0)+1,streak:h.lastDate===today()?h.streak:0});
    delete h.undo;save();closeModal('detailModal');render();toast('Yeni tur başladı: ilk hedef 7 gün');
  }
});
$('#addBtn').onclick=addHabit;
document.addEventListener('click',e=>{const b=e.target.closest('[data-pinv]');if(!b)return;const u=b.dataset.pinv,i=addSel.inv.indexOf(u);
  if(i<0)addSel.inv.push(u);else addSel.inv.splice(i,1);b.setAttribute('aria-pressed',i<0)});
/* simge: kullanıcı kendi klavyesinden 1–3 emoji yazar */
const emo=$('#emoInp');
emo.addEventListener('input',()=>{
  const all=graphemes(emo.value),gs=all.filter(isEmoji);
  if(all.some(g=>g.trim()&&!isEmoji(g)))toast('Buraya yalnızca emoji eklenebilir');
  else if(gs.length>3)toast('En fazla 3 emoji ekleyebilirsin');
  const v=gs.slice(0,3).join('');
  if(emo.value!==v)emo.value=v;
  addSel.emoji=v;addSel.emoSet=true;drawPreview();
});
emo.addEventListener('focus',()=>$('#emoHint').classList.add('on'));
emo.addEventListener('blur',()=>$('#emoHint').classList.remove('on'));
emo.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#hName').focus()}});
$('#hName').addEventListener('keydown',e=>{if(e.key==='Enter')addHabit()});
/* hazır alışkanlık silindiri */
$('#hName').addEventListener('input',()=>{
  if(addSel.preset&&$('#hName').value!==addSel.preset){
    // açılışta kendiliğinden seçilen öneri: kullanıcı kendi adını yazınca onun sıklık/simge/adımları da gider
    if(addSel.auto){const v=$('#hName').value,e=addSel.emoji;sgApply(0);$('#hName').value=v;if(addSel.emoSet){addSel.emoji=e;drawPickers()}}
    addSel.preset=null;sgIdx=0;
  }
  drawSg();
});
(()=>{
  const w=$('#sgWheel'),user=()=>{sgUser=true};
  ['touchstart','pointerdown','wheel'].forEach(t=>w.addEventListener(t,()=>{user();sgGo=-1},{passive:true}));
  w.addEventListener('scroll',()=>{requestAnimationFrame(sgPaint);clearTimeout(sgT);sgT=setTimeout(sgSettle,140)},{passive:true});
  w.addEventListener('click',e=>{
    const b=e.target.closest('[data-sg]');if(!b)return;
    const i=+b.dataset.sg;sgUser=true;
    if(Math.round(w.scrollTop/SGH)===i)sgApply(i);else{sgGo=i;w.scrollTo({top:i*SGH,behavior:'smooth'})}
  });
})();
$('#stName').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();saveStep()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.modal.open').forEach(m=>m.classList.remove('open'))});

/* alt pencereyi aşağı sürükleyerek kapat */
(()=>{
  let sh=null,m=null,y0=0,x0=0,t0=0,dy=0,on=false,dead=false,a=.4,vy=0,ly=0,lt=0;
  const blur=(el,v)=>{el.style.backdropFilter=el.style.webkitBackdropFilter=v};
  const reset=()=>{if(sh){sh.style.transition=sh.style.transform='';m.style.transition=m.style.background='';blur(m,'')}sh=null;on=false;dead=false;dy=0};
  document.addEventListener('touchstart',e=>{
    const s=e.target.closest('.modal.open .sheet');
    if(!s||e.touches.length>1||innerWidth>=640||e.target.closest('input,textarea,select,.wheel'))return;
    sh=s;m=s.closest('.modal');y0=e.touches[0].clientY;x0=e.touches[0].clientX;t0=Date.now();dy=0;on=false;dead=false;
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(!sh||dead)return;
    const d=e.touches[0].clientY-y0,dx=e.touches[0].clientX-x0;
    if(!on){
      if(Math.abs(d)<6&&Math.abs(dx)<6)return;
      if(d<=0||Math.abs(dx)>d||sh.scrollTop>0){dead=true;return}
      on=true;y0=ly=e.touches[0].clientY;t0=lt=Date.now();vy=0;sh.style.transition='none';a=+(getComputedStyle(m).backgroundColor.match(/[\d.]+(?=\))/)||[.4])[0];
    }
    e.preventDefault();
    const yy=e.touches[0].clientY,tt=Date.now();
    if(tt>lt){vy=vy*.4+(yy-ly)/(tt-lt)*.6}ly=yy;lt=tt;
    dy=Math.max(0,yy-y0);
    sh.style.transform=`translateY(${dy}px)`;
    m.style.transition='none';
    const k=Math.max(0,1-dy/sh.offsetHeight);
    m.style.background=`rgba(0,0,0,${a*k})`;blur(m,`blur(${(14*k).toFixed(1)}px)`);
  },{passive:false});
  const end=()=>{
    if(!sh)return;
    if(!on){reset();return}
    const s=sh,md=m,v=Date.now()-lt>80?0:vy;
    if(dy>Math.min(140,s.offsetHeight*.3)||(v>.5&&dy>30)){
      /* kalan yol ve bırakma hızına göre yumuşak iniş: hızlı fırlatışta hızı korur, yavaşta sakin iner */
      const rest=s.offsetHeight-dy,ms=Math.round(Math.min(560,Math.max(360,rest/Math.max(v,1)*1.6)));
      s.style.transition=`transform ${ms}ms cubic-bezier(.25,.8,.3,1)`;md.style.transition=`background ${ms}ms ease-out,backdrop-filter ${ms}ms ease-out,-webkit-backdrop-filter ${ms}ms ease-out`;
      s.style.transform='translateY(100%)';md.style.background='transparent';blur(md,'blur(0px)');
      setTimeout(()=>{md.classList.remove('open');sh=s;m=md;reset()},ms);
      sh=null;
    }else{
      s.style.transition='transform .45s cubic-bezier(.25,.8,.3,1)';md.style.transition='background .45s,backdrop-filter .45s,-webkit-backdrop-filter .45s';
      s.style.transform='';md.style.background='';blur(md,'');
      setTimeout(()=>{s.style.transition='';md.style.transition=''},460);
      sh=null;on=false;
    }
  };
  document.addEventListener('touchend',end);
  document.addEventListener('touchcancel',end);
})();



/* büyük başlık kayınca üst çubuk belirginleşsin */
addEventListener('scroll',()=>{const on=scrollY>60,b=$('#bar');if(b.classList.contains('show')!==on){b.classList.toggle('show',on);b.inert=!on}},{passive:true});

/* gün değişince kontrol */
let lastDay=today();
function dayTick(){if(today()!==lastDay){lastDay=today();audit();Object.keys(G).forEach(auditGroup);render()}}
setInterval(dayTick,30000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pushNow();else dayTick()});
addEventListener('pagehide',()=>pushNow());

audit();save();render();initCloud();
try{const m=sessionStorage.getItem('seri-msg');if(m){sessionStorage.removeItem('seri-msg');setTimeout(()=>toast(m),500)}}catch(e){}
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
/* güncelleme: servis çalışanı yeni sürümü indirince haber verir. Kullanıcı henüz bir şeye dokunmadıysa hemen,
   dokunduysa uygulama bir sonraki öne gelişinde yenilenir (yarım iş kaybolmasın). */
let updReady=false,touched=false;
function applyUpd(){if(updReady&&!touched&&!document.querySelector('.modal.open')){pushNow();location.reload()}}
if('serviceWorker' in navigator){
  const sw=navigator.serviceWorker,had=!!sw.controller;
  addEventListener('pointerdown',()=>{touched=true},{capture:true,passive:true});
  sw.addEventListener('message',e=>{if(e.data&&e.data.type==='updated'){updReady=true;applyUpd()}});
  sw.addEventListener('controllerchange',()=>{if(had){updReady=true;applyUpd()}}); // yeni servis çalışanı devraldı
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return;
    if(updReady){touched=false;applyUpd();return}
    touched=false;if(sw.controller)sw.controller.postMessage('refresh');
  });
}
