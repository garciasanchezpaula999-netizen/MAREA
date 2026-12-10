// Echo · app de inglés de Paula. Todo gratis: voz del navegador + Gemini (plan gratuito) + Supabase.
{
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>ymd(new Date());
const addDays=(s,n)=>{const[y,m,d]=s.split('-').map(Number);const x=new Date(y,m-1,d+n);return ymd(x)};
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const LV=['A1','A2','B1','B2','C1','C2'];
const lvIdx=l=>Math.max(0,LV.indexOf(l));
function toast(t,ms=2200){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('on'),ms)}

// ---------- contenido ----------
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const BASE=[];
for(const[l,txt]of Object.entries(window.ECHO_VOCAB)){let topic='';for(const ln of txt.split('\n')){const s=ln.trim();if(!s)continue;if(s[0]==='#'){topic=s.slice(1).trim();continue}const[en,es,ex]=s.split('|');BASE.push({id:'v:'+l+':'+slug(en),en,es,ex,lvl:l,topic})}}
const SENT=[];
for(const[l,txt]of Object.entries(window.ECHO_SENT))for(const ln of txt.split('\n')){const[en,es]=ln.split('|');if(en&&es)SENT.push({en:en.trim(),es:es.trim(),lvl:l})}
const GRAM=window.ECHO_GRAMMAR.map(u=>({...u,items:u.it.map(s=>{const[q,a,w]=s.split('|');return{q,a,w:w.split(',')}})}));
const PAIRS=window.ECHO_PAIRS;

// ---------- estado (se sincroniza) ----------
const LS='echo.state.v1',LSC='echo.cfg.v1',LSCHAT='echo.chat.v1';
const lsGet=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const blank=()=>({v:1,days:{},srs:{},custom:{},gram:{},lis:{lvl:1,h:[],t:0},spk:{lvl:1,h:[],t:0},set:{level:'A2',goal:30,voice:'',rate:1,key:'',model:'',t:0}});
let st=Object.assign(blank(),lsGet(LS,{}));
st.set=Object.assign(blank().set,st.set);
const allCards=()=>BASE.concat(Object.values(st.custom).filter(c=>!c.del));
const cardById=id=>BASE.find(c=>c.id===id)||st.custom[id];
let saveT=null;
function save(push=true){lsSet(LS,st);if(push){clearTimeout(saveT);saveT=setTimeout(sync,4000)}}

const canon=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((a,x)=>(a[x]=v[x],a),{}):v);
function merge(a,b){ // combina dos estados sin perder progreso
  const o=blank();
  const days=new Set([...Object.keys(a.days||{}),...Object.keys(b.days||{})]);
  for(const d of days)o.days[d]=Math.max(a.days?.[d]||0,b.days?.[d]||0);
  for(const k of ['srs','custom','gram']){const A=a[k]||{},B=b[k]||{};for(const id of new Set([...Object.keys(A),...Object.keys(B)])){const x=A[id],y=B[id];o[k][id]=!x?y:!y?x:((y.t||0)>(x.t||0)?y:x)}}
  for(const k of ['lis','spk','set']){const x=a[k]||{},y=b[k]||{};o[k]=Object.assign({},blank()[k],(y.t||0)>(x.t||0)?y:x)}
  return o;
}

// ---------- tiempo de práctica ----------
let practicing=false,lastAct=Date.now();
['pointerdown','keydown','touchstart'].forEach(e=>addEventListener(e,()=>lastAct=Date.now(),{passive:true}));
setInterval(()=>{
  if(!practicing||document.hidden||Date.now()-lastAct>120000)return;
  const d=today();st.days[d]=Math.round(((st.days[d]||0)+5/60)*100)/100;save();
  const m=$('#exMin');if(m)m.textContent=Math.floor(st.days[d])+' min';
},5000);
function streak(){let n=0,d=today();if((st.days[d]||0)<5)d=addDays(d,-1);while((st.days[d]||0)>=5){n++;d=addDays(d,-1)}return n}

// ---------- voz: escuchar (TTS) ----------
let voices=[];
function loadVoices(){
  const all=speechSynthesis.getVoices();
  voices=all.filter(v=>/^en[-_]US/i.test(v.lang));
  if(!voices.length)voices=all.filter(v=>/^en/i.test(v.lang));
  const s=$('#setVoice');if(!s)return;
  s.innerHTML=voices.map(v=>`<option value="${esc(v.name)}">${esc(v.name)}${v.localService?'':' (online)'}</option>`).join('')||'<option>Voz del sistema</option>';
  s.value=bestVoice()?.name||'';
}
function bestVoice(){
  if(!voices.length)return null;
  const chosen=voices.find(v=>v.name===st.set.voice);if(chosen)return chosen;
  const pref=[/premium/i,/enhanced|mejorad/i,/google us english/i,/samantha/i,/aria|jenny|guy|natural/i,/ava|allison|evan|nathan|zoe/i];
  for(const r of pref){const v=voices.find(v=>r.test(v.name)&&/US/i.test(v.lang));if(v)return v}
  return voices.find(v=>/en[-_]US/i.test(v.lang))||voices[0];
}
if('speechSynthesis'in window){loadVoices();speechSynthesis.onvoiceschanged=loadVoices}
const hush=()=>{try{window.speechSynthesis&&speechSynthesis.cancel()}catch(e){}};
// iOS: desbloquear la voz con el primer toque
addEventListener('pointerdown',function un(){try{const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u)}catch(e){}},{once:true});
function say(text,rate=1){
  return new Promise(res=>{
    if(!('speechSynthesis'in window)){res();return}
    hush();
    const u=new SpeechSynthesisUtterance(text);const v=bestVoice();if(v)u.voice=v;u.lang=v?.lang||'en-US';
    u.rate=Math.max(.5,Math.min(1.6,(st.set.rate||1)*rate));
    u.onend=u.onerror=()=>res();
    speechSynthesis.speak(u);
    setTimeout(res,Math.max(4000,text.length*130/u.rate));
  });
}

// ---------- voz: reconocer lo que dices ----------
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let srBroken=false;
function listen(onInterim){ // devuelve {texts:[...], err}
  return new Promise(res=>{
    if(!SR||srBroken){res({err:'nosr'});return}
    let r;try{r=new SR()}catch(e){srBroken=true;res({err:'nosr'});return}
    r.lang='en-US';r.interimResults=true;r.maxAlternatives=5;r.continuous=false;
    let finals=[],texts=[],done=false;
    const fin=x=>{if(done)return;done=true;try{r.stop()}catch(e){}res(x)};
    r.onresult=e=>{
      let interim='';finals=[];texts=[];
      for(const resu of e.results){if(resu.isFinal){finals.push(resu)}else interim+=resu[0].transcript}
      if(finals.length){const alts=[];const n=Math.max(...finals.map(f=>f.length));for(let i=0;i<n;i++)alts.push(finals.map(f=>(f[i]||f[0]).transcript).join(' ').trim());texts=alts}
      onInterim&&onInterim(texts[0]||interim);
    };
    r.onerror=e=>{if(['not-allowed','service-not-allowed','audio-capture'].includes(e.error)){srBroken=e.error!=='audio-capture'}fin({texts,err:e.error})};
    r.onend=()=>fin({texts});
    listen.stop=()=>{try{r.stop()}catch(e){}};
    try{r.start()}catch(e){srBroken=true;fin({err:'nosr'})}
  });
}

