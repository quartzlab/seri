/* Seri · Arkadaşlar ve gelen istekler. Klasik betik: fonksiyonlar ve değişkenler ortak (global); dosyalar index.html'deki sırayla yüklenir. */
/* ================= ARKADAŞLAR ve İSTEKLER =================
   inbox/{alıcı}/items: arkadaşlık isteği (friend), kabul bildirimi (accept), grup daveti (group),
   grupta hatırlatma (nudge; n_<gid>_<gönderen>, alıcı silmez, kural 12 saatte bir yazdırır).
   Yalnızca hesabı (kullanıcı adı) olanlar arkadaş ekleyebilir. */
const inRef=u=>fb.collection(db,'inbox',u,'items');
const itRef=(u,id)=>fb.doc(db,'inbox',u,'items',id);
let INBOX=[],inboxOff=null,inboxUid=null;
function startInbox(){
  if(!fb||!me)return;
  if(inboxOff){if(inboxUid===me)return;inboxOff();inboxOff=null}
  inboxUid=me;
  inboxOff=fb.onSnapshot(inRef(me),qs=>{
    const items=[];qs.forEach(d=>items.push(normIn({...d.data(),id:d.id})));
    gotNudges(items.filter(x=>x.type==='nudge'));
    items.filter(x=>x.type==='accept').forEach(x=>{
      if(!S.friends[x.from]){S.friends[x.from]=x.fromName;unGone('f:'+x.from);save();toast(`@${x.fromName} arkadaşlık isteğini kabul etti`)}
      fb.deleteDoc(itRef(me,x.id)).catch(()=>{});
    });
    INBOX=items.filter(x=>x.type==='friend'||x.type==='group').sort((a,b)=>ms(b.at)-ms(a.at));
    render();drawFriends();
  },e=>console.warn('inbox',e.code));
}
/* Hatırlat: grupta bugün yapmamış üyeye bildirim; kişi başına günde bir (S.ndg). */
const ndKey=(gid,u)=>gid+':'+u;
const nudged=(gid,u)=>!!(S.ndg&&S.ndg.d===today()&&S.ndg.k.includes(ndKey(gid,u)));
async function nudge(b){
  const gid=b.dataset.nudge,u=b.dataset.to,g=G[gid];
  if(!g||!g.doc||!g.members||!fb||nudged(gid,u)||b.disabled)return;
  const who=(g.members[u]||{}).nick||'',my=g.members[me]||{};
  b.disabled=true;
  try{
    await fb.setDoc(itRef(u,'n_'+gid+'_'+me),{type:'nudge',gid,gname:String(g.doc.name||''),gemoji:String(g.doc.emoji||''),from:me,fromName:String(my.nick||S.username||'').slice(0,20),at:fb.serverTimestamp()});
    ping(u,'n_'+gid+'_'+me);
    if(!S.ndg||S.ndg.d!==today())S.ndg={d:today(),k:[]};
    S.ndg.k.push(ndKey(gid,u));save();
    b.classList.add('on');b.setAttribute('aria-label','Hatırlatıldı');
    toast(`${who} hatırlatıldı`);
  }catch(e){console.error(e);toast('Hatırlatma gönderilemedi')}
  finally{b.disabled=false}
}
function gotNudges(list){
  const seen=S.ndSeen||0,t=today();
  const fresh=list.filter(x=>ms(x.at)>seen&&Date.now()-ms(x.at)<12*3600e3&&S.groups.includes(x.gid));
  const max=Math.max(seen,...list.map(x=>ms(x.at)));
  if(max>seen){S.ndSeen=max;save()}
  const x=fresh.filter(x=>{const g=G[x.gid],m=g&&g.members&&g.members[me];return !(m&&m.lastDate===t)}).sort((a,b)=>ms(b.at)-ms(a.at))[0];
  if(x)toast(`${x.fromName||'Biri'} hatırlattı: ${x.gname||'seri'} seni bekliyor`);
}
/* Bildirim Worker'ı (worker/): gelen kutusuna yazınca haber verilir, alıcıya anında bildirim gider.
   Gövde düz metin (ön kontrol isteği olmasın); hata olursa dakikalık tur yine gönderir. */
