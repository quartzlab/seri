/* Seri · Firebase: oturum, eşitleme, gruplar. Klasik betik: fonksiyonlar ve değişkenler ortak (global); dosyalar index.html'deki sırayla yüklenir. */
/* ================= BULUT (Firebase) ================= */
let fb=null,db=null,me=null,cloudState='loading',authM=null,auth=null;
const G={};
/* başka üyelerin yazdığı veri (grup, üyelik, gelen kutusu): ekrana basılmadan önce türler zorlanır (kurallar da denetler) */
const DRE=/^\d{4}-\d{2}-\d{2}$/,GID_RE=/^[A-Za-z0-9]{6,24}$/;
const nInt=(v,max=1e6)=>{v=Math.floor(+v);return Number.isFinite(v)?Math.min(max,Math.max(0,v)):0};
const nDay=v=>typeof v==='string'&&DRE.test(v)?v:null;
function normStage(o){
  const r={...(o||{})};
  ['progress','streak','best','total','breaks'].forEach(k=>{if(k in r)r[k]=nInt(r[k])});
  if('stageIdx' in r)r.stageIdx=nInt(r.stageIdx,3);
  if('lastDate' in r)r.lastDate=nDay(r.lastDate);
  if('mastered' in r)r.mastered=r.mastered===true;
  if('history' in r)r.history=Array.isArray(r.history)?r.history.filter(nDay):[];
  return r;
}
const normM=m=>{const r=normStage(m);r.nick=String(r.nick||'?').slice(0,20);return r};
const normG=d=>{const r=normStage(d);r.name=String(r.name||'').slice(0,40);r.emoji=String(r.emoji||'').slice(0,40);r.color=col(r.color);r.mode=r.mode==='shared'?'shared':'solo';r.created=nDay(r.created);return r};
const normIn=x=>({...x,type:String(x.type||''),from:String(x.from||''),fromName:String(x.fromName||'').slice(0,20),gid:GID_RE.test(x.gid)?x.gid:'',gname:String(x.gname||'').slice(0,40),gemoji:String(x.gemoji||'').slice(0,40),gcolor:col(x.gcolor)});
/* grupların son hâli bu cihazda saklanır: açılışta buluttan beklemeden hemen görünür, sonra canlı veriyle güncellenir */
const GC_KEY='seri-gcache';
let GC={};try{GC=JSON.parse(localStorage.getItem(GC_KEY))||{}}catch(e){}
let gcT=null;
function saveGC(){clearTimeout(gcT);gcT=setTimeout(()=>{try{localStorage.setItem(GC_KEY,JSON.stringify(GC))}catch(e){}},400)}
const normMs=o=>Object.fromEntries(Object.entries(o||{}).map(([u,m])=>[u,normM(m)]));
S.groups.forEach(gid=>{const c=GC[gid];if(c&&c.doc)G[gid]={doc:normG(c.doc),members:normMs(c.members),loaded:true,cached:true,unsub:[]}});