// ---------- comparar frases ----------
const NUM={0:'zero',1:'one',2:'two',3:'three',4:'four',5:'five',6:'six',7:'seven',8:'eight',9:'nine',10:'ten',11:'eleven',12:'twelve',15:'fifteen',20:'twenty',30:'thirty',100:'hundred'};
const CONTR={"i'm":"i am","you're":"you are","we're":"we are","they're":"they are","he's":"he is","she's":"she is","it's":"it is","that's":"that is","what's":"what is","there's":"there is","let's":"let us","don't":"do not","doesn't":"does not","didn't":"did not","can't":"can not","cannot":"can not","won't":"will not","isn't":"is not","aren't":"are not","wasn't":"was not","weren't":"were not","haven't":"have not","hasn't":"has not","hadn't":"had not","couldn't":"could not","shouldn't":"should not","wouldn't":"would not","mustn't":"must not","i'll":"i will","you'll":"you will","we'll":"we will","they'll":"they will","she'll":"she will","he'll":"he will","it'll":"it will","i've":"i have","you've":"you have","we've":"we have","they've":"they have","i'd":"i would","you'd":"you would","we'd":"we would","she'd":"she would","he'd":"he would","they'd":"they would","gonna":"going to","wanna":"want to","ok":"okay"};
function words(s){
  s=String(s).toLowerCase().replace(/[’‘`]/g,"'").replace(/[^a-z0-9' -]/g,' ').replace(/-/g,' ');
  const out=[];
  for(let w of s.split(/\s+/)){if(!w)continue;w=w.replace(/^'+|'+$/g,'');if(!w)continue;if(NUM[w])w=NUM[w];const c=CONTR[w];if(c)out.push(...c.split(' '));else out.push(w.replace(/'s$/,''))}
  return out;
}
function align(target,said){ // LCS: qué palabras del objetivo has dicho
  const T=words(target),S=words(said);const n=T.length,m=S.length;
  const L=Array.from({length:n+1},()=>new Array(m+1).fill(0));
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=T[i]===S[j]||lev(T[i],S[j])<=(T[i].length>6?1:0)?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  const hit=new Array(n).fill(false);let i=0,j=0;
  while(i<n&&j<m){if((T[i]===S[j]||lev(T[i],S[j])<=(T[i].length>6?1:0))&&L[i][j]===L[i+1][j+1]+1){hit[i]=true;i++;j++}else if(L[i+1][j]>=L[i][j+1])i++;else j++}
  const score=n?hit.filter(Boolean).length/n:0;
  return{score,hit,T};
}
function lev(a,b){if(a===b)return 0;if(Math.abs(a.length-b.length)>2)return 9;const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=1;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]}
function bestAlign(target,texts){let best={score:0,hit:[],T:words(target),text:''};for(const t of texts||[]){const a=align(target,t);if(a.score>best.score||!best.text)best={...a,text:t}}return best}
// texto con cada palabra clicable para oírla despacio; marca aciertos y fallos
function wordHTML(target,hit){
  const toks=target.split(/(\s+)/);let k=0;
  return toks.map(t=>{if(/^\s+$/.test(t)||!t)return t;const ws=words(t);let cls='';if(hit){const ok=ws.every((_,x)=>hit[k+x]);cls=ok?'hit':'miss';k+=ws.length}return`<button class="w ${cls}" data-say="${esc(t.replace(/[.,!?;:"]/g,''))}">${esc(t)}</button>`}).join('');
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-say]');if(b){e.preventDefault();say(b.dataset.say,.7)}});

// ---------- repaso espaciado ----------
const INT=[0,1,2,4,7,14,30,60,120];
const learned=()=>Object.entries(st.srs).filter(([id,s])=>s.b>=3&&cardById(id)).length;
const dueCards=()=>Object.entries(st.srs).filter(([id,s])=>s.d<=today()&&!s.k&&cardById(id)).sort((a,b)=>a[1].d.localeCompare(b[1].d)).map(([id])=>cardById(id));
function grade(card,ok){
  const s=st.srs[card.id]||{b:0,d:today()};
  s.b=ok?Math.min(8,s.b+1):Math.max(0,s.b-2);
  s.d=ok?addDays(today(),INT[s.b]):today();s.t=Date.now();delete s.k;
  st.srs[card.id]=s;save();
}
function newCards(n,opts={}){
  const pool=allCards().filter(c=>!st.srs[c.id]&&(!opts.lvl||c.lvl===opts.lvl)&&(!opts.topic||c.topic===opts.topic));
  pool.sort((a,b)=>lvIdx(a.lvl)-lvIdx(b.lvl)||(a.custom?-1:0)-(b.custom?-1:0));
  return pool.slice(0,n);
}
const distract=(card,field,n=3)=>{const out=[];for(const c of shuffle(allCards().filter(c=>c.id!==card.id&&Math.abs(lvIdx(c.lvl)-lvIdx(card.lvl))<=1))){const v=c[field];if(v!==card[field]&&!out.includes(v))out.push(v);if(out.length>=n)break}return out};
function reviewItem(card){
  const s=st.srs[card.id]||{b:0};const b=s.b;
  if(b<=1)return{k:'mc',blk:'Repaso',audio:card.en,prompt:'¿Qué significa lo que oyes?',opts:shuffle([card.es,...distract(card,'es')]),ans:card.es,card,after:card.ex};
  if(b===2)return{k:'mc',blk:'Repaso',show:card.en,audio:card.en,prompt:'Elige la traducción',opts:shuffle([card.es,...distract(card,'es')]),ans:card.es,card,after:card.ex};
  if(b===3)return{k:'mc',blk:'Repaso',show:card.es,prompt:'¿Cómo se dice en inglés?',opts:shuffle([card.en,...distract(card,'en')]),ans:card.en,card,after:card.ex};
  if(b%2===0)return{k:'say',blk:'Repaso',show:card.es,prompt:'Dilo en inglés',target:card.en,card,noModel:true,hideTarget:true,after:card.ex};
  return{k:'type',blk:'Repaso',show:card.es,prompt:'Escríbelo en inglés',ans:card.en,card,after:card.ex};
}

