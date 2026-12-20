/* Seri · Sabitler, durum (S), yardımcılar, aralıklı/belirli gün hesapları, gün denetimi (audit). Klasik betik: fonksiyonlar ve değişkenler ortak (global); dosyalar index.html'deki sırayla yüklenir. */
const STAGES=[
  {days:7, name:'Kıvılcım',icon:'🔥',bonus:50, color:'#ff6b4a'},
  {days:14,name:'Alev',    icon:'⚡',bonus:100,color:'#f5b041'},
  {days:21,name:'Yıldız',  icon:'⭐',bonus:160,color:'#38bdf8'},
  {days:40,name:'Efsane',  icon:'👑',bonus:400,color:'#a78bfa'},
];
/* Bölümler birikimli: hedefler toplam gün (7, 14, 21, 40). Kayıtta progress = bulunulan bölümde geçen gün,
   bölümün kendi uzunluğu sLen (7, 7, 7, 19). Ekranda gösterilen birikimli sayı cum(). */
const sBase=i=>i>0?STAGES[Math.min(i,3)-1].days:0;
const sLen=i=>STAGES[Math.min(i,3)].days-sBase(i);
const cum=h=>h.mastered?STAGES[3].days:Math.min(sBase(h.stageIdx||0)+(h.progress||0),STAGES[Math.min(h.stageIdx||0,3)].days);
/* bölüm uzunluğunu aşan ilerlemeyi sonraki bölümlere taşır; atlanan bölümlerin dizinlerini döndürür */
function stageUp(o){
  const done=[];
  while(!o.mastered&&(o.progress||0)>=sLen(o.stageIdx||0)){
    const si=o.stageIdx||0;done.push(si);
    if(si>=3){o.mastered=true;o.progress=sLen(3)}else{o.progress-=sLen(si);o.stageIdx=si+1}
  }
  return done;
}
const EMOJIS=['🏃','💧','📚','🧘','🥗','💪','😴','✍️','🎸','🧹','🚭','📵','🙏','🌱','🧠','🦷','🚶','🍎','🎨','🗣️','💰','☀️','🧊','📝'];
const COLORS=['#FF9F0A','#FFD60A','#30D158','#0A84FF','#BF5AF2','#FF375F'];
const CNAMES=['Turuncu','Sarı','Yeşil','Mavi','Mor','Pembe'];
const CMAP={'#ff6b4a':'#FF9F0A','#f5b041':'#FFD60A','#34d399':'#30D158','#38bdf8':'#0A84FF','#a78bfa':'#BF5AF2','#f472b6':'#FF375F'};
/* renk yalnızca #RRGGBB olabilir: başkasının yazdığı grup/davet rengi HTML'e süzülmeden girmesin */
const col=c=>CMAP[String(c||'').toLowerCase()]||(/^#[0-9a-f]{6}$/i.test(c)?c:'#8E7CFF');
const ink=c=>col(c)==='#FFD60A'?'#000':'#fff';
const QUOTES=['Bugünün görevleri seni bekliyor','Seriyi koru','Tutarlılık > yoğunluk','Bir sonraki seviyeye az kaldı','Hedef: 40 gün'];
const KEY='seri-v1';
const FB_CFG={apiKey:"AIzaSyDcsLGXN8Jiesl43ZiZ0Pd9hFGSjVNfnCM",authDomain:"seri-79cae.firebaseapp.com",projectId:"seri-79cae",messagingSenderId:"262525359607",appId:"1:262525359607:web:96f38bf36ae74d6cf6caf2"};
const FBV='10.12.2';

const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const gidGen=()=>{const a='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';const r=crypto.getRandomValues(new Uint8Array(10));r.forEach(n=>s+=a[n%a.length]);return s};
const pad=n=>String(n).padStart(2,'0');
const dkey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>dkey(new Date());
const addDays=(k,n)=>{const[y,m,d]=k.split('-').map(Number);return dkey(new Date(y,m-1,d+n))};
const need=l=>60+l*40;
const nickColor=n=>{let h=0;for(const c of String(n))h=(h*31+c.charCodeAt(0))>>>0;return COLORS[h%COLORS.length]};
const initial=n=>(String(n).trim()[0]||'?').toLocaleUpperCase('tr');
const SEG=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('tr',{granularity:'grapheme'}):null;
const GRE=/\p{RI}\p{RI}|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*|[0-9#*]\uFE0F?\u20E3|[\s\S]/gu;
const graphemes=v=>SEG?[...SEG.segment(String(v||''))].map(x=>x.segment):(String(v||'').match(GRE)||[]);
const isEmoji=g=>/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(g);
/* simge: 1–3 emoji, kutuya sığacak boyutta */
const emoHTML=e=>{const g=graphemes(e).filter(isEmoji).slice(0,3);if(!g.length)g.push(String(e||''));const n=g.length;return `<span class="em${n>1?' e'+n:''}">${g.map(x=>`<i>${esc(x)}</i>`).join('')}</span>`};

let S=load();
S.groups=S.groups||[];S.gseen=S.gseen||{};S.friends=S.friends||{};
S.lastOpen=Date.now();
S.habits.forEach(h=>{h.color=col(h.color)});
let fresh=null;
const seen=new Set();

function load(){
  try{const d=JSON.parse(localStorage.getItem(KEY));if(d&&Array.isArray(d.habits))return d}catch(e){}
  return {habits:[],xp:0,level:1,sound:true,groups:[],gseen:{}};
}
/* silinen alışkanlıkları ve ayrılınan grupları hatırla: hesap eşitlenirken geri gelmesinler */
function markGone(k){S.gone=S.gone||{};S.gone[k]=Date.now()}
function unGone(k){S.gone=S.gone||{};S.gone[k]=-Date.now()}
/* alışkanlık başına değişiklik zamanı (h.mt): cihazlar arası eşitlemede hangi sürümün yeni olduğunu bu belirler.
   save() her alışkanlığın son kaydedilen halini hatırlar, değişene şimdiki zamanı yazar. rec: yalnızca hatırla (buluttan gelen).
   audit() save(true) ile kaydeder: kaçırılan günün kırılması yeni değişiklik sayılmaz, yoksa günlerce açılmamış bir cihazın
   eski verisi öbür cihazdaki güncel seriyi ezerdi. Bulut verisi gelince audit yeniden çalışır. */
let hSnap=null;
function stampHabits(rec){
  const m=new Map(),now=Date.now();
  S.habits.forEach(h=>{const {mt,undo,...r}=h,j=JSON.stringify(r);if(!rec&&hSnap&&hSnap.get(h.id)!==j)h.mt=now;m.set(h.id,j)});
  hSnap=m;
}
function save(quiet){stampHabits(quiet);S.updated=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){toast('Kaydedilemedi: tarayıcı depolaması kapalı olabilir')}queuePush();queueNotif()}
const find=id=>S.habits.find(h=>h.id===id);

function addXP(n){
  S.xp+=n;let up=false;
  while(S.xp>=need(S.level)){S.xp-=need(S.level);S.level++;up=true}
  return up;
}

/* ---------- aralıklı seri: en geç N günde bir ---------- */
const iv=h=>h&&!h.group&&h.every>1?h.every:0;
const dnum=k=>{const[y,m,d]=k.split('-').map(Number);return Date.UTC(y,m-1,d)/864e5};
/* son gün: son seanstan N gün sonra. seri yoksa (hiç yapılmamış ya da bozulmuş) null */
/* haftanın belirli günleri: days = getDay() değerleri (0 pazar). seçili bir gün yapılmadan geçerse seri bozulur */
const sch=h=>h&&!h.group&&Array.isArray(h.days)&&h.days.length?h.days:null;
const per=h=>!!(iv(h)||sch(h));
const wday=k=>((dnum(k)+4)%7+7)%7;
const isSch=(h,k)=>sch(h).includes(wday(k));
/* k'dan sonraki (incl ise k dahil) ilk seçili gün */
const schNext=(h,k,incl)=>{let d=incl?k:addDays(k,1);for(let i=0;i<7&&!isSch(h,d);i++)d=addDays(d,1);return d};
const ivDue=h=>h.lastDate&&h.streak>0?(sch(h)?schNext(h,h.lastDate):addDays(h.lastDate,h.every)):null;
const ivLeft=(h,t)=>{const d=ivDue(h);return d?dnum(d)-dnum(t):-1};
const everyTxt=n=>n>1?`${n} günde bir`:'Her gün';
const DORD=[1,2,3,4,5,6,0],GKISA=['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'],GHARF=['P','P','S','Ç','P','C','C'];
const daysTxt=ds=>DORD.filter(d=>ds.includes(d)).map(d=>GKISA[d]).join(', ');
const daysLong=ds=>{const a=DORD.filter(d=>ds.includes(d)).map(d=>TR_GUN[d]);return a.length>1?a.slice(0,-1).join(', ')+' ve '+a.at(-1):a[0]||''};
const freqTxt=h=>sch(h)?daysTxt(h.days):everyTxt(h.every);
const dayLbl=(k,t)=>{const l=dnum(k)-dnum(t);return l===0?'bugün':l===1?'yarın':TR_GUN[wday(k)]};
const capTR=s=>s?s[0].toLocaleUpperCase('tr')+s.slice(1):s;
const nextTxt=(h,t)=>{if(sch(h))return dayLbl(schNext(h,t,h.lastDate!==t),t);const l=ivLeft(h,t),d=ivDue(h);if(l<0)return '';if(l===0)return 'bugün';if(l===1)return 'yarın';const[y,m,dd]=d.split('-').map(Number);return TR_GUN[new Date(y,m-1,dd).getDay()]};

/* ---------- geriye dönük düzenleme: seri, bölüm ve sayılar geçmişten yeniden hesaplanır ---------- */
const RETRO_DAYS=7;
const canRetro=h=>!h.group&&!h.mastered&&!(h.rounds>0);
function retroOk(h,k){const t=today(),first=[h.created,...(h.history||[])].filter(Boolean).sort()[0]||t;
  return canRetro(h)&&k<t&&k>=addDays(t,-RETRO_DAYS)&&k>=first&&!(sch(h)&&!isSch(h,k))}
function rebuild(h){
  const t=today(),y=addDays(t,-1),hs=[...new Set(h.history||[])].sort();
  let st=0,best=0,br=0,prev=null,idx=0,p=0;
  const brk=()=>{if(st>0||p>0)br++;st=0;p=0};
  for(const d of hs){
    if(prev&&(per(h)?(sch(h)?schNext(h,prev)<d:dnum(d)-dnum(prev)>h.every):addDays(prev,1)<d))brk();
    st++;best=Math.max(best,st);
    if(!per(h)){p++;const o={stageIdx:idx,progress:p};stageUp(o);idx=o.stageIdx;p=o.progress}
    prev=d;
  }
  if(prev&&(per(h)?(sch(h)?schNext(h,prev)<t:addDays(prev,h.every)<t):prev<y)){if(per(h)){if(st>0)br++;st=0}else{if(p>0)br++;st=0;p=0}}
  Object.assign(h,{history:hs,streak:st,best:Math.max(h.best||0,best),total:hs.length,breaks:br,lastDate:prev||null});
  if(!per(h))Object.assign(h,{stageIdx:idx,progress:p});
}
function retroToggle(id,k){
  const h=find(id);if(!h||!retroOk(h,k))return;
  const on=h.history.includes(k);
  h.history=on?h.history.filter(d=>d!==k):[...h.history,k];
  rebuild(h);
  /* bugün işaretliyse "Bugünü geri al" yeni geçmişe göre dönsün */
  if(h.undo&&h.undo.date===today()&&h.lastDate===today()){
    const old=JSON.parse(h.undo.snap),{undo,...c}=JSON.parse(JSON.stringify(h));
    c.history=c.history.filter(d=>d!==today());rebuild(c);c.sd=old.sd;
    h.undo.snap=JSON.stringify(c);
  }
  save();
}

/* ---------- yerel: gün atlandıysa seriyi kır ---------- */
function audit(){
  const y=addDays(today(),-1);const broken=[];
  delete S.frz;delete S.frzAt; // seri dondurma kaldırıldı (eski kayıtlarda kalan h.frz okunmaz)
  if(S.gundo)Object.keys(S.gundo).forEach(k=>{if(S.gundo[k].date!==today())delete S.gundo[k]});
  S.habits.forEach(h=>{
    if(!per(h)&&stageUp(h).length)save(true);
    if(per(h)){
      if(h.streak>0&&ivDue(h)<today()){h.streak=0;h.breaks=(h.breaks||0)+1;broken.push(h)}
      if(h.undo&&h.undo.date!==today())delete h.undo;
      return;
    }
    if(h.mastered||!h.lastDate)return;
    if(h.lastDate<y){
      if(h.progress>0){h.progress=0;h.breaks=(h.breaks||0)+1;broken.push(h)}
      h.streak=0;
    }
    if(h.undo&&h.undo.date!==today())delete h.undo;
  });
  if(broken.length){
    save(true);
    const h=broken[0],st=STAGES[h.stageIdx];
    setTimeout(()=>toast(`😢 ${h.emoji} ${h.name}: seri bozuldu. `+(sch(h)?`${daysTxt(h.days)} günlerinde yaparak yeniden başla.`:iv(h)?`${everyTxt(h.every)} yaparak yeniden başla.`:`${st.days} günlük hedef baştan başlıyor.`)+(broken.length>1?` (+${broken.length-1} alışkanlık daha)`:'')),600);
  }
  stampHabits(true); // kaydedilmeden yapılan değişiklikler de (ör. bölüm başında seri sıfırlama) yeni sayılmasın
}