const PING='https://seri-push.im-muratdogan.workers.dev/ping';
/* Worker'a "şu öğeyi yazdım" der; kimlik belgesiyle (yalnızca öğeyi yazan tetikleyebilir) */
const ping=(u,id)=>{try{const cu=auth&&auth.currentUser;if(!cu)return;cu.getIdToken().then(t=>fetch(PING,{method:'POST',body:JSON.stringify({uid:u,id,t}),keepalive:true})).catch(()=>{})}catch(e){}};
const send=(u,id,data)=>fb.setDoc(itRef(u,id),{...data,from:me,fromName:S.username,at:fb.serverTimestamp()}).then(r=>{ping(u,id);return r});
function inboxRow(x){
  const by=`<b style="font-weight:600">@${esc(x.fromName)}</b>`;
  const [ic,bg,ti,sub,yes]=x.type==='group'
    ?[emoHTML(x.gemoji),col(x.gcolor)+'33',esc(x.gname),`${by} seni bu gruba davet etti`,'Katıl']
    :[`<span class="av2" style="background:${nickColor(x.fromName)}">${esc(initial(x.fromName))}</span>`,'transparent',`@${esc(x.fromName)}`,'Seni arkadaş olarak eklemek istiyor','Kabul'];
  return `<div class="row inb"><div class="rmain" style="cursor:default"><span class="ico" style="background:${bg}">${ic}</span><span class="mid"><span class="ttl">${ti}</span><span class="sub"><em>${sub}</em></span></span></div><div class="rq"><button class="cap sm tint" data-inyes="${esc(x.id)}">${yes}</button><button class="cap sm" data-inno="${esc(x.id)}" aria-label="Reddet">${IC.x}</button></div></div>`;
}
async function inboxYes(id){
  const x=INBOX.find(i=>i.id===id);if(!x)return;
  const drop=()=>fb.deleteDoc(itRef(me,id)).catch(()=>{});
  if(x.type==='friend'){
    S.friends[x.from]=x.fromName;unGone('f:'+x.from);save();
    await send(x.from,'a_'+me,{type:'accept'}).catch(e=>console.warn(e));
    drop();toast(`@${x.fromName} artık arkadaşın`);drawFriends();return;
  }
  const gid=x.gid;
  if(!gid){drop();toast('Bu davet geçersiz');return}
  if(S.groups.includes(gid)){drop();toast('Zaten bu gruptasın 👋');return}
  try{
    const s=await fb.getDoc(gRef(gid));
    if(!s.exists()){drop();toast('Bu grup artık yok');return}
    const ms_=await fb.getDocs(fb.collection(db,'groups',gid,'members'));
    if(ms_.docs.some(d=>d.id===me)){unGone('g:'+gid);S.groups.push(gid);save();watch(gid);drop();toast('Gruba geri döndün 👋');return}
    showJoin(gid,normG(s.data()),ms_.docs.map(d=>normM(d.data()).nick),drop);
  }catch(e){console.error(e);toast('Grup açılamadı')}
}
async function addFriend(){
  const inp=$('#fName'),err=$('#fErr');err.textContent='';
  const name=inp.value.trim().replace(/^@/,'').toLocaleLowerCase('tr').replace(/ı/g,'i');
  if(!NAME_RE.test(name)){err.textContent='Kullanıcı adını doğru yaz (3–20 karakter).';shake('#fName');return}
  if(name===S.username){err.textContent='Kendini ekleyemezsin 🙂';return}
  if(Object.values(S.friends).includes(name)){err.textContent=`@${name} zaten arkadaşın.`;return}
  const b=$('#fAdd');b.disabled=true;
  try{
    const d=await fb.getDoc(nRef(name));
    if(!d.exists()||isStale(d.data())){err.textContent='Bu kullanıcı adıyla hesap yok.';return}
    const u=d.data().uid;
    const theirs=INBOX.find(x=>x.type==='friend'&&x.from===u);
    if(theirs){await inboxYes(theirs.id);inp.value='';return}
    await send(u,'f_'+me,{type:'friend'});
    inp.value='';toast(`@${name} kullanıcısına arkadaşlık isteği gönderildi`);
  }catch(e){console.error(e);err.textContent='Gönderilemedi: '+(e.code||'bağlantı hatası')}
  finally{b.disabled=false}
}
function friendsHTML(){
  const fr=Object.entries(S.friends).sort((a,b)=>a[1].localeCompare(b[1],'tr'));
  return fr.map(([u,n])=>`<div class="frow"><span class="av2" style="background:${nickColor(n)}">${esc(initial(n))}</span><span class="n">@${esc(n)}</span><button class="cap sm" data-unfriend="${esc(u)}">Çıkar</button></div>`).join('')
    +`<div class="frow"><input id="fName" placeholder="Kullanıcı adıyla ekle" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="21" enterkeyhint="send"><button class="cap sm tint" id="fAdd">Ekle</button></div>`;
}
function drawFriends(){const c=$('#frCard');if(!c||document.activeElement&&document.activeElement.id==='fName')return;c.innerHTML=friendsHTML();bindFriends()}
function bindFriends(){const a=$('#fAdd');if(!a)return;a.onclick=addFriend;$('#fName').onkeydown=e=>{if(e.key==='Enter')addFriend()}}
/* grup ekranı: arkadaşlara uygulama içinden davet */
/* grup kurarken arkadaşlara doğrudan davet (gelen kutusuna istek) */
function drawInv(){
  const fr=Object.entries(S.friends||{}).sort((a,b)=>a[1].localeCompare(b[1],'tr'));
  addSel.inv=(addSel.inv||[]).filter(u=>S.friends[u]);
  $('#invBox').innerHTML=!S.username||!fr.length?'':`<span class="lbl">Arkadaşlarını davet et</span><div class="card">${fr.map(([u,n])=>{const on=addSel.inv.includes(u);
    return `<button type="button" class="frow" data-pinv="${esc(u)}" aria-pressed="${on}"><span class="av2" style="background:${nickColor(n)}">${esc(initial(n))}</span><span class="n">@${esc(n)}</span><span class="ck2"></span></button>`}).join('')}</div>
    <p class="foot">Seçtiklerine grup kurulunca davet gider; kabul ederlerse katılırlar.</p>`;
}
async function sendInvites(gid,list,name,emoji,color){
  const r=await Promise.allSettled(list.map(u=>send(u,'g_'+gid+'_'+me,{type:'group',gid,gname:name,gemoji:emoji,gcolor:color})));
  const ok=r.filter(x=>x.status==='fulfilled').length;
  r.forEach(x=>{if(x.status==='rejected')console.error(x.reason)});
  if(ok)toast(`${ok} arkadaşına davet gönderildi`+(ok<list.length?`, ${list.length-ok} gönderilemedi`:''));
  else if(list.length)toast('Davetler gönderilemedi');
}
function inviteHTML(gid,h){
  if(!S.username)return `<span class="lbl">Arkadaşlarını davet et</span><div class="card"><button class="act" data-acct>Hesap oluştur, arkadaşlarını uygulamadan davet et</button></div>`;
  const fr=Object.entries(S.friends).sort((a,b)=>a[1].localeCompare(b[1],'tr'));
  return `<span class="lbl">Arkadaşlarını davet et</span><div class="card">${fr.length?fr.map(([u,n])=>`<div class="frow"><span class="av2" style="background:${nickColor(n)}">${esc(initial(n))}</span><span class="n">@${esc(n)}</span>${h.members[u]?'<span class="wait">Grupta</span>':`<button class="cap sm tint" data-ginv="${esc(gid)}" data-to="${esc(u)}">Davet et</button>`}</div>`).join('')
    :'<button class="act" data-atab="friends">Arkadaş ekle</button>'}</div>`;
}
async function groupInvite(b){
  const gid=b.dataset.ginv,u=b.dataset.to,g=G[gid];if(!g||!g.doc)return;
  b.disabled=true;b.textContent='Gönderiliyor…';
  try{await send(u,'g_'+gid+'_'+me,{type:'group',gid,gname:g.doc.name,gemoji:g.doc.emoji,gcolor:g.doc.color});b.textContent='Gönderildi'}
  catch(e){console.error(e);b.disabled=false;b.textContent='Davet et';toast('Davet gönderilemedi')}
}

async function leaveGroup(gid){
  try{await fb.deleteDoc(mRef(gid))}catch(e){console.error(e)}
  unwatch(gid);markGone('g:'+gid);S.groups=S.groups.filter(x=>x!==gid);delete S.gseen[gid];save();pushNow();
  closeModal('detailModal');render();toast('Gruptan ayrıldın');
}

