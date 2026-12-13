/* Seri · Hesap: kullanıcı adıyla kayıt ve giriş. Klasik betik: fonksiyonlar ve değişkenler ortak (global); dosyalar index.html'deki sırayla yüklenir. */
/* ================= HESAP (kullanıcı adıyla kayıt) ================= */
const WEEK=7*864e5;
const NAME_RE=/^[a-z0-9_.]{3,20}$/;
const MAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const uRef=()=>fb.doc(db,'users',me);
const nRef=n=>fb.doc(db,'usernames',n);
const lRef=k=>fb.doc(db,'logins',k);
const ms=v=>v&&v.toMillis?v.toMillis():0;
/* hareketsizlik nedeniyle silme kaldırıldı: hiçbir kayıt eskimiş sayılmaz */
const isStale=()=>false;
const isFake=e=>!e||/@users\.seri\.app$/i.test(e);
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
/* giriş eşlemesi: e-posta, kullanıcı adı + şifreden üretilen anahtarın altında durur; adı bilen biri e-postayı göremez */
const loginKey=async(name,pw)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('seri|'+name+'|'+pw)));
let acctReady=false,pushT=null,freshPw=null;

function queuePush(){if(!S.username||!acctReady||!fb)return;clearTimeout(pushT);pushT=setTimeout(pushNow,1200)}
async function pushNow(){
  clearTimeout(pushT);
  if(!S.username||!acctReady||!fb)return;
  try{
    await fb.setDoc(uRef(),{username:S.username,loginKey:S.loginKey||null,recoveryPending:S.recoveryPending||null,habits:S.habits.map(({undo,...h})=>h),groups:S.groups,nick:S.nick||S.username,gseen:S.gseen||{},grt:S.grt||{},gone:S.gone||{},friends:S.friends||{},frz:S.frz||0,frzAt:S.frzAt||0,updated:S.updated||Date.now(),seen:fb.serverTimestamp()});
  }catch(e){console.error('push',e)}
}
function mergeCloud(c){
  /* silinenler iki tarafta da silinmiş sayılır (30 günden eski işaretler atılır) */
  /* + silindi / ayrıldı, − geri eklendi; iki cihazdan hangisi daha yeniyse o geçerli */
  const gone={...(c.gone||{})},old=Date.now()-30*864e5;
  Object.entries(S.gone||{}).forEach(([k,v])=>{if(!(k in gone)||Math.abs(v)>=Math.abs(gone[k]))gone[k]=v});
  Object.keys(gone).forEach(k=>{if(Math.abs(gone[k])<old)delete gone[k]});
  S.gone=gone;
  const byId=new Map(S.habits.map(h=>[h.id,h]));
  /* her alışkanlıkta daha yeni değişen kazanır (h.mt). Eski kayıtlarda mt yoksa: toplamı fazla olan, eşitse bulut */
  const newer=(h,l)=>h.mt&&l.mt?h.mt>l.mt:(h.total||0)!==(l.total||0)?(h.total||0)>(l.total||0):!(l.mt&&l.mt>(c.updated||0));
  (c.habits||[]).forEach(h=>{const l=byId.get(h.id);if(!l||newer(h,l))byId.set(h.id,h)});
  S.habits=[...byId.values()].filter(h=>!(gone[h.id]>0));
  S.groups=[...new Set([...(c.groups||[]),...S.groups])].filter(g=>!(gone['g:'+g]>0));
  const fr={...(c.friends||{}),...(S.friends||{})};Object.keys(fr).forEach(u=>{if(gone['f:'+u]>0)delete fr[u]});S.friends=fr;
  S.gseen={...(c.gseen||{}),...(S.gseen||{})};
  S.grt={...(c.grt||{}),...(S.grt||{})};
  if((c.frzAt||0)>(S.frzAt||0)){S.frz=c.frz||0;S.frzAt=c.frzAt}
  S.nick=c.nick||S.nick;
  S.loginKey=c.loginKey||S.loginKey;
  S.recoveryPending=c.recoveryPending||S.recoveryPending||null;
  stampHabits(true);
  /* bu cihazda bulutta olmayan bir şey kaldıysa gönderilmeli. Sıra ve alan sırası farkı sayılmaz
     (Firestore alanları kendi sırasıyla döndürür; sayılsaydı cihazlar durmadan birbirine yazardı) */
  const pick=o=>cj([[...(o.habits||[])].map(({undo,...h})=>h).sort((a,b)=>a.id<b.id?-1:1),[...(o.groups||[])].sort(),o.friends||{},o.gseen||{},o.grt||{},o.gone||{},o.frz||0]);
  return pick(S)!==pick(c);
}
/* sıralı JSON: anahtar sırasından bağımsız karşılaştırma için */
const cj=v=>Array.isArray(v)?'['+v.map(cj).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+cj(v[k])).join(',')+'}':JSON.stringify(v===undefined?null:v);
/* hesap belgesini canlı izle: başka cihazdaki işaretler (adım dozları dahil) uygulama açıkken de gelir */
let userOff=null;
function watchUser(){
  if(userOff)userOff();userOff=null;
  if(!S.username||!fb)return;
  userOff=fb.onSnapshot(uRef(),s=>{
    if(s.metadata.hasPendingWrites||!s.exists()||!S.username)return;
    const before=JSON.stringify(S.habits),need=mergeCloud(s.data());
    audit(); // gelen kayıtta kaçırılmış gün varsa
    try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}
    if(JSON.stringify(S.habits)!==before){render();queueNotif()}
    /* güvenlik: bir hata yüzünden cihazlar birbirine durmadan yazmasın (dakikada en fazla 4 geri gönderim) */
    if(need){const n=Date.now();wuPush=wuPush.filter(x=>n-x<60e3);if(wuPush.length<4){wuPush.push(n);queuePush()}else console.warn('eşitleme döngüsü durduruldu')}
  },()=>{});
}
let wuPush=[];
function unwatchUser(){if(userOff)userOff();userOff=null}
/* kurtarma e-postası doğrulandıysa giriş eşlemesini güncelle */
async function syncRecovery(){
  const em=auth.currentUser&&auth.currentUser.email;
  if(!isFake(em)&&S.loginKey){
    await fb.updateDoc(lRef(S.loginKey),{email:em,pending:fb.deleteField()}).catch(()=>{});
    if(S.recoveryPending){S.recoveryPending=null;save()}
  }
}
/* açılışta: kayıtlı hesabı doğrula, süresi dolduysa sil, değilse eşitle */
async function accountBoot(){
  if(!S.username){acctReady=true;return}
  const cu=auth.currentUser;
  if(!cu||cu.isAnonymous){S.username=null;save();acctReady=true;return}
  try{
    const rl=cu.reload().then(()=>null,e=>e);
    const u=await fb.getDoc(uRef()).catch(e=>e);
    const e=await rl;
    if(e){
      if(/token-expired|user-not-found|invalid-user-token|user-disabled/.test(e.code||'')){
        try{await authM.signOut(auth)}catch(_){}
        S.username=null;save();
        try{sessionStorage.setItem('seri-msg','Güvenlik için tekrar giriş yap. Serilerin hesabında duruyor.')}catch(_){}
        location.reload();return;
      }
    }
    if(u instanceof Error||!u.exists){throw u}
    /* bulut kaydı yoksa silme: bu cihazdaki verilerle yeniden oluşturulur */
    if(u.exists()){mergeCloud(u.data());audit()}
    acctReady=true;save();render();syncRecovery();pushNow();watchUser();
  }catch(e){console.error('acct',e);acctReady=true;watchUser()} // bağlantı yoksa da izle: gelince eşitlenir
}
/* hesabı ve serilerini buluttan sil */
async function purgeAccount(expired){
  const name=S.username;unwatchUser();
  await Promise.all(S.groups.map(gid=>fb.deleteDoc(mRef(gid)).catch(()=>{})));
  await fb.deleteDoc(uRef()).catch(()=>{});
  await fb.getDocs(inRef(me)).then(qs=>Promise.all(qs.docs.map(d=>fb.deleteDoc(d.ref)))).catch(()=>{});
  if(S.loginKey)await fb.deleteDoc(lRef(S.loginKey)).catch(()=>{});
  if(name)await fb.getDoc(nRef(name)).then(d=>{if(d.exists()&&d.data().uid===me)return fb.deleteDoc(nRef(name))}).catch(()=>{});
  try{await authM.deleteUser(auth.currentUser)}catch(e){}
  try{await authM.signOut(auth)}catch(e){}
  wipeLocal('Hesabın ve serilerin silindi.');
}
function wipeLocal(msg){
  Object.keys(G).forEach(unwatch);
  S={habits:[],xp:0,level:1,groups:[],gseen:{},lastOpen:Date.now()};
  try{localStorage.removeItem(GC_KEY);localStorage.setItem(KEY,JSON.stringify(S));if(msg)sessionStorage.setItem('seri-msg',msg)}catch(e){}
  location.reload();
}
/* her gün bir kez: etkinliği bildir */
async function touch(){
  if(S.touched===today())return;
  S.touched=today();save();
  const ts=fb.serverTimestamp();
  S.groups.forEach(gid=>{fb.updateDoc(mRef(gid),{seen:ts}).catch(()=>{});fb.updateDoc(gRef(gid),{seen:ts}).catch(()=>{})});
  if(S.username){
    fb.updateDoc(nRef(S.username),{seen:ts}).catch(()=>{});
    if(S.loginKey)fb.updateDoc(lRef(S.loginKey),{seen:ts}).catch(()=>{});
    pushNow();
  }
}
/* bu kullanıcı adı + şifre için giriş eşlemesini yaz (eskisini kaldır) */
async function writeLogin(pw){
  const key=await loginKey(S.username,pw);
  const em=auth.currentUser.email;
  if(S.loginKey&&S.loginKey!==key)await fb.deleteDoc(lRef(S.loginKey)).catch(()=>{});
  const d={uid:me,email:em,seen:fb.serverTimestamp()};
  if(S.recoveryPending&&isFake(em))d.pending=S.recoveryPending;
  await fb.setDoc(lRef(key),d);
  S.loginKey=key;
  fb.updateDoc(nRef(S.username),{email:fb.deleteField()}).catch(()=>{});
}
async function register(name,pw){
  const ref=nRef(name);
  const ex=await fb.getDoc(ref);
  if(ex.exists()&&ex.data().uid!==me&&!isStale(ex.data()))throw {code:'taken'};
  const email=`${me.toLowerCase()}@users.seri.app`;
  await fb.setDoc(ref,{uid:me,seen:fb.serverTimestamp()});
  try{await authM.linkWithCredential(auth.currentUser,authM.EmailAuthProvider.credential(email,pw))}
  catch(e){await fb.deleteDoc(ref).catch(()=>{});throw e}
  S.username=name;S.nick=S.nick||name;S.updated=Date.now();acctReady=true;
  await writeLogin(pw);
  save();await pushNow();startInbox();watchUser();
  freshPw=pw;setTimeout(()=>{freshPw=null},10*60e3);
}
async function login(id,pw){
  let email,alt=null,name=null;
  if(id.includes('@'))email=id;
  else{
    name=id;
    const d=await fb.getDoc(nRef(name));
    if(!d.exists()||isStale(d.data()))throw {code:'nouser'};
    const l=await fb.getDoc(lRef(await loginKey(name,pw)));
    if(l.exists()){email=l.data().email;alt=l.data().pending||null}
    else if(d.data().email)email=d.data().email;
    else throw {code:'auth/invalid-credential'};
  }
  const old=me;
  await pushNow();
  let cred;
  try{cred=await authM.signInWithEmailAndPassword(auth,email,pw)}
  catch(e){if(alt)cred=await authM.signInWithEmailAndPassword(auth,alt,pw);else throw e}
  Object.keys(G).forEach(unwatch);
  me=cred.user.uid;
  if(old&&old!==me)S.prevUid=old;
  S.uid=me;
  const u=await fb.getDoc(uRef());
  if(u.exists())mergeCloud(u.data());
  S.username=(u.exists()&&u.data().username)||name;S.updated=Date.now();acctReady=true;S.touched=null;
  if(!isFake(cred.user.email))S.recoveryPending=null;
  await writeLogin(pw);
  save();await pushNow();touch();
  S.groups.forEach(watch);render();startInbox();watchUser();
}
async function addRecovery(email,pw){
  const cu=auth.currentUser;
  auth.languageCode='tr';
  await authM.reauthenticateWithCredential(cu,authM.EmailAuthProvider.credential(cu.email,pw));
  await authM.verifyBeforeUpdateEmail(cu,email);
  S.recoveryPending=email;save();
  if(S.loginKey)await fb.updateDoc(lRef(S.loginKey),{pending:email}).catch(()=>{});
  await pushNow();
}
async function sendReset(email){
  auth.languageCode='tr';
  await authM.sendPasswordResetEmail(auth,email);
}
async function logout(){
  await pushNow();unwatchUser();
  try{await authM.signOut(auth)}catch(e){}
  wipeLocal('Çıkış yaptın. Serilerin hesabında duruyor.');
}
const AERR={'taken':'Bu kullanıcı adı alınmış.','nouser':'Bu kullanıcı adıyla hesap yok.','auth/wrong-password':'Kullanıcı adı ya da şifre yanlış.','auth/invalid-credential':'Kullanıcı adı ya da şifre yanlış.','auth/invalid-login-credentials':'Kullanıcı adı ya da şifre yanlış.','auth/user-not-found':'Bu e-postayla hesap yok.','auth/invalid-email':'E-posta adresi geçersiz.','auth/email-already-in-use':'Bu e-posta başka bir hesapta kullanılıyor.','auth/requires-recent-login':'Güvenlik için şifreni yeniden gir.','auth/too-many-requests':'Çok fazla deneme. Biraz sonra tekrar dene.','auth/weak-password':'Şifre en az 6 karakter olmalı.','auth/network-request-failed':'Bağlantı yok.','auth/credential-already-in-use':'Bu hesap zaten kullanımda.','auth/provider-already-linked':'Bu cihaz zaten bir hesaba bağlı.','auth/operation-not-allowed':'Bu işlem şu an kapalı.'};
const aerr=e=>AERR[e&&e.code]||('Olmadı: '+((e&&e.code)||'bağlantı hatası'));
const row=(lbl,id,type,ph,ac,extra='')=>`<label class="irow"><span>${lbl}</span><input id="${id}" type="${type}" maxlength="${type==='password'?64:type==='email'?80:40}" placeholder="${ph}" autocomplete="${ac}" autocapitalize="off" autocorrect="off" spellcheck="false" ${extra}></label>`;
const recoveryForm=(withPw)=>`
  <div class="card" style="margin-top:12px">
    ${row('E-posta','rMail','email','ad@ornek.com','email','inputmode="email"')}
    ${withPw?row('Şifren','rPass','password','hesap şifren','current-password'):''}
  </div>
  <div class="err" id="rErr" role="alert"></div>
  <div style="padding:8px 16px 0"><button class="pbtn full" id="rGo">Doğrulama bağlantısı gönder</button></div>`;