async function initCloud(){
  setTimeout(()=>{if(cloudState==='loading'){cloudState='err';render()}},20000);
  try{
    const [appM,aM,fsM]=await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FBV}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FBV}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FBV}/firebase-firestore.js`)]);
    const app=appM.initializeApp(FB_CFG);
    /* iOS Safari'de IndexedDB kapanınca kaybolabiliyor; kimliği önce localStorage'da tut (eski kayıtlar otomatik taşınır) */
    authM=aM;auth=authM.initializeAuth(app,{persistence:[authM.browserLocalPersistence,authM.indexedDBLocalPersistence,authM.inMemoryPersistence]});
    fb=fsM;db=fsM.getFirestore(app);
    await new Promise((res,rej)=>{
      const off=authM.onAuthStateChanged(auth,u=>{
        if(u){me=u.uid;off();res()}
        else authM.signInAnonymously(auth).catch(rej);
      },rej);
    });
    cloudState='ok';
    if(S.uid!==me){S.prevUid=S.uid||S.prevUid;S.uid=me;save()}
    S.groups.forEach(watch);render();
    await accountBoot();
    (S.leave||[]).forEach(gid=>fb.deleteDoc(mRef(gid)).catch(()=>{}));delete S.leave;
    S.groups.forEach(watch);
    touch();startInbox();notifBoot();
    handleHash();
    addEventListener('hashchange',handleHash);
    render();
  }catch(e){
    console.error(e);cloudState='err';render();
    if(/g=/.test(location.hash))toast('Bulut bağlantısı kurulamadı, davet açılamadı.');
  }
}
const gRef=gid=>fb.doc(db,'groups',gid);
const mRef=(gid,u)=>fb.doc(db,'groups',gid,'members',u||me);

function watch(gid){
  if(!fb||(G[gid]&&!G[gid].cached))return;
  const g=G[gid]||(G[gid]={doc:null,members:{},loaded:false,unsub:[]});
  g.cached=false;g.unsub=[];
  setTimeout(()=>{if(G[gid]===g&&!(g.loaded&&g.doc)&&!g.missing){g.err=true;render()}},15000);
  g.unsub.push(fb.onSnapshot(gRef(gid),{includeMetadataChanges:true},s=>{
    /* bağlantı zayıfken önbellekten gelen "yok" cevabı silinmiş demek değil: sunucu söyleyene kadar bekle */
    if(!s.exists()){if(s.metadata.fromCache)return;g.missing=true;render();return}
    g.missing=false;g.doc=normG(s.data());if(!s.metadata.fromCache)g.live=true;GC[gid]={...(GC[gid]||{}),doc:g.doc};saveGC();
    syncShared(gid);auditGroup(gid);render();
  },e=>{console.error(e);g.err=true;render()}));
  g.unsub.push(fb.onSnapshot(fb.collection(db,'groups',gid,'members'),{includeMetadataChanges:true},qs=>{
    const srv=!qs.metadata.fromCache;
    if(!srv&&(qs.empty||!qs.docs.some(d=>d.id===me))&&Object.keys(g.members).length)return;
    if(srv)g.srvM=true;
    const m={};qs.forEach(d=>m[d.id]=normM(d.data()));
    g.members=m;g.err=false;
    g.loaded=true;
    if(!m[me]&&srv)reclaim(gid,m);
    GC[gid]={...(GC[gid]||{}),members:m};saveGC();
    auditGroup(gid);render();
  },e=>{console.error(e);g.err=true;render()}));
}
/* tarayıcı kimliği yenilendiyse eski üyeliği yeni kimliğe taşı */
async function reclaim(gid,m){
  const g=G[gid];if(!g||g.reclaiming||g.orphan)return;
  let old=[S.prevUid,S.uid].find(u=>u&&u!==me&&m[u])||null;
  if(!old&&S.nick){const c=Object.keys(m).filter(u=>m[u].nick===S.nick);if(c.length===1)old=c[0]}
  if(!old){g.orphan=true;render();return}
  g.reclaiming=true;
  try{
    const d={...m[old],prev:old};
    await fb.setDoc(mRef(gid),d);
    try{await fb.deleteDoc(mRef(gid,old))}catch(e){console.warn('eski üyelik silinemedi',e)}
  }catch(e){console.error(e);g.orphan=true;render()}
  finally{g.reclaiming=false}
}
function rejoin(gid){
  unwatch(gid);S.groups=S.groups.filter(x=>x!==gid);save();render();
  location.hash='g='+gid;
}
function unwatch(gid){const g=G[gid];if(!g)return;g.unsub.forEach(f=>f());delete G[gid];delete GC[gid];saveGC()}

/* grup kartı için tek tip görünüm */
function groupView(gid){
  const g=G[gid];if(!g||!g.doc||!g.loaded)return null;
  const uid=me||S.uid,my=g.members[uid]||{};
  const shared=g.doc.mode==='shared';
  const t=today(),y=addDays(t,-1);
  let streak;
  if(shared) streak=(g.doc.lastDate===t||g.doc.lastDate===y)?(g.doc.streak||0):0;
  else streak=(my.lastDate===t||my.lastDate===y)?(my.streak||0):0;
  const src0=shared?g.doc:my,src={...src0};stageUp(src);
  return {
    id:gid,group:true,shared,name:g.doc.name,emoji:g.doc.emoji,color:g.doc.color,created:g.doc.created,
    stageIdx:src.stageIdx||0,progress:src.progress||0,mastered:!!src.mastered,
    streak,best:shared?(g.doc.best||0):(my.best||0),breaks:src.breaks||0,
    total:my.total||0,history:my.history||[],lastDate:my.lastDate||null,
    members:g.members,joined:!!g.members[uid]
  };
}

/* ortak seride bölüm atlama / kırılmayı herkese göster */
function syncShared(gid){
  const g=G[gid];if(!g.doc||g.doc.mode!=='shared')return;
  const lvl=(g.doc.stageIdx||0)+(g.doc.mastered?1:0),br=g.doc.breaks||0;
  const prev=S.gseen[gid];
  S.gseen[gid]={lvl,br};save();
  if(!prev)return;
  if(lvl>prev.lvl){
    const st=STAGES[Math.min(lvl-1,3)];const up=addXP(st.bonus);save();
    
    setTimeout(()=>{const v=groupView(gid);if(v)celebrate(v,st,up)},500);
  }else if(br>prev.br){
    setTimeout(()=>toast(`💔 ${g.doc.emoji} ${g.doc.name}: biri bir günü kaçırdı, grup hedefi baştan başlıyor.`),500);
  }
}

/* günü kaçırınca kırma (günde bir kez) */
async function auditGroup(gid){
  const g=G[gid];if(!fb||!g||g.cached||!g.doc||!g.loaded||!g.live||!g.srvM||g.audited===today())return;
  g.audited=today();
  const y=addDays(today(),-1),my=g.members[me];
  try{
    if(my&&my.lastDate&&my.lastDate<y){
      const up={};
      if(my.streak)up.streak=0;
      if(g.doc.mode==='solo'&&!my.mastered&&my.progress>0){
        up.progress=0;up.breaks=(my.breaks||0)+1;
        const st=STAGES[my.stageIdx||0];
        setTimeout(()=>toast(`😢 ${g.doc.emoji} ${g.doc.name}: seri bozuldu. ${st.days} günlük hedef baştan başlıyor.`),700);
      }
      if(Object.keys(up).length)await fb.updateDoc(mRef(gid),up);
    }
    if(g.doc.mode==='shared'&&my&&!g.doc.mastered&&g.doc.progress>0&&(!g.doc.lastDate||g.doc.lastDate<y)){
      await fb.runTransaction(db,async tx=>{
        const s=await tx.get(gRef(gid));const d=normStage(s.data());
        if(d.mastered||!(d.progress>0)||(d.lastDate&&d.lastDate>=y))return;
        tx.update(gRef(gid),{progress:0,streak:0,breaks:(d.breaks||0)+1});
      });
    }
  }catch(e){console.error(e)}
}

async function checkGroup(gid,el){
  const g=G[gid];const t=today();
  if(!g||!g.doc)return;
  if(!fb||g.cached){toast('Buluta bağlanıyor, bir saniye sonra tekrar dene');render();return}
  const my=g.members[me];if(!my||my.lastDate===t)return;
  const solo=g.doc.mode==='solo';
  if(solo&&my.mastered)return;
  const streak=my.lastDate===addDays(t,-1)?(my.streak||0)+1:1;
  const upd={lastDate:t,streak,best:Math.max(my.best||0,streak),total:(my.total||0)+1,history:[...(my.history||[]),t].slice(-370),seen:fb.serverTimestamp()};
  let gain,stageDone=false,st;
  if(solo){
    const o={stageIdx:my.stageIdx||0,progress:(my.progress||0)+1};st=STAGES[o.stageIdx];gain=10+5*o.stageIdx;
    const ups=stageUp(o);stageDone=ups.length>0;ups.forEach(i=>gain+=STAGES[i].bonus);
    if(o.mastered)upd.mastered=true;
    upd.stageIdx=o.stageIdx;upd.progress=o.progress;
  }else gain=10+5*(g.doc.stageIdx||0);
  /* geri alma için işaretlemeden önceki hal (yalnızca bu cihazda, bugün için) */
  (S.gundo||(S.gundo={}))[gid]={date:t,xp:S.xp,level:S.level,snap:Object.fromEntries(GU_KEYS.map(k=>[k,my[k]===undefined?null:my[k]]))};
  Object.assign(my,upd);
  const up=addXP(gain);fresh=gid;save();
  render();
  if(stageDone)setTimeout(()=>{const v=groupView(gid);if(v)celebrate(v,st,up)},350);
  try{
    await fb.updateDoc(mRef(gid),upd);
    if(!solo)await advanceShared(gid);
  }catch(e){console.error(e);toast('Buluta kaydedilemedi. Bağlantını kontrol edip sayfayı yenile.')}
}

const GU_KEYS=['lastDate','streak','best','total','history','stageIdx','progress','mastered'];
/* ortak seride gün herkes için sayıldıysa geri alınamaz */
function canGUndo(gid){
  const g=G[gid],t=today();
  return !!(g&&g.doc&&!g.cached&&g.members[me]&&g.members[me].lastDate===t&&!(g.doc.mode==='shared'&&g.doc.lastDate===t));
}
/* önceki hal kaydı yoksa (başka cihazda ya da eski sürümde işaretlendiyse) mevcut kayıttan geri hesapla */
function deriveGUndo(g,my){
  const t=today(),solo=g.doc.mode==='solo',hist=(my.history||[]).filter(d=>d!==t);
  const snap={lastDate:hist.length?hist[hist.length-1]:null,streak:Math.max(0,(my.streak||1)-1),total:Math.max(0,(my.total||1)-1),history:hist,
    best:(my.best||0)===(my.streak||0)?Math.max(0,(my.best||1)-1):(my.best||0),stageIdx:my.stageIdx??null,progress:my.progress??null,mastered:my.mastered??null};
  let gain=10+5*(g.doc.stageIdx||0);
  if(solo){
    let si=my.stageIdx||0,pr=my.progress||0;
    if(my.mastered){snap.mastered=null;si=3;pr=sLen(3)-1;gain=10+5*si+STAGES[si].bonus}
    else if(pr>0){pr--;gain=10+5*si}
    else if(si>0){si--;pr=sLen(si)-1;gain=10+5*si+STAGES[si].bonus}
    snap.stageIdx=si;snap.progress=pr;
  }
  return {snap,gain};
}
function subXP(n){S.xp-=n||0;while(S.xp<0&&S.level>1){S.level--;S.xp+=need(S.level)}if(S.xp<0)S.xp=0}
async function undoGroup(gid){
  if(!canGUndo(gid)){const g=G[gid];if(g&&g.doc&&g.doc.mode==='shared'&&g.doc.lastDate===today())toast('Gün herkes için sayıldı, geri alınamaz');return}
  const my=G[gid].members[me],upd={};
  let u=S.gundo&&S.gundo[gid];
  if(!u||u.date!==today())u=deriveGUndo(G[gid],my);
  Object.entries(u.snap).forEach(([k,v])=>{if(v===null){upd[k]=fb.deleteField();delete my[k]}else{upd[k]=v;my[k]=v}});
  if(u.xp!=null){S.xp=u.xp;S.level=u.level}else subXP(u.gain);
  if(S.gundo)delete S.gundo[gid];
  closeModal('detailModal');save();render();toast('Geri alındı');
  try{await fb.updateDoc(mRef(gid),upd)}catch(e){console.error(e);toast('Buluta kaydedilemedi. Bağlantını kontrol edip sayfayı yenile.')}
}

async function advanceShared(gid){
  const t=today(),y=addDays(t,-1);
  const ms=await fb.getDocs(fb.collection(db,'groups',gid,'members'));
  let all=ms.size>0;ms.forEach(d=>{if(d.data().lastDate!==t)all=false});
  if(!all)return;
  const did=await fb.runTransaction(db,async tx=>{
    const s=await tx.get(gRef(gid));const d=normStage(s.data());
    if(d.mastered||d.lastDate===t)return false;
    const cont=d.lastDate===y;
    let si=d.stageIdx||0,pr=(cont?(d.progress||0):0)+1;
    const streak=cont?(d.streak||0)+1:1;
    const upd={lastDate:t,streak,best:Math.max(d.best||0,streak)};
    const o={stageIdx:si,progress:pr};stageUp(o);if(o.mastered)upd.mastered=true;
    upd.stageIdx=o.stageIdx;upd.progress=o.progress;
    tx.update(gRef(gid),upd);return true;
  });
  if(did)setTimeout(()=>toast('🤝 Herkes bugün tamamladı! Grup serisi +1'),900);
}

async function createGroup(){
  const name=$('#hName').value.trim(),nick=$('#gNick').value.trim();
  if(!name){shake('#hName');return}
  if(!nick){shake('#gNick');return}
  if(cloudState!=='ok'){toast(cloudState==='loading'?'Buluta bağlanıyor, birkaç saniye sonra tekrar dene':'Bulut bağlantısı yok, grup kurulamadı');return}
  const btn=$('#addBtn');btn.disabled=true;btn.textContent='Kuruluyor…';
  const gid=gidGen(),t=today();
  try{
    await fb.setDoc(gRef(gid),{name,emoji:addSel.emoji,color:addSel.color,mode:addSel.mode,createdBy:me,created:t,stageIdx:0,progress:0,lastDate:null,streak:0,best:0,breaks:0,mastered:false,seen:fb.serverTimestamp()});
    await fb.setDoc(mRef(gid),newMember(nick,t));
    S.nick=nick;unGone('g:'+gid);S.groups.push(gid);save();watch(gid);
    const inv=[...(addSel.inv||[])];addSel.inv=[];
    closeModal('addModal');
    showShare(gid,name,addSel.emoji);
    if(inv.length)sendInvites(gid,inv,name,addSel.emoji,addSel.color);
  }catch(e){console.error(e);toast('Grup kurulamadı: '+(e.code||'bağlantı hatası'))}
  finally{btn.disabled=false;setAddBtn()}
}
const newMember=(nick,t)=>({nick,joined:t,stageIdx:0,progress:0,streak:0,best:0,total:0,breaks:0,history:[],lastDate:null,mastered:false,seen:fb.serverTimestamp()});

const shareLink=gid=>location.origin+location.pathname+'#g='+gid;
function showShare(gid,name,emoji){
  const link=shareLink(gid),c=col(G[gid]&&G[gid].doc&&G[gid].doc.color);
  const msg=`${emoji} "${name}" alışkanlığına benimle başla! Seri'de birlikte takip edelim:`;
  $('#shareSheet').innerHTML=shead('Davet')+`
    <div class="dh c"><span class="ico" style="background:${c}33">${emoHTML(emoji)}</span><div><h2>Davet linki hazır</h2><p>Linki açan herkes, üye olmadan takma adıyla gruba katılabilir.</p></div></div>
    <div class="card lk" style="margin-top:20px"><input id="shareInp" readonly value="${esc(link)}" aria-label="Davet linki"><button class="cap sm" id="copyBtn">Kopyala</button></div>
    <div style="padding:16px 16px 0"><button class="pbtn full" id="shareBtn">Paylaş</button></div>
    <p class="foot">Linki bilen herkes katılabilir. Yalnızca güvendiğin kişilerle paylaş.</p>`;
  openModal('shareModal');
  $('#copyBtn').onclick=async()=>{
    try{await navigator.clipboard.writeText(link)}catch(e){$('#shareInp').select();document.execCommand('copy')}
    $('#copyBtn').textContent='Kopyalandı';
  };
  $('#shareBtn').onclick=()=>{
    if(navigator.share)navigator.share({title:'Seri',text:msg,url:link}).catch(()=>{});
    else window.open('https://wa.me/?text='+encodeURIComponent(msg+' '+link),'_blank','noopener');
  };
}

