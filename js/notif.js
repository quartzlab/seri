/* Seri · Bildirim ayarları ve abonelik (gönderici: push/send.mjs). Klasik betik: fonksiyonlar ve değişkenler ortak (global); dosyalar index.html'deki sırayla yüklenir. */
/* ================= BİLDİRİMLER ================= */
/* hatırlatmaları GitHub Actions'taki gönderici yollar (push/send.mjs); burada abonelik ve ayarlar push/{uid} belgesine yazılır */
const NF_DEF={on:false,remind:true,time:'21:00',morning:true,wait:true,all:true,social:true};
const nf=()=>({...NF_DEF,...(S.notif||{})});
const nfSupported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const nfStandalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
let nfT=null,VAPID=null;
/* bildirimi kapalı cihaz da (ör. bilgisayardaki tarayıcı) hesaptaki alışkanlık özetini günceller: yoksa orada işaretlenen
   alışkanlık için telefona "seni bekliyor" bildirimi giderdi. Yalnızca özet yazılır, abonelik ve ayarlar o cihazınkidir. */
function queueNotif(){if(!fb||!me||!(nf().on||S.username))return;clearTimeout(nfT);nfT=setTimeout(notifSync,2500)}
/* sunucunun "bugün bekleyen var mı" diye bakabilmesi için alışkanlıkların özeti: f = bekleyenlere girdiği ilk gün */
function notifItems(){
  return allViews().filter(h=>!h.loading&&!h.mastered).map(h=>{
    const i={id:h.id,n:h.name,e:h.emoji||'',l:h.lastDate||null,s:h.streak||0},nx=h.lastDate?addDays(h.lastDate,1):'0';
    if(h.group){i.k='d';i.g=h.id;if(h.shared)i.sh=true;i.f=nx}
    else if(sch(h)){i.k='s';i.d=h.days;i.f=nx}
    else if(iv(h)){i.k='i';i.f=h.streak>0?ivDue(h):nx}
    else{i.k='d';i.f=nx}
    const rt=rtGet(h.id,h.group);if(rt)i.rt=rt;
    const ST=steps(h);
    if(ST&&ST.some(x=>(x.t||[]).some(Boolean))){const cn=stepCnt(h);i.st=ST.filter(x=>(x.t||[]).some(Boolean)).map(x=>({id:x.id,n:x.n,k:stK(x),t:x.t,c:cn[x.id]||0}));i.sdd=h.sd?h.sd.date:null}
    return i;
  });
}
async function notifSync(extra){
  clearTimeout(nfT);
  const n=nf();if(!fb||!me)return;
  if(!n.on){if(S.username)fb.updateDoc(fb.doc(db,'push',me),{items:notifItems(),upd:fb.serverTimestamp()}).catch(()=>{});return}
  let tz='Europe/Istanbul';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||tz}catch(e){}
  const {on,remind,time,morning,wait,all,social}=n;
  try{await fb.setDoc(fb.doc(db,'push',me),{on,remind,time,morning,wait,all,social,tz,items:notifItems(),upd:fb.serverTimestamp(),...(extra||{})},{merge:true})}
  catch(e){console.error('bildirim',e)}
}
async function vapidKey(){
  if(VAPID)return VAPID;
  const d=await fb.getDoc(fb.doc(db,'meta','push'));
  VAPID=d.exists()?d.data().vapidPublic:null;return VAPID;
}
const b64u=s=>{const p='='.repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))};
async function notifSubscribe(){
  const key=VAPID||await vapidKey();if(!key)throw new Error('novapid');
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(key)});
  return JSON.parse(JSON.stringify(sub));
}
/* açılışta: izin hâlâ varsa aboneliği tazele */
async function notifBoot(){
  if(!nf().on||!nfSupported())return;
  if(Notification.permission!=='granted'){S.notif={...nf(),on:false};save();return}
  try{const sub=await notifSubscribe();await notifSync({sub})}catch(e){console.error('bildirim',e)}
}
async function notifToggle(on,el){
  if(!on){
    S.notif={...nf(),on:false};save();openNotif();
    try{const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe()}catch(e){}
    if(fb&&me)fb.deleteDoc(fb.doc(db,'push',me)).catch(()=>{});
    return;
  }
  el.disabled=true;
  await ensureNotif();
  openNotif();
}
/* bildirimler kapalıysa izin isteyip açar; açık kalırsa true */
async function ensureNotif(){
  if(nf().on&&Notification.permission==='granted')return true;
  if(cloudState!=='ok'){toast('Buluta bağlanılamadı, biraz sonra tekrar dene.');return false}
  try{
    const perm=await Notification.requestPermission();
    if(perm!=='granted'){toast('Bildirim izni verilmedi. iPhone Ayarlar → Bildirimler → Seri\'den açabilirsin.');return false}
    const sub=await notifSubscribe();
    S.notif={...nf(),on:true};save();
    await notifSync({sub});
    toast('Bildirimler açıldı');
    return true;
  }catch(e){
    console.error(e);S.notif={...nf(),on:false};save();
    toast(e.message==='novapid'?'Bildirim sunucusu henüz hazır değil, biraz sonra tekrar dene.':'Bildirimler açılamadı.');
    return false;
  }
}
/* alışkanlık başına hatırlatma saati: kişiselde h.rt, grupta S.grt[gid]; '' = kapalı (cihazlar arası birleşmede geri gelmesin) */
const rtGet=(id,group)=>(group?(S.grt||{})[id]:(find(id)||{}).rt)||'';
function rtSet(id,group,v){if(group)S.grt={...(S.grt||{}),[id]:v};else{const h=find(id);if(h)h.rt=v}save()}
/* detay başlığındaki zil: dokununca açma düğmesi ve saat küçük menüde (rtOpen) */
let rtOpen=false;
function rtBell(id,group){
  if(!nfSupported()||!nfStandalone())return '';
  const h=group?groupView(id):find(id);if(!h||h.mastered)return '';
  const v=rtGet(id,group),on=!!v&&nf().on,c=col(h.color),g=group?1:'';
  return `<span class="rtw" id="rtWrap"><button class="gbtn rtb${on?' on':''}" data-rtb style="--c:${c};--k:${ink(c)}" aria-label="Hatırlatma${on?' '+v:''}" aria-expanded="${rtOpen}">${IC.bell}</button>
    <div class="rtpop"${rtOpen?'':' hidden'}><label class="irow"><span class="t">Hatırlat<small>Bugün işaretlemediysen seçtiğin saatte</small></span><input type="checkbox" class="sw" data-rt="${esc(id)}" data-g="${g}" ${on?'checked':''}></label>
    ${on?`<label class="irow"><span class="t">Saat</span><input type="time" data-rtt="${esc(id)}" data-g="${g}" value="${v}"></label>`:''}</div></span>`;
}
function redrawRt(id,group){
  const w=$('#rtWrap');if(w)w.outerHTML=rtBell(id,group);
  const s=$('#dhSub'),h=!group&&find(id);if(s&&h)s.textContent=dhSub(h);
}
function openNotif(){
  const sh=$('#acctSheet'),n=nf(),sw=(k,v)=>`<input type="checkbox" class="sw" data-nf="${k}" ${v?'checked':''}>`;
  let body;
  if(!nfSupported()||!nfStandalone()){
    body=`<p class="foot" style="padding-top:4px">Bildirimler yalnızca ana ekrana eklenen uygulamada çalışır. Safari'de Paylaş → Ana Ekrana Ekle'ye dokun, sonra Seri'yi ana ekrandan aç.</p>`;
  }else{
    const denied=Notification.permission==='denied';
    body=`<div class="card" style="margin-top:8px"><label class="irow"><span class="t">Bildirimler</span>${sw('on',n.on&&!denied).replace('class="sw"',`class="sw" ${denied?'disabled':''}`)}</label></div>
      ${denied?`<p class="foot">Bildirim izni kapalı. iPhone'da Ayarlar → Bildirimler → Seri'den açabilirsin.</p>`:''}
      ${n.on&&!denied?`<span class="lbl">Hatırlatmalar</span><div class="card">
        <label class="irow"><span class="t">Günlük hatırlatma<small>Bugün yapılmamış alışkanlık varsa</small></span>${sw('remind',n.remind)}</label>
        ${n.remind?`<label class="irow"><span class="t">Saat</span><input type="time" id="nfTime" value="${n.time}"></label>`:''}
        <label class="irow"><span class="t">Son gün sabahı<small>Aralıklı ve belirli günlerde, 09:00</small></span>${sw('morning',n.morning)}</label>
      </div>
      <span class="lbl">Ortak seriler</span><div class="card">
        <label class="irow"><span class="t">Arkadaşların yapınca<small>Gün yalnızca seni beklerken</small></span>${sw('wait',n.wait)}</label>
        <label class="irow"><span class="t">Gün sayılınca<small>Herkes tamamladığında</small></span>${sw('all',n.all)}</label>
      </div>
      <span class="lbl">Arkadaşlar</span><div class="card">
        <label class="irow"><span class="t">İstekler ve davetler<small>Arkadaşlık isteği, kabul ve seri daveti</small></span>${sw('social',n.social)}</label>
      </div>
      <p class="foot">Bildirimler birkaç dakika gecikebilir.</p>`:''}`;
  }
  sh.innerHTML=shead('Bildirimler')+body;
  if(!$('#acctModal').classList.contains('open'))openModal('acctModal');
  if(n.on===false&&fb&&nfSupported())vapidKey().catch(()=>{});
}
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.matches('[data-nf]')){
    const k=t.dataset.nf;
    if(k==='on')return notifToggle(t.checked,t);
    S.notif={...nf(),[k]:t.checked};save();notifSync();if(k==='remind')openNotif();return;
  }
  if(t.id==='nfTime'&&t.value){S.notif={...nf(),time:t.value};save();notifSync()}
  if(t.matches('[data-rt]')){
    const id=t.dataset.rt,g=!!t.dataset.g;
    if(!t.checked){rtSet(id,g,'');redrawRt(id,g);return}
    t.disabled=true;
    ensureNotif().then(ok=>{if(ok)rtSet(id,g,rtGet(id,g)||'20:00');redrawRt(id,g)});
    return;
  }
  if(t.matches('[data-rtt]')&&t.value){rtSet(t.dataset.rtt,!!t.dataset.g,t.value);const s=$('#dhSub'),h=!t.dataset.g&&find(t.dataset.rtt);if(s&&h)s.textContent=dhSub(h)}
});