function bindRecovery(onDone){
  const go=async()=>{
    const email=$('#rMail').value.trim(),pw=$('#rPass')?$('#rPass').value:freshPw,err=$('#rErr');
    err.textContent='';
    if(!MAIL_RE.test(email)){err.textContent='Geçerli bir e-posta adresi yaz.';shake('#rMail');return}
    if(!pw){err.textContent='Şifreni yaz.';shake('#rPass');return}
    const b=$('#rGo');b.disabled=true;b.textContent='Gönderiliyor…';
    try{await addRecovery(email,pw);toast(`Doğrulama bağlantısı ${email} adresine gönderildi`);onDone()}
    catch(e){console.error(e);err.textContent=aerr(e);b.disabled=false;b.textContent='Doğrulama bağlantısı gönder'}
  };
  setTimeout(()=>{$('#rGo').onclick=go;$('#rMail').onkeydown=e=>{if(e.key==='Enter')go()}},0);
}

function openAccount(tab){
  if(tab==='notif')return openNotif();
  const sh=$('#acctSheet');
  if(S.username){
    const em=auth&&auth.currentUser&&auth.currentUser.email,verified=!isFake(em);
    if(tab==='welcome'){
      sh.innerHTML=shead('Kaydedildi')+`
        <div class="prof"><span class="big0">${esc(initial(S.username))}</span><h2>@${esc(S.username)}</h2><p>Serilerin bu kullanıcı adıyla kaydedildi.</p></div>
        <span class="lbl">Kurtarma e-postası (isteğe bağlı)</span>
        <p class="foot" style="padding-top:0">Şifreni unutursan sıfırlama bağlantısı bu adrese gider. Eklemesen de hesabın çalışır.</p>
        ${recoveryForm(!freshPw)}
        <div style="padding:10px 16px 0"><button class="pbtn full" data-close style="background:var(--fill2);color:var(--label)">Şimdi değil</button></div>`;
      bindRecovery(()=>closeModal('acctModal'));
    }else if(tab==='recovery'){
      sh.innerHTML=shead('Kurtarma e-postası')+`
        <p class="foot" style="padding-top:4px">Şifreni unutursan sıfırlama bağlantısı bu adrese gider. Adresi onaylamak için gelen bağlantıya dokun.</p>
        ${recoveryForm(true)}`;
      bindRecovery(()=>openAccount());
    }else{
      const rec=verified?`<div class="irow"><span>Kurtarma e-postası</span><span style="margin-left:auto;color:var(--sec);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(em)}</span></div>`
        :S.recoveryPending?`<div class="irow" style="align-items:flex-start;padding-top:12px;padding-bottom:12px"><span style="flex:1">Doğrulama bekleniyor<small style="display:block;font-size:13px;color:var(--sec);margin-top:2px">${esc(S.recoveryPending)} adresine gelen bağlantıya dokun.</small></span></div>`:'';
      sh.innerHTML=shead('Hesap')+`
        <div class="prof"><span class="big0">${esc(initial(S.username))}</span><h2>@${esc(S.username)}</h2><p>Serilerin bu kullanıcı adıyla kayıtlı. Başka bir cihazda aynı adla giriş yapıp geri alabilirsin.</p></div>
        <span class="lbl" id="frLbl">Arkadaşlar</span><div class="card" id="frCard">${friendsHTML()}</div>
        <div class="err" id="fErr" role="alert"></div>
        <div class="card" style="margin-top:8px">${rec}<button class="act" data-atab="recovery" ${rec?'style="border-top:.5px solid var(--sep)"':''}>${verified||S.recoveryPending?'Kurtarma e-postasını değiştir':'Kurtarma e-postası ekle'}</button></div>
        ${a2hsCard()}<div class="card" style="margin-top:16px"><button class="act" data-atab="notif">Bildirimler</button></div>
        <div class="card" style="margin-top:16px">
          <button class="act" data-logout>Çıkış yap</button>
          <button class="act red" data-delacct>Hesabı ve serileri sil</button>
        </div>
`;
      setTimeout(bindFriends,0);
    }
    openModal('acctModal');
    if(tab==='friends')setTimeout(()=>{$('#frLbl').scrollIntoView({block:'start'});$('#fName').focus()},300);
    return;
  }
  tab=tab||'reg';
  if(tab==='reset'){
    sh.innerHTML=shead('Şifremi unuttum')+`
      <p class="foot" style="padding-top:4px">Hesabına eklediğin kurtarma e-postasını yaz. Şifre sıfırlama bağlantısı gönderilecek. Yeni şifrenle giriş yaparken kullanıcı adın ya da e-postan kullanılabilir.</p>
      <div class="card" style="margin-top:12px">${row('E-posta','pMail','email','ad@ornek.com','email','inputmode="email"')}</div>
      <div class="err" id="pErr" role="alert"></div>
      <div style="padding:8px 16px 0"><button class="pbtn full" id="pGo">Sıfırlama bağlantısı gönder</button></div>
      <div style="padding:10px 16px 0"><button class="pbtn full" data-atab="in" style="background:var(--fill2);color:var(--label)">Girişe dön</button></div>`;
    setTimeout(()=>{$('#pGo').onclick=async()=>{
      const email=$('#pMail').value.trim(),err=$('#pErr');err.textContent='';
      if(!MAIL_RE.test(email)){err.textContent='Geçerli bir e-posta adresi yaz.';shake('#pMail');return}
      if(cloudState!=='ok'){err.textContent='Buluta bağlanılamadı, biraz sonra tekrar dene.';return}
      const b=$('#pGo');b.disabled=true;b.textContent='Gönderiliyor…';
      try{await sendReset(email);toast('Bu e-posta bir hesaba kayıtlıysa sıfırlama bağlantısı gönderildi');openAccount('in')}
      catch(e){console.error(e);err.textContent=aerr(e);b.disabled=false;b.textContent='Sıfırlama bağlantısı gönder'}
    }},0);
    openModal('acctModal');return;
  }
  const reg=tab==='reg';
  sh.innerHTML=shead('Serilerini kaydet')+`
    <div class="seg" id="acctSeg"><button data-atab="reg" class="${reg?'sel':''}">Kayıt ol</button><button data-atab="in" class="${reg?'':'sel'}">Giriş yap</button></div>
    <p class="foot" style="padding-top:14px">${reg?'Bir kullanıcı adı ve şifre belirle. Serilerin bu adla kaydedilir; başka cihazda ya da veriler silinirse geri alabilirsin.':'Kullanıcı adın (ya da kurtarma e-postan) ve şifrenle giriş yap. Bu cihazdaki seriler hesabınla birleştirilir.'}</p>
    <div class="card" style="margin-top:12px">
      ${reg?row('Kullanıcı adı','aName','text','ör. murat','username'):row('Kullanıcı adı','aName','text','ad ya da e-posta','username')}
      ${row('Şifre','aPass','password','en az 6 karakter',reg?'new-password':'current-password')}
      ${reg?row('Şifre (tekrar)','aPass2','password','şifreyi yeniden yaz','new-password'):''}
    </div>
    <div class="err" id="aErr" role="alert"></div>
    <div style="padding:8px 16px 0"><button class="pbtn full" id="aGo">${reg?'Kaydet':'Giriş yap'}</button></div>
    ${reg?'':'<div style="padding:6px 16px 0;text-align:center"><button class="act" data-atab="reset" style="text-align:center;font-size:15px">Şifremi unuttum</button></div>'}
    ${reg?'<p class="foot">Kullanıcı adı: küçük harf, rakam, nokta ve alt çizgi; 3–20 karakter.</p>':''}
    ${a2hsCard()}<div class="card" style="margin-top:20px"><button class="act" data-atab="notif">Bildirimler</button></div>`;
  const go=async()=>{
    let id=$('#aName').value.trim();const pw=$('#aPass').value,err=$('#aErr');
    err.textContent='';
    const isMail=!reg&&id.includes('@');
    if(!isMail)id=id.toLocaleLowerCase('tr').replace(/ı/g,'i');
    if(isMail?!MAIL_RE.test(id):!NAME_RE.test(id)){err.textContent=isMail?'Geçerli bir e-posta adresi yaz.':'Kullanıcı adı 3–20 karakter olmalı: küçük harf, rakam, nokta, alt çizgi.';shake('#aName');return}
    if(pw.length<6){err.textContent='Şifre en az 6 karakter olmalı.';shake('#aPass');return}
    if(reg&&pw!==$('#aPass2').value){err.textContent='Şifreler aynı değil.';shake('#aPass2');return}
    if(cloudState!=='ok'){err.textContent='Buluta bağlanılamadı, biraz sonra tekrar dene.';return}
    const b=$('#aGo');b.disabled=true;b.textContent='Bekle…';
    try{
      if(reg){await register(id,pw);render();openAccount('welcome')}
      else{await login(id,pw);toast(`Hoş geldin @${S.username}`);closeModal('acctModal');render()}
    }catch(e){console.error(e);err.textContent=aerr(e);b.disabled=false;b.textContent=reg?'Kaydet':'Giriş yap'}
  };
  setTimeout(()=>{$('#aGo').onclick=go;const last=$(reg?'#aPass2':'#aPass');last.onkeydown=e=>{if(e.key==='Enter')go()}},0);
  openModal('acctModal');
}