async function handleHash(){
  const m=location.hash.match(/g=([A-Za-z0-9]{6,24})/);if(!m||!fb)return;
  const gid=m[1];
  history.replaceState(null,'',location.pathname+location.search);
  if(S.groups.includes(gid)){toast('Zaten bu gruptasın 👋');return}
  try{
    const s=await fb.getDoc(gRef(gid));
    if(!s.exists()){toast('Grup bulunamadı, link hatalı olabilir');return}
    const d=normG(s.data());
    const ms=await fb.getDocs(fb.collection(db,'groups',gid,'members'));
    if(ms.docs.some(x=>x.id===me)){unGone('g:'+gid);S.groups.push(gid);save();watch(gid);toast('Gruba geri döndün 👋');return}
    showJoin(gid,d,ms.docs.map(x=>normM(x.data()).nick));
  }catch(e){console.error(e);toast('Grup açılamadı')}
}
function showJoin(gid,d,nicks,after){
  const c=col(d.color),shared=d.mode==='shared';
  $('#joinSheet').innerHTML=shead('Gruba katıl')+`
    <div class="dh c"><span class="ico" style="background:${esc(c)}33">${emoHTML(d.emoji)}</span><div><h2>${esc(d.name)}</h2><p>${nicks.length} kişi · ${nicks.slice(0,4).map(esc).join(', ')}${nicks.length>4?'…':''}</p></div></div>
    <span class="lbl">Seri türü</span>
    <div class="card"><div class="opt"><span class="t">${shared?'Ortak seri':'Herkes kendi serisi'}<small>${shared?'Gün, ancak herkes yapınca sayılır.':'Aynı hedef, ayrı ilerleme.'}</small></span></div></div>
    <div class="card" style="margin-top:12px"><label class="irow"><span>Takma adın</span><input id="jNick" maxlength="20" placeholder="ör. Ayşe" value="${esc(S.nick||S.username||'')}" autocomplete="off"></label></div>
    <div style="padding:20px 16px 0"><button class="pbtn full" id="joinBtn">Gruba katıl</button></div>`;
  openModal('joinModal');
  $('#joinBtn').onclick=async()=>{
    const nick=$('#jNick').value.trim();if(!nick){shake('#jNick');return}
    $('#joinBtn').disabled=true;$('#joinBtn').textContent='Katılıyor…';
    try{
      await fb.setDoc(mRef(gid),newMember(nick,today()));
      S.nick=nick;unGone('g:'+gid);S.groups.push(gid);save();watch(gid);
      closeModal('joinModal');if(after)after();
      toast(`${d.emoji} ${d.name} grubuna katıldın!`);
    }catch(e){console.error(e);toast('Katılamadın: '+(e.code||'bağlantı hatası'));$('#joinBtn').disabled=false;$('#joinBtn').textContent='Gruba katıl'}
  };
}