// ---------- escalera de listening y speaking ----------
const sentPool=lvls=>SENT.filter(s=>lvls.includes(s.lvl)).concat(allCards().filter(c=>lvls.includes(c.lvl)&&c.ex&&st.srs[c.id]).map(c=>({en:c.ex,es:'',lvl:c.lvl})));
const LIS_NAMES=['','Palabras sueltas','Frases cortas','Huecos','Dictado corto','Dictado largo','Velocidad real'];
const SPK_NAMES=['','Palabras','Repite frases cortas','Repite frases largas','Lee sin modelo','Traduce en voz alta','Responde preguntas'];
function listenItem(){
  const L=st.lis.lvl;
  if(L===1){const c=pick(allCards().filter(c=>c.lvl==='A1'||(st.srs[c.id]&&lvIdx(c.lvl)<=1)));return{k:'mc',blk:'Escuchar · '+LIS_NAMES[1],audio:c.en,prompt:'¿Qué palabra oyes?',opts:shuffle([c.en,...distract(c,'en')]),ans:c.en,lad:'lis'}}
  if(L===2){const pool=SENT.filter(s=>['A1','A2'].includes(s.lvl));const s=pick(pool);return{k:'mc',blk:'Escuchar · '+LIS_NAMES[2],audio:s.en,prompt:'¿Qué ha dicho?',opts:shuffle([s.es,...shuffle(pool.filter(x=>x!==s)).slice(0,3).map(x=>x.es)]),ans:s.es,lad:'lis',after:s.en}}
  if(L===3){const s=pick(sentPool(['A2','B1']));const ws=s.en.split(' ');const cand=ws.map((w,i)=>[w,i]).filter(([w])=>w.replace(/[^a-zA-Z']/g,'').length>2);const n=Math.min(2,cand.length);const holes=shuffle(cand).slice(0,n).map(x=>x[1]).sort((a,b)=>a-b);return{k:'gaps',blk:'Escuchar · '+LIS_NAMES[3],audio:s.en,ws,holes,lad:'lis',rate:.95}}
  const cfg={4:[['A2','B1'],.95],5:[['B1','B2'],1],6:[['B2','C1','C2'],1.12]}[L];
  const s=pick(sentPool(cfg[0]));return{k:'dict',blk:'Escuchar · '+LIS_NAMES[L],audio:s.en,ans:s.en,es:s.es,lad:'lis',rate:cfg[1]};
}
function speakItem(){
  const L=st.spk.lvl;
  if(L===1){const c=pick(allCards().filter(c=>c.lvl==='A1'||st.srs[c.id]));return{k:'say',blk:'Hablar · '+SPK_NAMES[1],target:c.en,sub:c.es,lad:'spk'}}
  if(L===2){const s=pick(SENT.filter(s=>['A1','A2'].includes(s.lvl)));return{k:'say',blk:'Hablar · '+SPK_NAMES[2],target:s.en,sub:s.es,lad:'spk'}}
  if(L===3){const s=pick(sentPool(['B1','B2']));return{k:'say',blk:'Hablar · '+SPK_NAMES[3],target:s.en,sub:s.es,lad:'spk'}}
  if(L===4){const s=pick(sentPool(['B1','B2','C1']));return{k:'say',blk:'Hablar · '+SPK_NAMES[4],target:s.en,sub:s.es,lad:'spk',noModel:true,prompt:'Léelo en voz alta (luego oirás cómo suena)'}}
  if(L===5||!st.set.key){const s=pick(SENT.filter(s=>['A2','B1','B2'].includes(s.lvl)&&s.es));return{k:'say',blk:'Hablar · '+SPK_NAMES[5],show:s.es,target:s.en,lad:'spk',noModel:true,hideTarget:true,prompt:'Dilo en inglés',lenient:true}}
  return{k:'aiq',blk:'Hablar · '+SPK_NAMES[6],lad:'spk'};
}
function ladder(kind,ok){
  const L=st[kind];L.h=(L.h||[]).concat(ok?1:0).slice(-12);L.t=Date.now();
  const last=L.h.slice(-10),sum=last.reduce((a,b)=>a+b,0);
  let msg='';
  if(L.h.length>=10&&sum>=9&&L.lvl<6){L.lvl++;L.h=[];msg=(kind==='lis'?'🎧 Listening':'🗣️ Speaking')+' sube a nivel '+L.lvl+': '+(kind==='lis'?LIS_NAMES:SPK_NAMES)[L.lvl]}
  else if(L.h.length>=8&&last.length>=8&&sum<=3&&L.lvl>1){L.lvl--;L.h=[];msg='Bajamos un poco el nivel para afianzar'}
  save();if(msg)toast(msg,3500);
}

// ---------- gramática ----------
const gramState=u=>st.gram[u.id]||{ok:0,tot:0};
const gramDone=u=>{const g=gramState(u);return g.tot>=u.items.length&&g.ok/g.tot>=.8};
function nextGram(){const lvl=lvIdx(st.set.level);return GRAM.find(u=>!gramDone(u)&&lvIdx(u.lvl)<=lvl+1)||GRAM.find(u=>!gramDone(u))}
function gramItems(u,extra){
  const items=(extra||u.items).map(it=>({k:'mc',blk:'Gramática · '+u.t,gq:it.q,prompt:'Completa la frase',opts:shuffle([it.a,...it.w]),ans:it.a,unit:u.id,after:it.q.replace('___',it.a)}));
  return[{k:'gintro',blk:'Gramática',u},...shuffle(items)];
}

// ---------- Gemini (plan gratis) ----------
const MODELS=['gemini-flash-latest','gemini-2.5-flash','gemini-flash-lite-latest','gemini-2.5-flash-lite','gemini-2.0-flash'];
async function gem({system,contents,json=true,temp=.8}){
  if(!st.set.key)throw new Error('nokey');
  const list=st.set.model?[st.set.model,...MODELS.filter(m=>m!==st.set.model)]:MODELS;
  let lastErr='';
  for(const m of list){
    const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':st.set.key},
      body:JSON.stringify({contents,systemInstruction:system?{parts:[{text:system}]}:undefined,generationConfig:{temperature:temp,...(json?{responseMimeType:'application/json'}:{})}})}).catch(e=>({ok:false,status:0}));
    if(r.ok){const j=await r.json();const t=j.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';if(st.set.model!==m){st.set.model=m;save(false)}
      if(!json)return t;try{return JSON.parse(t)}catch(e){const mm=t.match(/[\[{][\s\S]*[\]}]/);if(mm)return JSON.parse(mm[0]);throw new Error('json')}}
    if(r.status===429){throw new Error('limit')}
    if(r.status===400||r.status===401||r.status===403){const j=await r.json().catch(()=>({}));const msg=j.error?.message||'';if(/api key|API_KEY|permission/i.test(msg))throw new Error('badkey');lastErr=msg}
    lastErr=lastErr||('http '+r.status);
  }
  throw new Error(lastErr||'net');
}
function gemErr(e){const m=e.message;return m==='nokey'?'Falta tu clave de Gemini (Progreso → Ajustes).':m==='limit'?'Has llegado al límite gratis de Gemini por ahora. Espera un minuto y vuelve a probar.':m==='badkey'?'La clave de Gemini no funciona. Revísala en Ajustes.':'No se pudo conectar con Gemini. Prueba otra vez.'}
const LEVEL_DESC={A1:'A1 (absolute beginner: very short, very simple sentences, the most common words, present tense)',A2:'A2 (elementary: short simple sentences, common everyday words, basic past and future)',B1:'B1 (intermediate: clear everyday English, some phrasal verbs, avoid rare words)',B2:'B2 (upper-intermediate: natural English, phrasal verbs and common idioms)',C1:'C1 (advanced: natural native speed and register, idioms, nuance)',C2:'C2 (proficient: fully native, rich and nuanced language)'};

// ---------- motor de ejercicios ----------
let Q=[],qi=0,sessionInfo=null,onDone=null,curItem=null,answered=false;
function startQueue(items,info={}){
  Q=items.filter(Boolean);qi=0;sessionInfo=info;onDone=info.onDone||null;practicing=true;
  showView('ex');renderItem();
}
function pushMore(items){Q.push(...items)}
function exProgress(){$('#exBar').style.width=Math.round(qi/Math.max(1,Q.length)*100)+'%';$('#exMin').textContent=Math.floor(st.days[today()]||0)+' min'}
async function renderItem(){
  hush();
  if(qi>=Q.length){if(onDone){const f=onDone;onDone=null;const more=await f();if(more&&more.length){Q.push(...more);return renderItem()}}return finish()}
  const it=curItem=Q[qi];answered=false;exProgress();
  const B=$('#exBody');
  const head=`<p class="blk">${esc(it.blk||'')}</p>`;
  const audioBtns=it.audio?`<div class="row" style="justify-content:center;gap:14px"><button class="speak" id="play" aria-label="Escuchar">🔊</button><button class="speak slow" id="playSlow" aria-label="Más despacio">🐢</button></div>`:'';
  if(it.k==='intro'){
    const c=it.card;
    B.innerHTML=`${head}<p class="sub">Palabra nueva <span class="lvl">${c.lvl}</span> <span class="small soft">${esc(c.topic||'')}</span></p>
    <div class="card"><div class="word">${wordHTML(c.en)}</div><div class="trans">${esc(c.es)}</div>${audioRow(c.en)}${c.ex?`<div class="exa">${wordHTML(c.ex)} <button class="btn ghost" data-say="${esc(c.ex)}">🔊</button></div>`:''}</div>
    <div class="foot"><button class="btn alt grow" id="known">Ya me la sé</button><button class="btn grow" id="learn">Aprender</button></div>`;
    bindAudio(c.en);say(c.en);
    $('#known').onclick=()=>{st.srs[c.id]={b:6,d:addDays(today(),30),t:Date.now(),k:0};save();next()};
    $('#learn').onclick=()=>{st.srs[c.id]={b:0,d:today(),t:Date.now()};save();Q.splice(qi+1+Math.min(3,Q.length-qi-1),0,reviewItem(c));next()};
    return;
  }
  if(it.k==='gintro'){
    const u=it.u;
    B.innerHTML=`${head}<h2 style="margin:6px 0 10px">${esc(u.t)} <span class="lvl">${u.lvl}</span></h2><div class="card"><p>${esc(u.ex)}</p></div><div class="foot"><button class="btn big" id="nx">Practicar</button></div>`;
    $('#nx').onclick=next;return;
  }
  if(it.k==='mc'){
    const q=it.gq?`<p class="q">${esc(it.gq).replace('___','<span class="gap"></span>')}</p>`:it.show?`<p class="q">${esc(it.show)}</p>`:'';
    B.innerHTML=`${head}<p class="sub">${esc(it.prompt||'')}</p>${audioBtns}${q}<div class="opts">${it.opts.map((o,i)=>`<button class="opt" data-i="${i}">${esc(o)}</button>`).join('')}</div><div id="fb"></div>`;
    if(it.audio){bindAudio(it.audio,it.rate);say(it.audio,it.rate||1)}
    $$('.opt').forEach(b=>b.onclick=()=>{if(answered)return;const o=it.opts[+b.dataset.i];const ok=o===it.ans;b.classList.add(ok?'right':'wrong');if(!ok)$$('.opt').find(x=>it.opts[+x.dataset.i]===it.ans)?.classList.add('right');result(ok,ok?'':'Correcta: '+it.ans)});
    return;
  }
  if(it.k==='type'){
    B.innerHTML=`${head}<p class="sub">${esc(it.prompt)}</p><p class="q">${esc(it.show)}</p><input class="txt" id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="En inglés"><div class="foot"><button class="btn big" id="chk">Comprobar</button></div><div id="fb"></div>`;
    const inp=$('#ans');inp.focus();
    const go=()=>{if(answered)return;const a=words(inp.value).join(' '),t=words(it.ans).join(' ');const strip=s=>s.replace(/^(to|a|an|the) /,'');const ok=strip(a)===strip(t)||(t.length>4&&lev(strip(a),strip(t))<=1);result(ok,(ok&&a!==t?'Casi perfecto, se escribe: ':ok?'':'Era: ')+(ok&&a===t?'':it.ans));say(it.ans)};
    $('#chk').onclick=go;inp.onkeydown=e=>{if(e.key==='Enter')go()};return;
  }
  if(it.k==='gaps'){
    B.innerHTML=`${head}<p class="sub">Escucha y completa las palabras que faltan</p>${audioBtns}<p class="q" style="font-size:21px">${it.ws.map((w,i)=>it.holes.includes(i)?`<input class="txt" data-h="${i}" style="display:inline-block;width:${Math.max(4,w.length)+2}ch;padding:4px 8px;font-size:19px" autocomplete="off" autocapitalize="off" spellcheck="false">${w.match(/[.,!?]+$/)?.[0]||''}`:esc(w)).join(' ')}</p><div class="foot"><button class="btn big" id="chk">Comprobar</button></div><div id="fb"></div>`;
    bindAudio(it.audio,it.rate);say(it.audio,it.rate);
    $('#chk').onclick=()=>{if(answered)return;let ok=true;$$('[data-h]').forEach(inp=>{const w=it.ws[+inp.dataset.h];const g=words(inp.value).join(' '),t=words(w).join(' ');const good=g===t||(t.length>5&&lev(g,t)<=1);inp.style.borderColor=good?'var(--ok)':'var(--bad)';if(!good)ok=false});result(ok,`<span class="soft">${esc(it.audio)}</span>`,true)};
    return;
  }
  if(it.k==='dict'){
    B.innerHTML=`${head}<p class="sub">Escribe lo que oyes. Puedes repetirlo las veces que quieras.</p>${audioBtns}<textarea class="txt" id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Escribe aquí…"></textarea><div class="foot"><button class="btn big" id="chk">Comprobar</button></div><div id="fb"></div>`;
    bindAudio(it.audio,it.rate);say(it.audio,it.rate);
    $('#chk').onclick=()=>{if(answered)return;const a=align(it.ans,$('#ans').value);const ok=a.score>=.85;result(ok,`<p style="font-size:19px;margin-top:4px">${wordHTML(it.ans,a.hit)}</p>${it.es?`<p class="small soft">${esc(it.es)}</p>`:''}<p class="small soft">Has acertado el ${Math.round(a.score*100)} %. Toca una palabra para oírla despacio.</p>`,true)};
    return;
  }
  if(it.k==='say')return renderSay(it,head);
  if(it.k==='pair')return renderPair(it,head);
  if(it.k==='aiq')return renderAIQ(it,head);
  if(it.k==='ailisten')return renderAIListen(it,head);
}
function audioRow(t){return`<div class="row" style="justify-content:center;gap:14px"><button class="speak" id="play">🔊</button><button class="speak slow" id="playSlow">🐢</button></div>`}
function bindAudio(t,rate=1){const p=$('#play'),s=$('#playSlow');if(p)p.onclick=()=>say(t,rate);if(s)s.onclick=()=>say(t,.65)}
function result(ok,html='',raw=false){
  answered=true;const it=curItem;
  if(it.card)grade(it.card,ok);
  if(it.lad)ladder(it.lad,ok);
  if(it.unit){const g=st.gram[it.unit]||{ok:0,tot:0};g.ok+=ok?1:0;g.tot+=1;g.t=Date.now();st.gram[it.unit]=g;save()}
  if(it.card&&!ok)Q.splice(Math.min(Q.length,qi+4),0,reviewItem(it.card));
  const extra=it.after&&!raw?`<p style="margin-top:6px">${wordHTML(it.after)} <button class="btn ghost" data-say="${esc(it.after)}">🔊</button></p>`:'';
  const fb=$('#fb');
  fb.innerHTML=`<div class="fb ${ok?'ok':'bad'}"><b class="t">${ok?pick(['¡Bien!','¡Perfecto!','¡Eso es!','Great job!','Nice!']):'Casi…'}</b>${raw?html:esc(html)}${extra}</div><div class="foot"><button class="btn big ${ok?'ok':''}" id="nx">Seguir</button></div>`;
  $$('#exBody .foot').forEach((f,i,a)=>{if(i<a.length-1)f.remove()});
  $('#nx').onclick=next;$('#nx').focus({preventScroll:true});fb.scrollIntoView({behavior:'smooth',block:'nearest'});
  if(it.after&&ok&&!it.audio)say(it.after);
}
function next(){qi++;renderItem()}

// hablar: repetir, leer o traducir en voz alta
function renderSay(it,head){
  const B=$('#exBody');
  const showT=!it.hideTarget;
  B.innerHTML=`${head}<p class="sub">${esc(it.prompt||(it.noModel?'Dilo en voz alta':'Escucha y repítelo'))}</p>
  ${it.show?`<p class="q">${esc(it.show)}</p>`:''}
  ${showT?`<p class="q" style="font-size:22px" id="tgt">${wordHTML(it.target)}</p>${it.sub?`<p class="small soft" style="margin:-8px 0 10px">${esc(it.sub)}</p>`:''}`:''}
  ${it.noModel?'':audioRow(it.target)}
  <p class="live" id="live"></p>
  <button class="mic" id="mic" aria-label="Hablar">🎙️</button>
  <div id="kb" class="hide"><p class="small soft" style="margin-bottom:6px">Tu navegador no deja usar el micro aquí. Toca la caja, pulsa el 🎤 del teclado (en inglés) y dilo:</p><div class="row"><input class="txt grow" id="kbTxt" autocomplete="off" autocapitalize="off"><button class="btn" id="kbOk">OK</button></div></div>
  <div class="row" style="justify-content:center;margin-top:6px"><button class="btn ghost" id="skip">No puedo hablar ahora</button></div><div id="fb"></div>`;
  if(!it.noModel){bindAudio(it.target);say(it.target)}
  let tries=0;
  const evaluate=async texts=>{
    if(answered)return;
    const a=bestAlign(it.target,texts);
    if(!texts?.length||!a.text){$('#live').textContent='No te he oído bien, prueba otra vez.';return}
    let ok=a.score>=(it.lenient?.7:.8);
    if(it.lenient&&!ok&&st.set.key){ // traducción: otra forma correcta también vale
      try{$('#live').textContent='Comprobando…';const j=await gem({contents:[{role:'user',parts:[{text:`Spanish: "${it.show}"\nReference English: "${it.target}"\nStudent said (speech recognition, ignore punctuation): "${a.text}"\nIs the student's sentence a correct, natural English translation with the same meaning? Reply JSON {"ok":true|false,"why":"(una frase corta en español)"}`}]}],temp:.2});if(j.ok){ok=true;a.note=j.why}}catch(e){}
    }
    tries++;
    if(!ok&&tries<2){$('#live').innerHTML=`Has dicho: “${esc(a.text)}” · ${Math.round(a.score*100)} %. ¡Otra vez!`;if(showT)$('#tgt').innerHTML=wordHTML(it.target,a.hit);return}
    result(ok,`<p>Has dicho: “${esc(a.text)}”</p><p style="font-size:19px;margin-top:6px">${wordHTML(it.target,a.hit)}</p><p class="small soft">${Math.round(a.score*100)} % de palabras reconocidas.${a.note?' '+esc(a.note):''} Las rojas son las que más tienes que practicar: tócalas para oírlas despacio.</p><div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn alt" data-say="${esc(it.target)}">🔊 Así suena</button>${recBtn()}</div>`,true);
    bindRec(it.target);
  };
  $('#mic').onclick=async()=>{
    const m=$('#mic');if(m.classList.contains('on')){listen.stop&&listen.stop();return}
    hush();m.classList.add('on');$('#live').textContent='Te escucho…';
    const r=await listen(t=>$('#live').textContent=t||'Te escucho…');m.classList.remove('on');
    if(r.err==='nosr'||r.err==='not-allowed'||r.err==='service-not-allowed'){$('#mic').classList.add('hide');$('#kb').classList.remove('hide');$('#live').textContent='';return}
    evaluate(r.texts);
  };
  if(!SR||srBroken){$('#mic').classList.add('hide');$('#kb').classList.remove('hide')}
  $('#kbOk').onclick=()=>evaluate([$('#kbTxt').value]);
  $('#skip').onclick=()=>{answered=true;next()};
}
// grabarte y compararte con la voz nativa
function recBtn(){return window.MediaRecorder&&navigator.mediaDevices?'<button class="btn alt" id="rec">🎙️ Grabarme y compararme</button>':''}
function bindRec(target){
  const b=$('#rec');if(!b)return;let mr=null,chunks=[];
  b.onclick=async()=>{
    if(mr&&mr.state==='recording'){mr.stop();return}
    try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});chunks=[];mr=new MediaRecorder(stream);
      mr.ondataavailable=e=>chunks.push(e.data);
      mr.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());b.textContent='🎙️ Grabarme y compararme';const url=URL.createObjectURL(new Blob(chunks,{type:mr.mimeType}));await say(target);const a=new Audio(url);a.play()};
      mr.start();b.textContent='⏹️ Parar (oirás nativa y luego tú)';setTimeout(()=>mr.state==='recording'&&mr.stop(),12000);
    }catch(e){toast('No puedo usar el micro para grabar aquí')}
  };
}
// pares mínimos: oír la diferencia y decirla
function renderPair(it,head){
  const[a,b,tip]=it.p;const target=Math.random()<.5?a:b;
  const B=$('#exBody');
  B.innerHTML=`${head}<p class="sub">¿Cuál de las dos oyes?</p><div class="row" style="justify-content:center;gap:14px"><button class="speak" id="play">🔊</button><button class="speak slow" id="playSlow">🐢</button></div><div class="opts">${shuffle([a,b]).map(o=>`<button class="opt" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div><div id="fb"></div>`;
  bindAudio(target);say(target);
  $$('.opt').forEach(x=>x.onclick=()=>{if(answered)return;const ok=x.dataset.o===target;x.classList.add(ok?'right':'wrong');
    result(ok,`<p>Era <b>${esc(target)}</b>.</p><p class="small" style="margin-top:6px">💡 ${esc(tip)}</p><div class="row" style="margin-top:8px"><button class="btn alt" data-say="${esc(a)}">🔊 ${esc(a)}</button><button class="btn alt" data-say="${esc(b)}">🔊 ${esc(b)}</button></div>`,true);
    Q.splice(qi+1,0,{k:'say',blk:it.blk,target:pick([a,b]),prompt:'Ahora dilo tú (fíjate en el truco)',sub:tip});
  });
}
// speaking nivel 6: responder preguntas con la IA
let aiQs=[];
async function renderAIQ(it,head){
  const B=$('#exBody');B.innerHTML=`${head}<p class="sub">Preparando una pregunta…</p>`;
  if(!aiQs.length){try{const j=await gem({contents:[{role:'user',parts:[{text:`Write 6 varied open questions to practice SPEAKING English for a Spanish university student (entrepreneurship degree, does social media marketing for a real estate agency, goes to the gym, lives near the beach). Mix everyday life, opinions, business and hypotheticals. Level ${LEVEL_DESC[st.set.level]}. JSON array of strings.`}]}]});aiQs=shuffle(j).filter(x=>typeof x==='string')}catch(e){B.innerHTML=`${head}<div class="note">${esc(gemErr(e))}</div><div class="foot"><button class="btn big" id="nx">Seguir</button></div>`;$('#nx').onclick=next;return}}
  const q=aiQs.shift();
  B.innerHTML=`${head}<p class="sub">Responde en voz alta (2-4 frases)</p><p class="q" style="font-size:22px">${wordHTML(q)}</p>${audioRow(q)}<p class="live" id="live"></p><button class="mic" id="mic">🎙️</button><div id="kb" class="hide"><div class="row"><textarea class="txt grow" id="kbTxt" placeholder="Usa el 🎤 del teclado o escribe"></textarea></div><button class="btn" id="kbOk" style="margin-top:8px">Enviar</button></div><div id="fb"></div>`;
  bindAudio(q);say(q);
  const ev=async text=>{
    if(!text||answered)return;$('#live').textContent='Sam está leyendo tu respuesta…';
    try{const j=await gem({contents:[{role:'user',parts:[{text:`Question: "${q}"\nSpanish student's spoken answer (from speech recognition, ignore punctuation/capitals): "${text}"\nStudent level: ${st.set.level}. Evaluate like a friendly American friend, not a teacher. JSON: {"ok":true if understandable and mostly correct,"better":"a natural improved version of HER answer, same ideas, at her level +1","fixes":[{"you":"","better":"","why":"explicación breve en español"}] (max 3, only real errors),"tip":"one useful expression she could use (English) — meaning in Spanish"}`}]}],temp:.4});
      result(!!j.ok,`<p>Has dicho: “${esc(text)}”</p>${(j.fixes||[]).map(f=>`<p class="small" style="margin-top:6px">✏️ <s>${esc(f.you)}</s> → <b>${esc(f.better)}</b><br><span class="soft">${esc(f.why)}</span></p>`).join('')}<p style="margin-top:8px"><b>Más natural:</b> ${wordHTML(j.better||'')}</p><div class="row" style="margin-top:6px"><button class="btn alt" data-say="${esc(j.better||'')}">🔊 Escuchar</button></div>${j.tip?`<p class="small" style="margin-top:8px">💡 ${esc(j.tip)}</p>`:''}`,true);
    }catch(e){$('#live').textContent=gemErr(e)}
  };
  $('#mic').onclick=async()=>{const m=$('#mic');if(m.classList.contains('on')){listen.stop&&listen.stop();return}hush();m.classList.add('on');const r=await listen(t=>$('#live').textContent=t||'Te escucho…');m.classList.remove('on');if(r.err&&!r.texts?.length&&['nosr','not-allowed','service-not-allowed'].includes(r.err)){m.classList.add('hide');$('#kb').classList.remove('hide');return}ev(r.texts?.[0])};
  if(!SR||srBroken){$('#mic').classList.add('hide');$('#kb').classList.remove('hide')}
  $('#kbOk').onclick=()=>ev($('#kbTxt').value);
}
// listening avanzado: audio largo con preguntas
async function renderAIListen(it,head){
  const B=$('#exBody');B.innerHTML=`${head}<p class="sub">Preparando un audio…</p>`;
  let j;try{j=await gem({contents:[{role:'user',parts:[{text:`Create a listening exercise in natural American English for a Spanish learner at level ${LEVEL_DESC[st.set.level]}. Topic: ${pick(['a voice message from a friend about weekend plans','a short work meeting about a social media campaign','a podcast clip about productivity','a conversation at a coffee shop in New York','a real estate agent describing an apartment','a startup founder talking about their first year','a travel story','a phone call to book a hotel'])}. 90-150 words, as one speaker or a dialogue written as plain text. Then 3 multiple-choice comprehension questions in English. JSON {"title":"","text":"","q":[{"q":"","o":["","","",""],"a":0}]}`}]}]})}catch(e){B.innerHTML=`${head}<div class="note">${esc(gemErr(e))}</div><div class="foot"><button class="btn big" id="nx">Seguir</button></div>`;$('#nx').onclick=next;return}
  let k=0,good=0;
  const show=()=>{
    const qq=j.q[k];
    B.innerHTML=`${head}<h3 style="margin:4px 0 8px">${esc(j.title||'Escucha')}</h3><div class="row" style="justify-content:center;gap:14px"><button class="speak" id="play">🔊</button><button class="speak slow" id="playSlow">🐢</button></div><p class="sub" style="text-align:center">Pregunta ${k+1} de ${j.q.length}</p><p class="q" style="font-size:20px">${esc(qq.q)}</p><div class="opts">${qq.o.map((o,i)=>`<button class="opt" data-i="${i}">${esc(o)}</button>`).join('')}</div><div id="fb2"></div>`;
    bindAudio(j.text,st.lis.lvl>=6?1.05:1);
    $$('.opt').forEach(b=>b.onclick=()=>{if(b.dataset.x)return;$$('.opt').forEach(x=>x.dataset.x=1);const ok=+b.dataset.i===qq.a;if(ok)good++;b.classList.add(ok?'right':'wrong');$$('.opt')[qq.a].classList.add('right');
      if(++k<j.q.length){$('#fb2').innerHTML='<div class="foot"><button class="btn big" id="n2">Siguiente pregunta</button></div>';$('#n2').onclick=show}
      else{$('#fb2').innerHTML='<div id="fb"></div>';result(good>=j.q.length-1,`<p>${good} de ${j.q.length} bien.</p><details style="margin-top:8px"><summary>Ver el texto</summary><p style="margin-top:6px">${wordHTML(j.text)}</p></details>`,true)}});
  };
  show();say(j.text,st.lis.lvl>=6?1.05:1);
}
function finish(){
  practicing=false;const m=Math.floor(st.days[today()]||0);
  const info=sessionInfo||{};
  $('#exBody').innerHTML=`<div style="text-align:center;padding-top:30px"><div style="font-size:64px">🎉</div><h2>${esc(info.doneTitle||'¡Hecho!')}</h2><p class="soft" style="margin:8px 0 20px">Hoy llevas ${m} min de ${st.set.goal}. Racha: ${streak()} días.</p></div>
  <div class="col"><button class="btn big" id="more">Seguir practicando</button><button class="btn big alt" id="toSam">Charlar con Sam</button><button class="btn ghost" id="home">Volver al inicio</button></div>`;
  $('#exBar').style.width='100%';
  $('#more').onclick=()=>startQueue(extraRound(),{doneTitle:'¡Otra ronda hecha!'});
  $('#toSam').onclick=()=>showView('sam');
  $('#home').onclick=()=>showView('home');
}

