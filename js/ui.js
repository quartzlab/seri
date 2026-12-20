/* Seri · Çizim, adımlar, yerel eylemler, pencereler. Klasik betik: fonksiyonlar ve değişkenler ortak (global); dosyalar index.html'deki sırayla yüklenir. */
/* ---------- çizim ---------- */
function allViews(){
  const v=[...S.habits];
  S.groups.forEach(gid=>{
    const g=G[gid],gv=groupView(gid);
    if(gv&&gv.joined)v.push(gv);
    else v.push({id:gid,group:true,loading:true,missing:!!(g&&g.missing),orphan:!!(g&&g.orphan),err:cloudState==='err'||!!(g&&g.err)});
  });
  return v;
}

const sv=(p,a='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${a}>${p}</svg>`;
const IC={
  ck:sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>','width="16" height="16" stroke-width="3.2"'),
  user:sv('<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6.5 8-6.5s7.2 2.5 8 6.5"/>','stroke-width="2"'),
  pen:sv('<path d="M4 20h4L19 9l-4-4L4 16v4z"/>','width="13" height="13" stroke-width="2.6"'),
  bell:sv('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>','stroke-width="2.2" style="width:17px;height:17px"'),
  x:sv('<path d="M6 6l12 12M18 6L6 18"/>','stroke-width="2.6" style="width:16px;height:16px"'),
  share:sv('<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M8 10H6.5A1.5 1.5 0 005 11.5v8A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5v-8a1.5 1.5 0 00-1.5-1.5H16"/>','stroke-width="2"'),
  lock:sv('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/>','width="16" height="16" stroke-width="2.2" style="color:var(--sec);flex:none"'),
  okc:'<svg width="24" height="24" viewBox="0 0 24 24" role="img" aria-label="Tamam" style="flex:none"><circle cx="12" cy="12" r="11" fill="#30D158"/><path d="M7 12.5l3.3 3.3L17 9" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  people:c=>`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><path d="M16 5.2a3 3 0 010 5.6M18 14.4c1.7.7 2.7 2.2 3 4.6"/></svg>`,
  rep:c=>`<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="flex:none" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 013-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 01-3 3H3"/></svg>`,
};
const SYMP=['<path d="M12.6 1.5c.9 3.7 6.4 6.4 6.4 12.2A7 7 0 015 13.9c0-2.9 1.5-5 3.1-6.4-.1 2.5 1.1 4 2.6 4 .1-3.6-.6-6.4 1.9-10z"/>','<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>','<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>','<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/>'];
const sym=(i,c,s=13)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" style="fill:${c};flex:none" aria-hidden="true">${SYMP[i]}</svg>`;
const TR_AY=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const TR_GUN=['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
const fmtDate=k=>{if(!k)return '';const[y,m,d]=k.split('-').map(Number);return `${d} ${TR_AY[m-1]} ${y}`};
const fmtToday=()=>{const d=new Date();return `${TR_GUN[d.getDay()]}, ${d.getDate()} ${TR_AY[d.getMonth()]}`};

function render(){
  const t=today();
  document.querySelectorAll('[data-acct]').forEach(b=>{
    b.innerHTML=S.username?`<span class="av0" style="width:100%;height:100%;font-size:15px">${esc(initial(S.username))}</span>`:IC.user;
    b.setAttribute('aria-label',S.username?`Hesap: ${S.username}`:'Hesap: serilerini kaydet');
  });
  $('#dateTop').textContent=fmtToday();
  const views=allViews(),has=views.length>0||INBOX.length>0;
  $('#empty').hidden=has;$('#main').hidden=!has;document.querySelectorAll('[data-addbtn]').forEach(b=>b.hidden=!has);
  if(!has){$('#main').innerHTML='';return}
  /* aralıklı seriler son günleri gelene kadar kendi bölümünde bekler, bugünün sayacına girmez */
  const wait=views.filter(h=>!h.loading&&h.lastDate!==t&&(sch(h)?!isSch(h,t):iv(h)&&ivLeft(h,t)>0));
  const wLeft=h=>sch(h)?dnum(schNext(h,t,true))-dnum(t):ivLeft(h,t);
  const live=views.filter(h=>!h.loading),act=live.filter(h=>!h.mastered&&!wait.includes(h));
  const todo=views.filter(h=>h.loading||(!h.mastered&&h.lastDate!==t&&!wait.includes(h)));
  const done=act.filter(h=>h.lastDate===t),mast=live.filter(h=>h.mastered);
  let html='';
  if(act.length){
    const n=done.length,N=act.length,C=2*Math.PI*25,left=N-n;
    html+=`<div class="sum"><svg width="60" height="60" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="25" fill="none" style="stroke:var(--acc)" stroke-opacity=".22" stroke-width="8"/>${n?`<circle cx="30" cy="30" r="25" fill="none" style="stroke:var(--acc);transition:stroke-dasharray .6s" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(C*n/N).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 30 30)"/>`:''}</svg>
      <div><b>Bugün ${n}/${N} tamam</b><span>${left?`${left} alışkanlık seni bekliyor`:'Bugünlük hepsi tamam'}</span></div></div>`;
  }
  const sec=(ti,n)=>`<div class="hdr"><h2>${ti}</h2><span>${n}</span></div>`;
  if(INBOX.length)html=sec('İstekler',INBOX.length)+`<div class="list">${INBOX.map(inboxRow).join('')}</div>`+html;
  if(todo.length)html+=sec('Yapılacak',todo.length)+`<div class="list">${todo.map(h=>h.loading?loadingRow(h):rowHTML(h,t)).join('')}</div>`;
  if(done.length)html+=sec('Tamamlandı',done.length)+`<div class="list">${done.map(h=>rowHTML(h,t)).join('')}</div>`;
  if(wait.length)html+=sec('Aralıklı',wait.length)+`<div class="list">${wait.sort((a,b)=>wLeft(a)-wLeft(b)).map(h=>rowHTML(h,t)).join('')}</div>`;
  if(mast.length)html+=sec('Bitenler',mast.length)+`<div class="list">${mast.map(h=>rowHTML(h,t)).join('')}</div>`;
  $('#main').innerHTML=html;
  views.forEach(h=>{if(!h.loading)seen.add(h.id)});
  fresh=null;
}

function loadingRow(h){
  const [ic,ti,sub,btn]=h.missing?['❓','Grup bulunamadı','Bu grup silinmiş olabilir',`<button class="cap sm" data-forget="${h.id}">Kaldır</button>`]
    :h.orphan?['👋','Üyelik bulunamadı','Bu tarayıcıda oturum yenilenmiş',`<button class="cap sm tint" data-rejoin="${h.id}">Tekrar katıl</button>`]
    :h.err?['⚠️','Bağlantı yok','Grup şu an yüklenemedi',`<button class="cap sm" data-retry>Tekrar dene</button>`]
    :['⏳','Yükleniyor…','Grup buluttan getiriliyor',''];
  return `<div class="row"><div class="rmain"><span class="ico" style="background:var(--fill2)">${ic}</span><span class="mid"><span class="ttl">${ti}</span><span class="sub"><em>${sub}</em></span></span></div><div style="display:grid;place-items:center;padding:0 14px 0 8px">${btn}</div></div>`;
}

function memberLine(h,t){
  const list=Object.entries(h.members).sort((a,b)=>(a[0]===me?-1:b[0]===me?1:0));
  const avs=list.slice(0,5).map(([,m])=>`<span class="av${m.lastDate===t?'':' off'}" style="background:${nickColor(m.nick)}">${esc(initial(m.nick))}</span>`).join('');
  const doneN=list.filter(([,m])=>m.lastDate===t).length;
  const w=list.filter(([,m])=>m.lastDate!==t).map(([,m])=>m.nick);
  let txt=!w.length?'Bugün herkes yaptı':h.shared&&h.lastDate===t?`Bekleniyor: ${w.slice(0,2).map(esc).join(', ')}${w.length>2?` +${w.length-2}`:''}`:`Bugün ${doneN}/${list.length} yaptı`;
  if(h.shared)txt='Ortak · '+txt;
  return `<span class="mem"><span>${avs}</span><small>${txt}</small></span>`;
}

function rowHTML(h,t){
  const c=col(h.color),idx=Math.min(h.stageIdx||0,3),st=STAGES[idx],doneToday=h.lastDate===t;
  const prog=cum(h);
  const N=iv(h),D=sch(h),left=N?ivLeft(h,t):0,off=D&&!doneToday&&!isSch(h,t);
  const ico=N||D?IC.rep(c):h.mastered?sym(3,'#FFD60A',14):sym(idx,c);
  const stk=h.streak?`<span class="stk">${ico}${h.streak}</span>`:'';
  const ST=steps(h),sdn=ST?stepDoneN(h):0,stt=ST?stepTot(h):0;
  const ring=ST?stepRing(stt,sdn,c):!N&&!D&&!h.mastered&&prog?(()=>{const C=2*Math.PI*17.5;return `<svg class="pr" viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="17.5" fill="none" stroke="${c}" stroke-opacity=".22" stroke-width="2.5"/><circle cx="19" cy="19" r="17.5" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${(C*prog/st.days).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 19 19)"/></svg>`})():'';
  let chk;
  const cs=`style="--c:${c};--k:${ink(c)}"`;
  if(h.mastered||off)chk=`<span class="chk"></span>`;
  else if(ST)chk=`<button class="chk ${doneToday?'on':''}" ${cs} data-steps="${h.id}" aria-label="${esc(h.name)}: adımlar ${sdn}/${stt}">${doneToday?'':ring}<span>${IC.ck}</span></button>`;
  else if(doneToday){
    const can=h.group?canGUndo(h.id):h.undo;
    chk=`<button class="chk on" ${cs} ${can?`${h.group?'data-gundo':'data-undo'}="${h.id}" aria-label="${esc(h.name)}: tamamlandı, geri al"`:`disabled aria-label="${esc(h.name)}: bugün tamamlandı"`}><span>${IC.ck}</span></button>`;
  }else chk=`<button class="chk" ${cs} ${h.group?'data-gcheck':'data-check'}="${h.id}" aria-label="${esc(h.name)}: bugünü tamamla">${ring}<span>${IC.ck}</span></button>`;
  return `<div class="row ${seen.has(h.id)?'':'rowin'}"><button class="rmain" ${h.group?'data-gdetail':'data-detail'}="${h.id}" aria-label="${esc(h.name)} ayrıntıları"><span class="ico" style="background:${c}33">${emoHTML(h.emoji)}${h.group?`<span class="badge">${IC.people(c)}</span>`:''}</span><span class="mid"><span class="ttl">${esc(h.name)}</span></span>${stk}</button>${chk}</div>`;
}

/* ---------- adımlar ---------- */
const steps=h=>!h.group&&h.steps&&h.steps.length?h.steps:null;
const stK=x=>Math.min(6,Math.max(1,x.k||1));
/* doz saatleri sıralı (saatsizler sonda); sıradaki doz, saatinden en çok STEP_EARLY dk önce işaretlenebilir (fazladan basmayı önler) */
const STEP_EARLY=30;
const stTimes=x=>[...(x.t||[])].sort((a,b)=>!a?1:!b?-1:a<b?-1:a>b?1:0);
const hmMin=s=>{const[a,b]=s.split(':').map(Number);return a*60+b};
function stepWait(x,v){const nt=stTimes(x)[v];if(!nt||v>=stK(x))return '';const d=new Date();return d.getHours()*60+d.getMinutes()<hmMin(nt)-STEP_EARLY?nt:''}
/* bugünkü doz sayıları {adımId: sayı}; eski kayıt (sd.done) her adımı tamam sayar */
function stepCnt(h){
  const t=today(),st=steps(h)||[],o={};
  if(!h.sd||h.sd.date!==t)return o;
  for(const x of st){const v=h.sd.c?h.sd.c[x.id]:(h.sd.done||[]).includes(x.id)?stK(x):0;if(v)o[x.id]=Math.min(v,stK(x))}
  return o;
}
const stepTot=h=>(steps(h)||[]).reduce((a,x)=>a+stK(x),0);
const stepDoneN=h=>Object.values(stepCnt(h)).reduce((a,v)=>a+v,0);
function stepRing(n,k,c){
  const C=2*Math.PI*17.5,g=n>8?2.5:n>1?4:0,seg=C/n-g;
  return `<svg class="pr" viewBox="0 0 38 38" aria-hidden="true">${[...Array(n)].map((_,i)=>`<circle cx="19" cy="19" r="17.5" fill="none" stroke="${c}" ${i<k?'':'stroke-opacity=".22"'} stroke-width="2.5" ${g?'stroke-linecap="round"':''} stroke-dasharray="${seg.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-(i*C/n)-g/2).toFixed(2)}" transform="rotate(-90 19 19)"/>`).join('')}</svg>`;
}
function stepCan(h){const t=today();return !!steps(h)&&!h.mastered&&!(sch(h)&&!isSch(h,t))}
function stepRows(h){
  const c=col(h.color),cn=stepCnt(h),can=stepCan(h),w=h.steps.some(x=>stK(x)>1)?' w':'';
  return h.steps.map(x=>{const k=stK(x),v=cn[x.id]||0,on=v>=k,nt=stTimes(x)[v],lk=can&&!on&&stepWait(x,v);
    const mark=on||k===1?`<span class="ck ${on?'on':''}"></span>`:`<span class="cnt">${v}/${k}</span>`;
    const sub=!on&&nt?`<small>${k>1?'Sonraki ':''}${nt}</small>`:'';
    return `<div class="stp${w} ${on?'done':''} ${can?'':'off'}${lk?' lk':''}" style="--c:${c};--k:${ink(c)}" data-step="${h.id}|${x.id}"><button type="button" class="mk" ${can?'':'disabled'} aria-label="${esc(x.n)}: ${v}/${k}">${mark}</button><span class="sn2"><span class="sn">${esc(x.n)}${x.no?`<span class="inf ${noteOpen===x.id?'on':''}" role="button" tabindex="0" data-stinfo="${x.id}" aria-label="${esc(x.n)}: not" aria-expanded="${noteOpen===x.id}">i</span>`:''}</span>${sub}${x.no&&noteOpen===x.id?`<span class="note">${esc(x.no)}</span>`:''}</span></div>`}).join('');
}
function toggleStep(id,sid,down){
  let h=find(id);const t=today();
  if(!h||!stepCan(h))return;
  const x=h.steps.find(z=>z.id===sid);if(!x)return;
  const c={...stepCnt(h)},k=stK(x),v=c[sid]||0;
  if(down&&!v)return;
  if(v>=k||down){
    c[sid]=Math.min(v,k)-1;
    if(h.lastDate===t){
      if(!h.undo||h.undo.date!==t){toast('Bugün artık geri alınamıyor');return}
      const prev=JSON.parse(h.undo.snap);S.xp=h.undo.xp;S.level=h.undo.level;
      S.habits[S.habits.indexOf(h)]=prev;h=prev;
    }
    h.sd={date:t,c};save();render();
  }else{
    const w=stepWait(x,v);
    if(w)return w;
    c[sid]=v+1;h.sd={date:t,c};
    if(stepDoneN(h)>=stepTot(h)&&h.lastDate!==t)check(id);
    else{save();render()}
  }
}
/* adım ayarı (ekleme/düzenleme ekranından) */
let stEd=null;
function openStep(i){
  const x=i==null?{id:uid(),n:'',k:1,t:[]}:{...addSel.steps[i],t:[...(addSel.steps[i].t||[])]};
  stEd={i,x};drawStep();openModal('stepModal');
  if(i==null)setTimeout(()=>$('#stName').focus(),350);
}
function drawStep(){
  const x=stEd.x,k=stK(x);
  $('#stName').value=x.n;$('#stNote').value=x.no||'';$('#stOut').textContent=k+' kez';
  $('[data-stk="-1"]').disabled=k<=1;$('[data-stk="1"]').disabled=k>=6;
  $('#stTimes').innerHTML=[...Array(k)].map((_,j)=>`<label class="irow"><span>${k>1?`${j+1}. doz`:'Saat'}</span><input type="time" data-stt="${j}" value="${(x.t||[])[j]||''}"></label>`).join('');
  $('#stDel').hidden=stEd.i==null;
}
function syncStep(){stEd.x.n=$('#stName').value;stEd.x.no=$('#stNote').value;stEd.x.t=[...document.querySelectorAll('[data-stt]')].map(e=>e.value||'')}
function saveStep(){
  syncStep();const x=stEd.x;x.n=x.n.trim().slice(0,40);
  if(!x.n){shake('#stName');return}
  const k=stK(x),t=x.t.slice(0,k);
  const y={id:x.id,n:x.n};if(k>1)y.k=k;if(t.some(Boolean))y.t=t;
  const no=(x.no||'').trim().slice(0,200);if(no)y.no=no;
  if(stEd.i==null)addSel.steps.push(y);else addSel.steps[stEd.i]=y;
  closeModal('stepModal');drawSteps();
}
const stSub=x=>{const k=stK(x),t=(x.t||[]).filter(Boolean);return `Günde ${k} · ${t.length?t.join(', '):'saat yok'}`};
let noteOpen=null;
/* ana ekranda adımlar için hızlı liste */
let quickId=null;
addEventListener('scroll',()=>{if(quickId)closeQuick()},{passive:true});
function closeQuick(){quickId=null;noteOpen=null;document.querySelectorAll('.qdim,.qrow,.qpop').forEach(e=>e.remove())}
function openQuick(id){
  const h=find(id),btn=document.querySelector(`[data-steps="${id}"]`);
  document.querySelectorAll('.qdim,.qrow,.qpop').forEach(e=>e.remove());
  if(!h||!btn){quickId=null;return}
  quickId=id;
  const row=btn.closest('.row'),r=row.getBoundingClientRect();
  const cl=row.cloneNode(true);cl.className='row qrow';cl.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  const pop=document.createElement('div');pop.className='qpop';
  pop.innerHTML=`<div class="qhd">Bugün · ${stepDoneN(h)}/${stepTot(h)}</div>${stepRows(h)}`;
  const dim=document.createElement('div');dim.className='qdim';
  document.body.append(dim,cl,pop);
  const ph=pop.offsetHeight,below=r.bottom+8+ph<=innerHeight-12;
  pop.style.top=(below?r.bottom+8:Math.max(12,r.top-8-ph))+'px';
  pop.style.right=Math.max(8,document.documentElement.clientWidth-r.right)+'px';
  if(!below)pop.style.transformOrigin='bottom right';
}

/* ---------- yerel eylemler ---------- */
function check(id,el){
  const h=find(id),t=today();
  if(!h||h.mastered||h.lastDate===t)return;
  const {undo,...snap}=h;
  h.undo={snap:JSON.stringify(snap),xp:S.xp,level:S.level,date:t};
  if(sch(h)&&!isSch(h,t))return;
  if(per(h)){
    const alive=h.streak>0&&ivDue(h)>=t;
    h.streak=alive?h.streak+1:1;h.best=Math.max(h.best||0,h.streak);
    h.total=(h.total||0)+1;h.history.push(t);h.lastDate=t;
    addXP(10);fresh=id;save();render();return;
  }
  h.streak=h.lastDate===addDays(t,-1)?(h.streak||0)+1:1;
  h.best=Math.max(h.best||0,h.streak);
  h.total=(h.total||0)+1;
  h.history.push(t);h.lastDate=t;h.progress++;
  const st=STAGES[h.stageIdx];
  let gain=10+5*h.stageIdx;
  const ups=stageUp(h),stageDone=ups.length>0;
  ups.forEach(i=>gain+=STAGES[i].bonus);
  const up=addXP(gain);
  fresh=id;save();
  render();
  if(stageDone)setTimeout(()=>celebrate(h,st,up),350);
}

function undoCheck(id){
  const h=find(id);
  if(!h||!h.undo||h.undo.date!==today())return;
  const prev=JSON.parse(h.undo.snap);
  S.xp=h.undo.xp;S.level=h.undo.level;
  if(prev.sd)delete prev.sd;
  S.habits[S.habits.indexOf(h)]=prev;
  closeModal('detailModal');save();render();toast('Geri alındı');
}

function addHabit(){
  if(addSel.editId){
    const h=find(addSel.editId),name=$('#hName').value.trim();
    if(!h)return; if(!name){shake('#hName');return}
    if(!addSel.emoji){shake('#emoInp');toast('Bir emoji ekle');return}
    Object.assign(h,{name,emoji:addSel.emoji,color:addSel.color});
    const st=readSteps();if(st.length)h.steps=st;else{delete h.steps;delete h.sd}
    save();closeModal('addModal');render();toast('Kaydedildi');
    if(stepCan(h)&&h.lastDate!==today()&&stepDoneN(h)>=stepTot(h))check(h.id);
    return;
  }
  if(!addSel.emoji){shake('#emoInp');toast('Bir emoji ekle');return}
  if(addSel.kind==='group')return createGroup();
  const name=$('#hName').value.trim();
  if(!name){shake('#hName');return}
  const days=addSel.days.length&&addSel.days.length<7?[...addSel.days].sort():null;
  const every=!days&&addSel.every>1?addSel.every:0;
  const st=readSteps();
  S.habits.push({id:uid(),name,emoji:addSel.emoji,color:addSel.color,created:today(),stageIdx:0,progress:0,streak:0,best:0,total:0,breaks:0,history:[],lastDate:null,mastered:false,rounds:0,...(every?{every}:{}),...(days?{days}:{}),...(st.length?{steps:st}:{})});
  save();closeModal('addModal');render();
  toast(days?`${addSel.emoji} Seri başladı: ${daysTxt(days)}`:every?`${addSel.emoji} Seri başladı: ${everyTxt(every)}`:`${addSel.emoji} Macera başladı! İlk hedef: 7 gün`);
}
function shake(sel){const e=$(sel);e.focus();(e.closest('.emw')||e).animate([{transform:'translateX(-6px)'},{transform:'translateX(6px)'},{transform:'translateX(0)'}],{duration:250})}

/* ---------- pencereler ---------- */
const addSel={emoji:EMOJIS[0],color:COLORS[0],kind:'solo',mode:'solo',every:1,days:[],steps:[]};
function readSteps(){return addSel.steps.filter(x=>x.n)}
function drawSteps(){
  $('#stepList').innerHTML=addSel.steps.map((x,i)=>`<div class="stp"><button type="button" class="rm" data-strm="${i}" aria-label="${esc(x.n)} adımını sil"></button><button type="button" class="t2" data-sted="${i}"><span class="sn">${esc(x.n)}</span><small>${stSub(x)}</small><span class="chev" aria-hidden="true">›</span></button></div>`).join('')
    +`<button type="button" class="stp add" data-stadd><span class="rm"></span>Adım ekle</button>`;
}

function openAdd(){
  addSel.editId=null;
  addSel.emoji='🌱';addSel.color=COLORS[Math.floor(Math.random()*COLORS.length)];
  addSel.kind='solo';addSel.mode='solo';addSel.every=1;addSel.days=[];addSel.steps=[];addSel.inv=[];
  $('#hName').value='';$('#gNick').value=S.nick||S.username||'';
  $('#addTitle').textContent='Yeni Alışkanlık';$('#kindSeg').hidden=false;$('#stagesInfo').hidden=false;$('#delBox').hidden=true;
  addSel.preset=null;addSel.emoSet=false;sgIdx=0;sgUser=false;
  drawPickers();drawKind();cPop(false);
  openModal('addModal');sgList=SUGS;sgApply(SG0);addSel.auto=true;drawSg();sgHint();
}
/* ---------- hazır alışkanlıklar: yeni eklemede silindir ----------
   Ortada duran öneri (kullanıcı kaydırdıysa ya da dokunduysa) ad, simge, renk, sıklık ve adımları doldurur.
   İlk satır "Kendim yazacağım": seçilince önerinin doldurduğu değerler geri alınır. Ada yazınca liste süzülür. */
const [C_OR,C_SA,C_YE,C_MA,C_MO,C_PE]=COLORS;
const SUGS=[
  {e:'📚',n:'Kitap oku',c:C_OR},{e:'🏃',n:'Koşu',c:C_YE,days:[1,3,5]},{e:'💧',n:'Su iç',c:C_MA,k:6,sn:'Bir bardak su'},
  {e:'💪',n:'Spor',c:C_PE,days:[2,4,6]},{e:'🦷',n:'Diş ipi',c:C_MA},
  {e:'😴',n:'Erken uyu',c:C_MO},{e:'🚶',n:'Yürüyüş',c:C_YE},{e:'🥗',n:'Sağlıklı beslen',c:C_YE},
  {e:'📵',n:'Ekransız bir saat',c:C_PE},{e:'✍️',n:'Günlük yaz',c:C_SA},{e:'🗣️',n:'Yabancı dil',c:C_MA},
  {e:'🙏',n:'Şükret',c:C_SA},{e:'🧹',n:'10 dakika toparla',c:C_OR},{e:'💊',n:'Takviye al',c:C_OR,st:['Magnezyum','Çinko','B12']},
  {e:'🚭',n:'Sigarasız gün',c:C_PE},{e:'💰',n:'Harcamaları yaz',c:C_SA},{e:'🎸',n:'Enstrüman çal',c:C_MO},
];
const sgFreq=s=>s.days?daysTxt(s.days):s.k?`Günde ${s.k} kez`:s.st?`${s.st.length} adım`:'Her gün';
const trl=s=>s.toLocaleLowerCase('tr');
const SGH=42,SG0=1; // açılışta ortada duran öneri (Kitap oku): üstü boş görünmesin
let sgList=[],sgIdx=0,sgUser=false,sgT=0,sgGo=-1; // sgGo: dokunulan satıra kaydırılıyor
function drawSg(){
  const box=$('#sgBox'),w=$('#sgWheel'),v=$('#hName').value.trim(),q=trl(v);
  if(addSel.editId){box.hidden=true;return}
  sgList=q&&v!==addSel.preset?SUGS.filter(s=>trl(s.n).includes(q)):SUGS;
  box.hidden=!sgList.length;
  if(!addSel.preset)sgIdx=0;
  w.innerHTML=[null,...sgList].map((s,i)=>`<button type="button" class="it" data-sg="${i}" role="option">${s?`<i>${emoHTML(s.e)}</i>${esc(s.n)}<small>${sgFreq(s)}</small>`:'<i>✏️</i>Kendim yazacağım'}</button>`).join('');
  sgGo=-1;w.scrollTop=sgIdx*SGH;sgPaint();
}
function sgPaint(){
  const w=$('#sgWheel'),st=w.scrollTop;
  w.querySelectorAll('.it').forEach((el,i)=>{
    const d=(i*SGH-st)/SGH,a=Math.min(Math.abs(d),3.2);
    el.style.transform=`rotateX(${(-d*18).toFixed(1)}deg) scale(${(1-a*.06).toFixed(3)})`;el.style.opacity=(1-a*.24).toFixed(2);
    el.classList.toggle('on',Math.abs(d)<.5);el.setAttribute('aria-selected',Math.abs(d)<.5);
  });
}
function sgApply(i){
  sgUser=false;addSel.auto=false;if(i===sgIdx)return;sgIdx=i;
  const s=i?sgList[i-1]:null;
  if(s){
    $('#hName').value=s.n;addSel.preset=s.n;addSel.emoji=s.e;addSel.color=s.c;addSel.every=1;
    addSel.days=s.days?[...s.days]:[];addSel.steps=s.k?[{id:uid(),n:s.sn||s.n,k:s.k,t:Array(s.k).fill('')}]:s.st?s.st.map(n=>({id:uid(),n,k:1,t:['']})):[];
  }else{
    if(addSel.preset&&$('#hName').value===addSel.preset)$('#hName').value='';
    addSel.preset=null;addSel.emoji='🌱';addSel.every=1;addSel.days=[];addSel.steps=[];
  }
  drawPickers();drawKind();
}
function sgSettle(){ // yalnızca bir satıra oturunca uygula (yumuşak kaydırma sürerken değil)
  const st=$('#sgWheel').scrollTop,i=Math.max(0,Math.min(sgList.length,Math.round(st/SGH)));
  if(Math.abs(st-i*SGH)>2||(sgGo>=0&&i!==sgGo)){clearTimeout(sgT);sgT=setTimeout(sgSettle,140);return}
  sgGo=-1;
  if(sgUser)sgApply(i);
}
function sgHint(){ // ilk birkaç açılışta silindir hafifçe dönüp geri gelir: kaydırılabildiği anlaşılsın
  const n=+(localStorage.getItem('seri-sghint')||0);if(n>=3||addSel.editId)return;
  localStorage.setItem('seri-sghint',n+1);
  const w=$('#sgWheel');
  const ok=()=>!sgUser&&sgIdx===SG0;
  setTimeout(()=>{if(!ok())return;w.scrollTo({top:SGH*(SG0+1.4),behavior:'smooth'});setTimeout(()=>{if(ok())w.scrollTo({top:SG0*SGH,behavior:'smooth'})},520)},650);
}
function cPop(o){$('#cPop').hidden=!o;$('#cBtn').setAttribute('aria-expanded',o)}
function openEdit(id){
  const h=find(id);if(!h)return;
  closeModal('detailModal');
  Object.assign(addSel,{editId:id,emoji:h.emoji,color:col(h.color),kind:'solo',mode:'solo',steps:(h.steps||[]).map(x=>({...x}))});
  $('#hName').value=h.name;
  $('#addTitle').textContent='Düzenle';$('#kindSeg').hidden=true;$('#stagesInfo').hidden=true;
  $('#delBox').hidden=false;$('#delBtn').dataset.del=id;
  drawPickers();drawKind();cPop(false);drawSg();
  openModal('addModal');
}
function drawPickers(){
  const c=addSel.color;
  $('#cGrid').innerHTML=COLORS.map((x,i)=>`<button type="button" data-c="${x}" class="${x===c?'sel':''}" style="--c:${x};--k:${ink(x)}" aria-label="${CNAMES[i]}" aria-pressed="${x===c}">${x===c?IC.ck:''}</button>`).join('');
  const cb=$('#cBtn');cb.style.cssText=`--c:${c};--k:${ink(c)}`;$('#cBtnIn').innerHTML=IC.ck;
  cb.setAttribute('aria-label','İşaret rengi: '+CNAMES[COLORS.indexOf(c)]);
  if($('#emoInp').value!==addSel.emoji)$('#emoInp').value=addSel.emoji;
  drawPreview();
}
function drawPreview(){
  const p=$('#pvIco');p.innerHTML=emoHTML(addSel.emoji||'🙂');p.classList.toggle('ph',!addSel.emoji);p.style.background=addSel.color+'33';
}
function drawKind(){
  document.querySelectorAll('#kindSeg button').forEach(b=>b.classList.toggle('sel',b.dataset.kind===addSel.kind));
  document.querySelectorAll('#modeSel button').forEach(b=>b.classList.toggle('sel',b.dataset.mode===addSel.mode));
  $('#groupOpts').hidden=addSel.kind!=='group';
  if(addSel.kind==='group')drawInv();
  $('#stepsBox').hidden=addSel.kind==='group';drawSteps();
  /* sıklık yalnızca yeni kişisel alışkanlıkta seçilir; sonradan değişmez */
  const n=addSel.every||1;
  $('#everyBox').hidden=addSel.kind==='group'||!!addSel.editId;
  const ds=addSel.days.length<7?addSel.days:[];
  $('#everyOut').textContent=ds.length?'Belirli günler':everyTxt(n);
  $('[data-every="-1"]').disabled=!ds.length&&n<=1;$('[data-every="1"]').disabled=!ds.length&&n>=7;
  document.querySelectorAll('[data-every]').forEach(b=>b.classList.toggle('dim',!!ds.length));
  const c=addSel.color;
  $('#wDays').innerHTML=DORD.map(d=>{const on=addSel.days.includes(d);return `<button type="button" data-wd="${d}" class="${on?'sel':''}" style="--c:${c};--k:${ink(c)}" aria-label="${TR_GUN[d]}" aria-pressed="${on}">${GHARF[d]}</button>`}).join('');
  $('#stagesInfo').textContent=addSel.kind!=='group'&&ds.length
    ?`${daysLong(ds)} yap. Seçili bir günü kaçırırsan seri sıfırlanır; diğer günler seriyi etkilemez. Bölümler yok, seanslar sayılır.`
    :addSel.kind!=='group'&&n>1
    ?`En geç ${n} günde bir yap; erken yapmak da sayılır. Süre dolarsa seri sıfırlanır. Bu seride bölümler yok, seanslar sayılır.`
    :'Her hedefi bitirince sıradaki açılır: 7 → 14 → 21 → 40 günlük seri. Bir gün atlarsan bulunduğun hedef baştan başlar.';
  setAddBtn();
}
function setAddBtn(){$('#addBtn').textContent=addSel.editId?'Kaydet':addSel.kind==='group'?'Oluştur':'Ekle'}
function openModal(id){const m=$('#'+id);m.classList.add('open');m.querySelector('.sheet').scrollTop=0}
function closeModal(id){$('#'+id).classList.remove('open')}
const shead=(title,right)=>`<div class="grab"></div><div class="shead"><button class="gbtn" data-close aria-label="Kapat">${IC.x}</button>${title?`<h3>${title}</h3>`:''}${right||'<span style="width:44px"></span>'}</div>`;

/* bölümler: 7 – 14 – 21 – 40 ilerleme yolu; geçilenler dolu, bulunulan halka, açılmayanlar kilitli */
function stageRows(h,c){
  const i0=h.mastered?4:Math.min(h.stageIdx||0,3),lk=IC.lock.replace('width="16" height="16"','width="14" height="14"');
  const bar=STAGES.map((s,i)=>{
    const f=i<i0?100:i===i0?Math.min(100,Math.round((h.progress||0)/sLen(i)*100)):0,cls=i<i0?'on':i===i0?'cur':'';
    return `<span class="tsg"><i style="width:${f}%"></i></span><span class="tnd ${cls}">${i<i0?sym(i,ink(c),15):i===i0?sym(i,c,15):lk}<em>${s.days}</em></span>`;
  }).join('');
  const s=STAGES[Math.min(i0,3)];
  const top=h.mastered?`${sym(3,'#FFD60A',15)}40 günlük seri tamam<b>${STAGES[3].days}/${STAGES[3].days}</b>`
    :`${sym(i0,c,15)}${s.days} günlük seri <small>· hedefe ${s.days-cum(h)} gün</small><b>${cum(h)}/${s.days}</b>`;
  return `<div class="trk" style="--c:${c}"><div class="tp">${top}</div><div class="tbar">${bar}</div></div>`;
}
/* serinin başlangıcından bu yana geçen gün (haritanın başlığı ve konumu için) */
/* detay başlığının altı: seri ve varsa hatırlatma saati */
function dhSub(h){
  const v=nfSupported()&&nfStandalone()&&!h.mastered&&nf().on&&h.rt;
  return (h.mastered?'40 günlük seri tamam':per(h)?`${h.streak||0} seans seri`:`${h.streak||0} gün seri`)+(v?` · hatırlatma ${v}`:'');
}
function heatAge(h){const t=today(),first=[h.created,...(h.history||[])].filter(Boolean).sort()[0]||t;
  const dn=k=>{const[y,m,d]=k.split('-').map(Number);return Date.UTC(y,m-1,d)/864e5};return Math.max(0,dn(t)-dn(first))}
function heat(h,c){
  const set=new Set(h.history),t=today();
  /* serinin ilk günü sol üstte, satır başına 14 gün; 2 satırla başlar, 12 haftada 6 satıra büyür, sonra iki haftada bir kayar */
  const first=[h.created,...(h.history||[])].filter(Boolean).sort()[0]||t;
  const dn=k=>{const[y,m,d]=k.split('-').map(Number);return Date.UTC(y,m-1,d)/864e5};
  const el=heatAge(h),rows=Math.min(6,Math.max(2,Math.ceil((el+1)/14)));
  const start=el<84?first:addDays(first,14*(Math.floor(el/14)-5));
  let s='';
  for(let i=0;i<rows*14;i++){const k=addDays(start,i),ed=retroOk(h,k);s+=`<i class="${set.has(k)?'on':''} ${k>t?'fut':''} ${k===t?'now':''}${ed&&k===hpDay?' sel':''}" title="${fmtDate(k)}"${ed?` data-hd="${k}" role="button" aria-label="${fmtDate(k)} düzenle"`:''}></i>`}
  return `<div class="heat" style="--c:${c}" data-hid="${esc(h.id)}">${s}</div>`;
}
/* haritada geçmiş güne dokununca: tarih + işaret düğmesi balonu (son RETRO_DAYS gün) */
let hpDay=null;
function hpClose(){hpDay=null;document.querySelectorAll('.hpop').forEach(e=>e.remove());document.querySelectorAll('.heat i.sel').forEach(e=>e.classList.remove('sel'))}
function hpShow(){
  document.querySelectorAll('.hpop').forEach(e=>e.remove());
  const cell=hpDay&&document.querySelector(`#detailSheet [data-hd="${hpDay}"]`);if(!cell){hpDay=null;return}
  const hm=cell.closest('.heat'),h=find(hm.dataset.hid);if(!h)return;
  document.querySelectorAll('.heat i.sel').forEach(e=>e.classList.remove('sel'));cell.classList.add('sel');
  const c=col(h.color),on=h.history.includes(hpDay),card=hm.closest('.card'),[,m,d]=hpDay.split('-').map(Number);
  const lbl=(hpDay===addDays(today(),-1)?'Dün':TR_GUN[wday(hpDay)])+` · ${d} ${TR_AY[m-1]}`;
  const p=document.createElement('div');p.className='hpop';p.style.cssText=`--c:${c};--k:${ink(c)}`;
  p.innerHTML=`<span>${lbl}</span><button type="button" class="hck${on?' on':''}" data-hdck="${esc(h.id)}" aria-label="${lbl}: ${on?'işareti kaldır':'yaptım'}" aria-pressed="${on}">${on?IC.ck:''}</button>`;
  card.style.position='relative';card.appendChild(p);
  const r=cell.getBoundingClientRect(),cr=card.getBoundingClientRect(),w=p.offsetWidth;
  const L=Math.max(10,Math.min(cr.width-w-10,r.left-cr.left+r.width/2-w/2));
  p.style.left=L+'px';p.style.top=(r.bottom-cr.top+12)+'px';p.style.setProperty('--ax',(r.left-cr.left+r.width/2-L-6)+'px');
}

function openDetail(id){
  const h=find(id);if(!h)return;
  if(!$('#detailModal').classList.contains('open')){noteOpen=null;rtOpen=false;hpDay=null}
  const c=col(h.color),t=today();
  const acts=(h.undo&&h.lastDate===t?`<button class="act" data-undo="${h.id}">Bugünü geri al</button>`:'')+(h.mastered?`<button class="act" data-again="${h.id}">Yeni tura başla</button>`:'');
  $('#detailSheet').innerHTML=shead('',`<span class="hbtns">${rtBell(h.id,false)}<button class="cap" data-edit="${h.id}">Düzenle</button></span>`)+`
    <div class="dh"><span class="ico" style="background:${c}33">${emoHTML(h.emoji)}</span><div><h2>${esc(h.name)}</h2><p id="dhSub">${dhSub(h)}</p></div></div>
    ${steps(h)&&!h.mastered?`<span class="lbl">Adımlar · ${stepDoneN(h)}/${stepTot(h)}</span><div class="card">${stepRows(h)}</div><p class="foot">${stepCan(h)?'Gün, bütün adımlar tamamlanınca sayılır. Bir dozu geri almak için işarete basılı tut.':'Bugün seçili günlerden biri değil.'}</p>`:''}
    <div class="card">${heat(h,c)}<div class="hsep"></div>${per(h)?`<div class="irow"><span>Ne sıklıkla?</span><span style="margin-left:auto;color:var(--sec)">${freqTxt(h)}</span></div><div class="irow"><span>Sonraki seans</span><span style="margin-left:auto;color:${(sch(h)?isSch(h,t):ivLeft(h,t)===0)&&h.lastDate!==t?'#FF9F0A':'var(--sec)'}">${sch(h)?capTR(nextTxt(h,t)):ivLeft(h,t)<0?'İstediğin gün başla':h.lastDate===t?capTR(nextTxt(h,t)):ivLeft(h,t)===0?'Bugün son gün':capTR(nextTxt(h,t))}</span></div>`:stageRows(h,c)}</div>
    ${acts?`<div class="card" style="margin-top:24px">${acts}</div>`:''}`;
  openModal('detailModal');hpShow();
}

function openGroupDetail(gid){
  const h=groupView(gid);if(!h)return;
  if(!$('#detailModal').classList.contains('open'))rtOpen=false;
  const t=today(),c=col(h.color),idx=Math.min(h.stageIdx,3),st=STAGES[idx];
  const prog=cum(h),ents=Object.entries(h.members);
  const doneN=ents.filter(([,m])=>m.lastDate===t).length,waitN=ents.length-doneN;
  const C=2*Math.PI*30;
  const ps=h.shared?(h.mastered?'Tüm bölümleri birlikte bitirdiniz.':waitN?`Gün, herkes tamamlayınca sayılır. ${waitN} kişi kaldı.`:'Bugün herkes tamamladı, gün sayıldı.')
    :`Senin ilerlemen. Bugün ${doneN}/${ents.length} kişi yaptı.`;
  const right=(u,m)=>{
    if(m.lastDate===t)return IC.okc;
    if(u===me&&!(!h.shared&&m.mastered))return `<button class="pill" style="--c:${c};--k:${ink(c)}" data-gcheck="${gid}">Tamamla</button>`;
    if(fb&&u!==me&&!h.mastered&&!(!h.shared&&m.mastered)&&h.members[me]){const on=nudged(gid,u);
      return `<button class="ib${on?' on':''}" data-nudge="${gid}" data-to="${esc(u)}" aria-label="${on?'Hatırlatıldı':'Hatırlat'}">${IC.bell}</button>`}
    return '<span class="wait">Bekleniyor</span>';
  };
  let rows;
  if(h.shared){
    rows=ents.sort((a,b)=>(a[0]===me?-1:b[0]===me?1:(b[1].lastDate===t)-(a[1].lastDate===t))).map(([u,m])=>
      `<div class="mrow"><span class="av2" style="background:${nickColor(m.nick)}">${esc(initial(m.nick))}</span><span class="t">${esc(m.nick)}${u===me?' <span style="color:var(--sec)">(sen)</span>':''}<small>${m.total||0} gün yaptı</small></span>${right(u,m)}</div>`).join('');
  }else{
    const score=m=>(m.mastered?4:(m.stageIdx||0))*100+(m.progress||0);
    rows=ents.sort((a,b)=>score(b[1])-score(a[1])||((b[1].streak||0)-(a[1].streak||0))).map(([u,m],i)=>{
      const s=STAGES[Math.min(m.stageIdx||0,3)];
      const where=m.mastered?'40 günlük seri tamam':`${cum(m)}/${s.days} gün · ${m.streak||0} gün seri`;
      return `<div class="mrow"><span class="rk">${i+1}</span><span class="av2" style="background:${nickColor(m.nick)}">${esc(initial(m.nick))}</span><span class="t">${esc(m.nick)}${u===me?' <span style="color:var(--sec)">(sen)</span>':''}<small>${where}</small></span>${right(u,m)}</div>`;
    }).join('');
  }
  $('#detailSheet').innerHTML=shead('',`<span class="hbtns">${rtBell(gid,true)}<button class="gbtn" data-share="${gid}" aria-label="Davet et">${IC.share}</button></span>`)+`
    <div class="dh c"><span class="ico" style="background:${c}33">${emoHTML(h.emoji)}</span><div><h2>${esc(h.name)}</h2><p>${h.shared?'Ortak seri':'Herkes kendi serisi'} · ${ents.length} kişi</p></div></div>
    <div class="card pcard"><span class="ring"><svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30" fill="none" stroke="${c}" stroke-opacity=".22" stroke-width="9"/>${prog?`<circle cx="36" cy="36" r="30" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(C*prog/st.days).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 36 36)"/>`:''}</svg><b>${prog}/${st.days}</b></span>
      <span><span class="pt">${sym(h.mastered?3:idx,h.mastered?'#FFD60A':c,15)}${h.mastered?'40 günlük seri tamam':st.days+' günlük seri'}</span><span class="ps">${ps}</span></span></div>
    <div class="card">${heat(h,c)}<div class="hsep"></div>${stageRows(h,c)}</div>
    <span class="lbl">${h.shared?'Bugün':'Sıralama'}</span><div class="card">${rows}</div>
    ${inviteHTML(gid,h)}
    <div class="card" style="margin-top:24px">
      ${canGUndo(gid)?`<button class="act" data-gundo="${gid}">Bugünü geri al</button>`:''}
      <button class="act" data-share="${gid}">Davet linki paylaş</button>
      <button class="act red" data-leave="${gid}">Gruptan ayrıl</button>
    </div>
    <p class="foot">Davet linkini alan herkes, üye olmadan takma adıyla katılabilir.</p>`;
  openModal('detailModal');
}

const pathHTML=(h,c)=>`<div class="path">${STAGES.map((s,i)=>{
  const on=h.mastered||i<=h.stageIdx,cur=!h.mastered&&i===h.stageIdx;
  return (i?`<i class="ln" style="${on?`background:${c}`:''}"></i>`:'')+`<span class="nd" style="${on?`background:${c};`:''}${cur?`box-shadow:0 0 0 3px var(--sheet),0 0 0 5px ${c}`:''}">${sym(i,on?ink(c):'var(--sec)',18)}</span>`;
}).join('')}</div><div class="plab">${STAGES.map((s,i)=>`<span${!h.mastered&&i===h.stageIdx?' style="color:var(--label);font-weight:600"':''}>${s.days}</span>`).join('')}</div>`;

function celebrate(h,st){
  const c=col(h.color);
  let body;
  if(h.mastered){
    body=`<div class="big" style="background:#FFD60A">${sym(3,'#000',60)}</div><div class="eye" style="color:#C9A400">Bütün hedefler tamam</div><h2>40 günlük seri</h2>
      <p>${esc(h.emoji)} ${esc(h.name)}: 40 gün üst üste ${h.shared?'birlikte yaptınız':'yaptın'}, bütün hedefler tamam.</p>`;
  }else{
    const nx=STAGES[h.stageIdx];
    body=`<div class="big" style="background:${c}">${sym(h.stageIdx,ink(c),60)}</div><div class="eye" style="color:${c}">Hedef tamam</div><h2>${st.days} günlük seri</h2>
      <p>${esc(h.emoji)} ${esc(h.name)}: ${st.days} gün üst üste ${h.shared?'birlikte yaptınız':'yaptın'}. Sıradaki hedef ${nx.days} gün.</p>`;
  }
  $('#celebSheet').innerHTML=`<div class="cel">${body}${pathHTML(h,c)}<button class="pbtn full" data-close style="background:${h.mastered?'#FFD60A':c};color:${h.mastered?'#000':ink(c)}">Devam</button></div>`;
  openModal('celebModal');
}
function levelUp(){}

/* ---------- efektler ---------- */
let tt;
function toast(m){const e=$('#toast');e.textContent=m;e.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('show'),3400)}


function stepTap(b,dn){
    const [id,sid]=b.dataset.step.split('|');
    const w=toggleStep(id,sid,dn);if(w)return stepWarn(b,w);stepRedraw(b,id);
}
/* saati gelmemiş doza dokununca satırda kısa uyarı (bulanık arka plandaki bildirim yerine) */
function stepWarn(row,w){
  const s=row.querySelector('.sn2 small');if(!s)return;
  clearTimeout(row._wt);if(!row._wo)row._wo=s.textContent;
  s.textContent=`${w} olmadan işaretlenemez`;row.classList.remove('wn');void row.offsetWidth;row.classList.add('wn');
  row._wt=setTimeout(()=>{s.textContent=row._wo;row._wo=null;row.classList.remove('wn')},2200);
}
function stepRedraw(b,id){
    const inQ=!!b.closest('.qpop'),dm=$('#detailModal'),sh=$('#detailSheet');
    if(inQ){const h=find(id);if(h&&h.lastDate===today()){openQuick(id);setTimeout(closeQuick,450)}else openQuick(id)}
    else if(dm.classList.contains('open')){const y=sh.scrollTop;openDetail(id);sh.scrollTop=y}
}
/* adımın işaretine uzun basınca bir doz geri alınır */
let lpT=null,lpDone=false,lpX=0,lpY=0;
document.addEventListener('pointerdown',e=>{
  const m=e.target.closest('[data-step] .mk');if(!m||m.disabled)return;
  const b=m.closest('[data-step]');
  clearTimeout(lpT);lpDone=false;lpX=e.clientX;lpY=e.clientY;
  lpT=setTimeout(()=>{lpT=null;lpDone=true;try{navigator.vibrate&&navigator.vibrate(15)}catch(_){}stepTap(b,true)},500);
});
document.addEventListener('pointermove',e=>{if(lpT&&Math.hypot(e.clientX-lpX,e.clientY-lpY)>10){clearTimeout(lpT);lpT=null}},true);
['pointerup','pointercancel'].forEach(ev=>document.addEventListener(ev,()=>{clearTimeout(lpT);lpT=null},true));
document.addEventListener('scroll',()=>{clearTimeout(lpT);lpT=null},true);
document.addEventListener('contextmenu',e=>{if(e.target.closest('[data-step] .mk'))e.preventDefault()});