/* ---------- ana ekrana ekle (Hesap ekranında; uygulama ana ekrandan açıldıysa gizli) ----------
   Android/Chrome: tarayıcının kendi "Yükle" penceresi (beforeinstallprompt). iPhone ve pencere gelmeyen tarayıcılar: adımlar. */
let instEv=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();instEv=e});
addEventListener('appinstalled',()=>{instEv=null});
const isIOS=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isAndroid=()=>/Android/i.test(navigator.userAgent);
function a2hsCard(){
  if(nfStandalone()||!(isIOS()||isAndroid()||instEv))return '';
  return `<div class="card" style="margin-top:16px"><button class="act a2r" data-a2hs><span class="a2i">＋</span><span class="a2t">Ana ekrana ekle<small>Uygulama gibi tam ekran aç, bildirim al</small></span><span class="a2c">›</span></button></div>`;
}
async function a2hs(){
  if(instEv){
    const e=instEv;instEv=null;
    try{e.prompt();const r=await e.userChoice;if(r&&r.outcome==='accepted'){closeModal('acctModal');toast('Seri ana ekrana eklendi')}return}catch(_){}
  }
  openA2hs();
}
function openA2hs(){
  const ios=isIOS(),st=(i,t,ic='')=>`<div class="irow a2s"><b>${i}</b><em>${t}</em>${ic}</div>`;
  const share='<svg width="22" height="26" viewBox="0 0 22 26" fill="none" stroke="#0a84ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2v14M6 7l5-5 5 5"/><path d="M7 11H4v13h14V11h-3"/></svg>';
  const plus='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/></svg>';
  const dots='<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
  const steps=ios?[st(1,'Safari\'nin altındaki <b>Paylaş</b> düğmesine dokun',share),st(2,'Listeyi kaydırıp <b>Ana Ekrana Ekle</b>\'yi seç',plus),st(3,'<b>Ekle</b>\'ye dokun, sonra Seri\'yi ana ekrandan aç')]
    :[st(1,'Tarayıcının sağ üstündeki <b>⋮</b> menüsüne dokun',dots),st(2,'<b>Ana ekrana ekle</b> ya da <b>Uygulamayı yükle</b>\'yi seç',plus),st(3,'<b>Yükle</b>\'ye dokun, sonra Seri\'yi ana ekrandan aç')];
  $('#acctSheet').innerHTML=shead('Ana ekrana ekle')+`
    <div class="prof"><img class="a2img" src="apple-touch-icon.png" alt=""><h2>Seri'yi ana ekrana ekle</h2><p>Tam ekran açılır, bildirim alırsın ve serilerin bu cihazda hep hazır olur.</p></div>
    <div class="card">${steps.join('')}</div>
    <p class="foot">${ios?'Safari dışında bir tarayıcıdaysan bağlantıyı Safari\'de aç.':'Menüde göremiyorsan bağlantıyı Chrome\'da aç.'}</p>`;
  openModal('acctModal');
}