// ---------- sesiones ----------
function extraRound(){
  const it=[];const due=dueCards().slice(0,6).map(reviewItem);it.push(...due);
  for(let i=0;i<5;i++)it.push(listenItem());
  newCards(3).forEach(c=>it.push({k:'intro',blk:'Palabras nuevas',card:c}));
  for(let i=0;i<4;i++)it.push(speakItem());
  if(Math.random()<.5)it.push({k:'pair',blk:'Pronunciación',p:pick(PAIRS)});
  if(st.set.key&&st.lis.lvl>=5)it.push({k:'ailisten',blk:'Escuchar · audio largo'});
  return it;
}
function dailySession(){
  const it=[];
  const due=dueCards();
  it.push(...shuffle(due.slice(0,14)).map(reviewItem));
  newCards(due.length>20?4:7).forEach(c=>it.push({k:'intro',blk:'Palabras nuevas',card:c}));
  const u=nextGram();if(u)it.push(...gramItems(u).slice(0,6));
  const lis=[];for(let i=0;i<8;i++)lis.push(listenItem());
  if(st.set.key&&st.lis.lvl>=4)lis.splice(4,0,{k:'ailisten',blk:'Escuchar · audio largo'});
  it.push(...lis);
  const spk=[];for(let i=0;i<6;i++)spk.push(speakItem());
  spk.splice(2,0,{k:'pair',blk:'Pronunciación',p:pick(PAIRS)});
  it.push(...spk);
  return it;
}
function quick(kind){
  if(kind==='sam')return showView('sam');
  if(kind==='review'){const d=dueCards();if(!d.length)return toast('No tienes nada pendiente de repasar. ¡Bien!');return startQueue(shuffle(d.slice(0,20)).map(reviewItem),{doneTitle:'Repaso hecho'})}
  if(kind==='new'){const n=newCards(10);if(!n.length)return toast('¡Has visto todas! Crea más en Aprender con IA.');return startQueue(n.map(c=>({k:'intro',blk:'Palabras nuevas',card:c})),{doneTitle:'¡Palabras nuevas listas!'})}
  if(kind==='listen'){const a=[];for(let i=0;i<10;i++)a.push(listenItem());if(st.set.key&&st.lis.lvl>=4)a.push({k:'ailisten',blk:'Escuchar · audio largo'});return startQueue(a,{doneTitle:'Listening hecho',onDone:null})}
  if(kind==='speak'){const a=[];for(let i=0;i<8;i++)a.push(speakItem());return startQueue(a,{doneTitle:'Speaking hecho'})}
  if(kind==='pairs'){return startQueue(shuffle(PAIRS).slice(0,8).map(p=>({k:'pair',blk:'Pronunciación',p})),{doneTitle:'Pronunciación hecha'})}
}

// ---------- vistas ----------
let view='home';
function showView(v){
  view=v;if(v!=='ex'){practicing=v==='sam'&&!!st.set.key;hush()}
  $$('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+v));
  $$('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===v));
  $('.tabs').classList.toggle('hide',v==='ex');
  scrollTo(0,0);
  if(v==='home')renderHome();if(v==='learn')renderLearn();if(v==='prog')renderProg();if(v==='sam')renderSam();
}
$$('.tabs button').forEach(b=>b.onclick=()=>showView(b.dataset.tab));
$$('[data-go]').forEach(b=>b.onclick=()=>quick(b.dataset.go));
$('#exClose').onclick=()=>{practicing=false;showView('home')};
$('#startBtn').onclick=()=>startQueue(dailySession(),{doneTitle:'¡Sesión de hoy completada!'});

function renderHome(){
  const m=st.days[today()]||0,g=st.set.goal||30;
  $('#ring').style.setProperty('--p',Math.min(100,m/g*100));
  $('#minToday').textContent=Math.floor(m);$('#minGoal').textContent='de '+g+' min';
  const s=streak();$('#streakTxt').textContent='🔥 '+s+(s===1?' día seguido':' días seguidos');
  $('#todayTxt').textContent=m>=g?'¡Meta de hoy cumplida! Lo que sigas es extra.':m>=5?'Llevas '+Math.floor(m)+' min. Te faltan '+Math.ceil(g-m)+'.':'Con 5 minutos ya mantienes la racha.';
  $('#stWords').textContent=learned();$('#stLis').textContent=st.lis.lvl;$('#stSpk').textContent=st.spk.lvl;
  const d=dueCards().length;$('#tDue').textContent=d+(d===1?' pendiente':' pendientes');
  $('#tLis').textContent='Nivel '+st.lis.lvl+': '+LIS_NAMES[st.lis.lvl];$('#tSpk').textContent='Nivel '+st.spk.lvl+': '+SPK_NAMES[st.spk.lvl];
  $('#startInfo').textContent='Unos '+g+' min: repaso, palabras nuevas, gramática, listening y speaking. Puedes parar cuando quieras.';
  const h=new Date().getHours();$('#hello').textContent=(h<13?'Good morning':h<20?'Good afternoon':'Good evening')+', Paula 👋';
}
let learnLvl='A1';
function renderLearn(){
  $('#lvlChips').innerHTML=LV.map(l=>`<button class="chip ${l===learnLvl?'on':''}" data-l="${l}">${l}</button>`).join('');
  $$('#lvlChips .chip').forEach(b=>b.onclick=()=>{learnLvl=b.dataset.l;renderLearn()});
  const cards=allCards().filter(c=>c.lvl===learnLvl);const topics=[...new Set(cards.map(c=>c.topic))];
  $('#topicList').innerHTML=topics.map(t=>{const cs=cards.filter(c=>c.topic===t);const seen=cs.filter(c=>st.srs[c.id]).length;const lr=cs.filter(c=>(st.srs[c.id]?.b||0)>=3).length;return`<button class="li" data-t="${esc(t)}"><span class="dot ${seen===cs.length?'done':seen?'part':''}"></span><b>${esc(t)}</b><span class="small soft">${lr}/${cs.length}</span></button>`}).join('');
  $$('#topicList .li').forEach(b=>b.onclick=()=>{const t=b.dataset.t;const n=newCards(12,{lvl:learnLvl,topic:t});const rev=allCards().filter(c=>c.lvl===learnLvl&&c.topic===t&&st.srs[c.id]&&!st.srs[c.id].k);
    if(!n.length&&!rev.length)return toast('Te las sabes todas');
    startQueue([...n.map(c=>({k:'intro',blk:t,card:c})),...shuffle(rev).slice(0,10).map(reviewItem)],{doneTitle:'Tema practicado'})});
  $('#gramList').innerHTML=GRAM.map(u=>{const g=gramState(u);return`<button class="li" data-u="${u.id}"><span class="dot ${gramDone(u)?'done':g.tot?'part':''}"></span><b>${esc(u.t)}</b><span class="lvl">${u.lvl}</span></button>`}).join('');
  $$('#gramList .li').forEach(b=>b.onclick=()=>{const u=GRAM.find(x=>x.id===b.dataset.u);startQueue(gramItems(u),{doneTitle:'Gramática practicada',onDone:st.set.key?async()=>{
    try{toast('Creando más ejercicios…');const j=await gem({contents:[{role:'user',parts:[{text:`Create 8 NEW fill-in-the-blank multiple-choice exercises about this English grammar point: "${u.t}" (${u.ex}). Level ${u.lvl}. Use everyday, business and social media contexts. Each sentence has exactly one blank written as ___. JSON array: [{"q":"sentence with ___","a":"correct","w":["wrong1","wrong2"]}]`}]}]});
      const ex=j.filter(x=>x.q&&x.q.includes('___')&&x.a&&Array.isArray(x.w));return gramItems(u,ex).slice(1)}catch(e){toast(gemErr(e));return null}}:null})});
}
$('#aiWordsBtn').onclick=async()=>{
  const t=$('#aiTopic').value.trim();if(!t)return toast('Escribe un tema');
  const b=$('#aiWordsBtn');b.disabled=true;b.textContent='…';
  try{
    const have=allCards().map(c=>c.en).slice(-300).join(', ');
    const j=await gem({contents:[{role:'user',parts:[{text:`Create 10 useful English vocabulary items (words, phrasal verbs or expressions, American English) about "${t}" for a Spanish speaker at level ${LEVEL_DESC[st.set.level]} — slightly above her level is fine. Avoid these she already has: ${have}. JSON array [{"en":"","es":"traducción natural al español de España","ex":"short natural example sentence"}]`}]}]});
    let n=0;for(const w of j){if(!w.en||!w.es)continue;const id='c:'+slug(w.en);if(cardById(id))continue;st.custom[id]={id,en:w.en,es:w.es,ex:w.ex||'',lvl:st.set.level,topic:t.toLowerCase(),custom:1,t:Date.now()};n++}
    save();toast(n+' palabras nuevas añadidas');$('#aiTopic').value='';
    const cs=Object.values(st.custom).filter(c=>c.topic===t.toLowerCase()&&!st.srs[c.id]);
    if(cs.length)startQueue(cs.map(c=>({k:'intro',blk:t,card:c})),{doneTitle:'¡Palabras nuevas listas!'});
  }catch(e){toast(gemErr(e),3500)}
  b.disabled=false;b.textContent='Crear';
};
function renderProg(){
  const days=[];for(let i=13;i>=0;i--)days.push(addDays(today(),-i));
  const max=Math.max(st.set.goal,...days.map(d=>st.days[d]||0));
  $('#bars').innerHTML=days.map(d=>{const v=st.days[d]||0;return`<div class="${v>=st.set.goal?'met':''}" style="height:${Math.max(3,v/max*100)}%" title="${Math.round(v)} min"></div>`}).join('');
  $('#blabels').innerHTML=days.map(d=>`<span>${+d.slice(8)}</span>`).join('');
  const byL=LV.map(l=>{const cs=allCards().filter(c=>c.lvl===l);return`<div class="row" style="margin:4px 0"><span class="lvl">${l}</span><div class="bar"><div style="width:${cs.length?Math.round(cs.filter(c=>(st.srs[c.id]?.b||0)>=3).length/cs.length*100):0}%"></div></div><span class="small soft">${cs.filter(c=>(st.srs[c.id]?.b||0)>=3).length}/${cs.length}</span></div>`}).join('');
  const total=Object.values(st.days).reduce((a,b)=>a+b,0);
  $('#lvlStats').innerHTML=`<h3>Vocabulario aprendido</h3>${byL}<p class="small soft" style="margin-top:10px">🎧 Listening nivel ${st.lis.lvl} (${LIS_NAMES[st.lis.lvl]}) · 🗣️ Speaking nivel ${st.spk.lvl} (${SPK_NAMES[st.spk.lvl]}) · ⏱️ ${Math.round(total)} min en total · 📘 ${GRAM.filter(gramDone).length}/${GRAM.length} temas de gramática</p>`;
  $('#setLevel').value=st.set.level;$('#setGoal').value=st.set.goal;$('#setRate').value=st.set.rate;$('#rateTxt').textContent='×'+(+st.set.rate).toFixed(2);
  loadVoices();
  $('#setKey').value=st.set.key?'••••••••••'+st.set.key.slice(-4):'';$('#keyTxt').textContent=st.set.key?'Clave guardada ✓ (se sincroniza con tu cuenta)':'Sin clave: todo funciona menos Sam y la IA.';
  renderLogin();
}
const setChanged=()=>{st.set.t=Date.now();save()};
$('#setLevel').onchange=e=>{st.set.level=e.target.value;setChanged();toast('Nivel '+st.set.level)};
$('#setGoal').onchange=e=>{st.set.goal=Math.max(5,Math.min(180,+e.target.value||30));setChanged()};
$('#setRate').oninput=e=>{st.set.rate=+e.target.value;$('#rateTxt').textContent='×'+st.set.rate.toFixed(2)};
$('#setRate').onchange=()=>{setChanged();say('This is how I sound now.')};
$('#setVoice').onchange=e=>{st.set.voice=e.target.value;setChanged();say('Hi Paula! This is my voice.')};
$('#testVoice').onclick=()=>say('Hi Paula! Ready to practice some English today?');
$('#saveKey').onclick=async()=>{
  const v=$('#setKey').value.trim();if(!v||v.startsWith('•'))return toast('Pega la clave primero');
  const old=st.set.key;st.set.key=v;st.set.model='';
  try{toast('Probando la clave…');await gem({contents:[{role:'user',parts:[{text:'Reply with JSON {"ok":true}'}]}]});setChanged();toast('¡Clave guardada! Ya puedes hablar con Sam.');renderProg()}
  catch(e){if(e.message==='limit'){setChanged();toast('Clave guardada (ahora mismo está en el límite, prueba en un rato).');renderProg()}else{st.set.key=old;toast(gemErr(e),4000)}}
};

// ---------- Sam ----------
const MODES=[
 {id:'amigos',n:'☕ Charla',d:'Casual catch-up between close friends. Ask about her day, university, plans, gym, weekend, feelings; share stories from your own life in Austin. Be warm, curious and funny.'},
 {id:'reunion',n:'💼 Reunión',d:'Role-play a work meeting. You are a colleague at a US marketing agency meeting Paula about a social media campaign for a real estate agency (or a project she proposes). Use real business English: agenda, deadlines, budget, feedback, follow up. Stay in role and move the meeting forward.'},
 {id:'pitch',n:'🚀 Pitch',d:'Role-play: you are a friendly but sharp investor (or a job interviewer if she prefers) listening to Paula\'s startup idea or interview answers. Ask realistic follow-up questions, push back a little, keep it professional.'},
 {id:'viaje',n:'✈️ Viajes',d:'Role-play a real situation in the US. Pick one (coffee shop, airport check-in, hotel reception, Airbnb host, restaurant, store, doctor, asking directions). Start by describing the scene in one short line in [brackets], then stay in role as that person.'},
 {id:'debate',n:'🧠 Debate',d:'Friendly debate on an interesting topic (social media, AI, work-life balance, cities vs towns, entrepreneurship, travel). Give your opinion, sometimes disagree, ask her to justify and expand her ideas.'},
 {id:'redes',n:'📱 Contenido',d:'You and Paula brainstorm content ideas for Instagram and TikTok (e.g. for a real estate agency or a personal brand): hooks, trends, scripts, captions. Collaborative, energetic, practical.'}
];
let mode='amigos',chats=lsGet(LSCHAT,{}),busy=false,openFail=false;
const samSystem=()=>{const m=MODES.find(x=>x.id===mode);return`You are Sam, 24, from Austin, Texas. You work in marketing and you are a close friend of Paula, a Spanish university student from Puerto de Sagunto (Valencia) doing LEINN, an entrepreneurship degree at Mondragon; she also does social media marketing for a real estate agency called Dillo with her friends Martina and Blanca. You are NOT a teacher: you are a real friend chatting, natural and warm, American English.
MODE: ${m.d}
PAULA'S LEVEL: ${LEVEL_DESC[st.set.level]}. Adapt your English to it, a little above her level so she grows.
RULES: Reply in 1-3 sentences (max 45 words) and almost always end with a question or something that invites her to keep talking. Her messages come from speech recognition: ignore punctuation, capitals and small transcription glitches. If she writes in Spanish, gently help her say it in English.
CORRECTIONS go only in "fix" (never in "reply"): only real grammar or vocabulary mistakes or very unnatural phrasing, max 2, short explanation in Spanish. If a word looks like a mispronunciation (a similar-sounding wrong word), add a fix with why "Puede que lo pronunciaras como…". If everything is fine, "fix" is [].
About every 2-3 turns, naturally use a useful expression or phrasal verb in your reply and put it in "tip"; otherwise tip is null.
OUTPUT strictly JSON: {"reply":"your message","es":"traducción al español de tu mensaje","fix":[{"you":"lo que dijo","better":"versión correcta","why":"explicación breve"}],"tip":{"en":"expression","es":"significado","ex":"example sentence"} or null}`};
function renderModes(){$('#modes').innerHTML=MODES.map(m=>`<button class="chip ${m.id===mode?'on':''}" data-m="${m.id}">${m.n}</button>`).join('');$$('#modes .chip').forEach(b=>b.onclick=()=>{mode=b.dataset.m;openFail=false;renderSam()})}
function renderSam(){
  renderModes();
  const noKey=!st.set.key;$('#samNoKey').classList.toggle('hide',!noKey);$('#composer').classList.toggle('hide',noKey);
  const msgs=chats[mode]||[];
  $('#chat').innerHTML=msgs.map((m,i)=>m.r==='me'?`<div class="msg me">${esc(m.t)}</div>${(m.fix||[]).map(f=>`<div class="fix">✏️ <s>${esc(f.you)}</s> → <b>${esc(f.better)}</b><br><span class="small">${esc(f.why)}</span></div>`).join('')}`
    :`<div class="msg sam" data-i="${i}"><div>${wordHTML(m.t)}</div><div class="es">${esc(m.es||'')}</div><div class="acts"><button data-a="play">🔊</button><button data-a="slow">🐢</button><button data-a="es">ES</button></div></div>${m.tip?`<div class="tip">💡 <b>${esc(m.tip.en)}</b> = ${esc(m.tip.es)}<br><span class="small">${esc(m.tip.ex||'')}</span> <span class="small soft">· guardada en tu repaso</span></div>`:''}`).join('')||(noKey?'':openFail?'<p style="text-align:center;margin-top:30px"><button class="btn alt" id="retry">Empezar la charla</button></p>':'<p class="soft" style="text-align:center;margin-top:30px">Sam está escribiendo…</p>');
  const rt=$('#retry');if(rt)rt.onclick=()=>{openFail=false;renderSam()};
  $$('#chat .msg.sam').forEach(el=>{const m=msgs[+el.dataset.i];el.querySelector('[data-a=play]').onclick=()=>say(m.t);el.querySelector('[data-a=slow]').onclick=()=>say(m.t,.7);el.querySelector('[data-a=es]').onclick=()=>el.classList.toggle('showes')});
  scrollTo(0,document.body.scrollHeight);
  if(!noKey&&!msgs.length&&!busy&&!openFail)samTurn(null);
}
async function samTurn(text){
  if(busy)return;busy=true;practicing=true;
  const msgs=chats[mode]=chats[mode]||[];
  if(text)msgs.push({r:'me',t:text});
  renderSamQuiet();
  const contents=[];for(const m of msgs.slice(-16)){const role=m.r==='me'?'user':'model';const last=contents[contents.length-1];if(last&&last.role===role)last.parts[0].text+='\n'+m.t;else contents.push({role,parts:[{text:m.t}]})}
  if(!contents.length||contents[0].role!=='user')contents.unshift({role:'user',parts:[{text:'(Start the conversation now, in character. Say hi to Paula.)'}]});
  try{
    const j=await gem({system:samSystem(),contents,temp:.9});
    if(text&&Array.isArray(j.fix)&&j.fix.length)msgs[msgs.length-1].fix=j.fix.slice(0,2);
    const m={r:'sam',t:String(j.reply||'').trim()||'…',es:j.es||''};
    if(j.tip&&j.tip.en){m.tip=j.tip;const id='c:'+slug(j.tip.en);if(!cardById(id)){st.custom[id]={id,en:j.tip.en,es:j.tip.es||'',ex:j.tip.ex||'',lvl:st.set.level,topic:'de Sam',custom:1,t:Date.now()};save()}}
    msgs.push(m);if(msgs.length>60)msgs.splice(0,msgs.length-60);
    lsSet(LSCHAT,chats);busy=false;renderSam();say(m.t);
  }catch(e){busy=false;if(!text)openFail=true;lsSet(LSCHAT,chats);renderSam();toast(gemErr(e),4000)}
}
function renderSamQuiet(){renderSam();$('#chat').insertAdjacentHTML('beforeend','<p class="soft small" id="typing">Sam está escribiendo…</p>');scrollTo(0,document.body.scrollHeight)}
$('#samSend').onclick=()=>{const t=$('#samTxt').value.trim();if(!t||busy)return;$('#samTxt').value='';samTurn(t)};
$('#samTxt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#samSend').click()}};
$('#samMic').onclick=async()=>{
  const m=$('#samMic');if(m.classList.contains('on')){listen.stop&&listen.stop();return}
  if(!SR||srBroken){toast('Aquí usa el 🎤 del teclado (en inglés) para dictar');$('#samTxt').focus();return}
  hush();m.classList.add('on');
  const r=await listen(t=>{$('#samTxt').value=t});m.classList.remove('on');
  if(r.err&&!r.texts?.length){if(srBroken){toast('Aquí usa el 🎤 del teclado (en inglés) para dictar');$('#samTxt').focus()}return}
  const t=(r.texts?.[0]||$('#samTxt').value).trim();if(t){$('#samTxt').value='';samTurn(t)}
};
$('#newChat').onclick=()=>{chats[mode]=[];openFail=false;lsSet(LSCHAT,chats);renderSam()};

// ---------- sincronización (Supabase, misma cuenta que Marea) ----------
const DEF_URL='https://kjjgrcsymlksrsqyxaoq.supabase.co',DEF_KEY='sb_publishable_StNJlRJDnyGhB2oIgAVJVg_UTdN6dhr';
const ROW='__echo';
let cfg=lsGet(LSC,{});
let syncing=false,again=false;
async function token(){
  if(!cfg.refresh)return null;
  if(cfg.access&&cfg.exp>Date.now()+60e3)return cfg.access;
  const r=await fetch(DEF_URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:DEF_KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:cfg.refresh})});
  if(!r.ok){if(r.status>=400&&r.status<500){cfg.refresh='';lsSet(LSC,cfg);syncLabel('Vuelve a entrar')}return null}
  const j=await r.json();cfg.access=j.access_token;cfg.refresh=j.refresh_token;cfg.exp=Date.now()+j.expires_in*1000;lsSet(LSC,cfg);return cfg.access;
}
function syncLabel(s,ok){const b=$('#syncBtn');b.textContent=s;b.classList.toggle('ok',!!ok)}
async function sync(){
  if(!cfg.refresh){syncLabel('Sincronizar');return}
  if(syncing){again=true;return}syncing=true;
  try{
    const tk=await token();if(!tk)return;
    const H={apikey:DEF_KEY,Authorization:'Bearer '+tk,'Content-Type':'application/json'};
    const r=await fetch(DEF_URL+'/rest/v1/tareas?select=data,updated_at&id=eq.'+ROW,{headers:H});if(!r.ok)throw new Error('pull');
    const rows=await r.json();const remote=rows[0]?.data||null;
    const merged=remote?merge(st,remote):st;
    const changedLocal=canon(merged)!==canon(st);
    if(changedLocal){st=merged;lsSet(LS,st);if(view==='home')renderHome();if(view==='prog')renderProg()}
    if(!remote||canon(merged)!==canon(remote)){
      const p=await fetch(DEF_URL+'/rest/v1/tareas?on_conflict=id',{method:'POST',headers:{...H,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify([{id:ROW,data:st,updated_at:new Date().toISOString(),deleted:false}])});
      if(!p.ok)throw new Error('push '+p.status);
    }
    const d=new Date();syncLabel('Sincronizado '+pad(d.getHours())+':'+pad(d.getMinutes()),1);
  }catch(e){syncLabel('Sin conexión')}
  finally{syncing=false;if(again){again=false;setTimeout(sync,800)}}
}
function renderLogin(){
  const on=!!cfg.refresh;$('#loginBox').classList.toggle('hide',on);$('#loggedBox').classList.toggle('hide',!on);
  $('#lgWho').textContent=on?'Conectada como '+(cfg.email||''):'';
  if(!on&&!$('#lgEmail').value){const mc=lsGet('marea.cfg.v1',{});if(mc.email)$('#lgEmail').value=mc.email}
}
$('#lgBtn').onclick=async()=>{
  const email=$('#lgEmail').value.trim(),pass=$('#lgPass').value;if(!email||!pass)return toast('Pon email y contraseña');
  $('#lgBtn').disabled=true;
  try{const r=await fetch(DEF_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:DEF_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password:pass})});const j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(j.error_description||j.msg||'No se pudo entrar');
    cfg={email,access:j.access_token,refresh:j.refresh_token,exp:Date.now()+j.expires_in*1000};lsSet(LSC,cfg);$('#lgPass').value='';toast('¡Conectada!');renderLogin();await sync();renderProg()}
  catch(e){toast(e.message,3500)}
  $('#lgBtn').disabled=false;
};
$('#lgOut').onclick=()=>{cfg={};lsSet(LSC,cfg);renderLogin();syncLabel('Sincronizar')};
$('#syncBtn').onclick=()=>{if(!cfg.refresh){showView('prog');$('#lgEmail').scrollIntoView({behavior:'smooth'});return}sync()};
addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(saveT);sync()}else{sync();if(view==='home')renderHome()}});
addEventListener('online',sync);

// ---------- arranque ----------
renderHome();sync();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
window.__echo={st:()=>st,align,words,merge,dailySession,listenItem,speakItem};
}
