// Marea · agenda personal de Paula
{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};
const diff=(a,b)=>Math.round((parse(b)-parse(a))/864e5);
const DAYS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const MONTHS=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const longDate=s=>{const d=parse(s);return DAYS[d.getDay()]+' '+d.getDate()+' de '+MONTHS[d.getMonth()]};
const shortDate=s=>{const d=parse(s);return DAYS[d.getDay()].slice(0,3)+' '+d.getDate()};
const DEF_CATS=[{id:'leinn',name:'LEINN',color:'#6fa3e0'},{id:'dillo',name:'Dillo',color:'#f09a86'},{id:'personal',name:'Personal',color:'#79c79a'},{id:'descargo',name:'Descargo',color:'#ad93e6'}];
let CATS=DEF_CATS;
const catOf=c=>CATS.find(x=>x.id===c);
const col=c=>catOf(c)?.color||'#9aa9b0';
const catName=c=>catOf(c)?.name||'Sin categoría';
const hasCat=c=>!!catOf(c);
const toMin=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
const fromMin=m=>pad(Math.floor(m/60)%24)+':'+pad(m%60);
const dur=m=>m>=60?(Math.floor(m/60)+' h'+(m%60?' '+m%60:'')):m+' min';
const nowMin=()=>{const d=new Date();return d.getHours()*60+d.getMinutes()};

// ---------- semana fija (0 = domingo) ----------
// Semana fija desactivada: Paula prefiere meter sus rutinas ella misma (8 dic 2026)
const FIXED={};
// Huecos donde Marea puede colocar tareas sola. El Lab (lun/mar 9-13) solo para LEINN.
const WIN={
 1:[['09:00','13:00','leinn'],['15:00','19:00'],['20:45','21:45']],
 2:[['09:00','13:00','leinn'],['15:00','19:30'],['19:45','21:15']],
 3:[['15:00','19:00'],['20:45','21:45']],
 4:[],
 5:[['15:00','19:00'],['20:45','22:00']],
 6:[['10:00','11:00'],['12:00','14:00'],['17:00','20:00']],
 0:[['10:00','13:00'],['17:00','19:00']]
};
const DAY_CAP=240,GAP=15,MAX_BLOCK=120;

let tasks=[];let today=ymd(new Date());let sel=today;let view=new Date();view.setDate(1);let lastAdded=[];

// ---------- guardado local ----------
const LS='marea.tasks.v1',LSD='marea.dirty.v1',LSC='marea.cfg.v1';
const lsGet=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
let all=lsGet(LS,[]);let dirty=new Set(lsGet(LSD,[]));
let FEST=new Set();let LISTS=[];let curList=null;
const refresh=()=>{tasks=all.filter(t=>!t.deleted&&!String(t.id).startsWith('__'));const lz=all.find(t=>t.id==='__lists'&&!t.deleted);LISTS=Array.isArray(lz?.lists)?lz.lists:[];const f=all.find(t=>t.id==='__fest'&&!t.deleted);FEST=new Set(Array.isArray(f?.dates)?f.dates:[]);const c=all.find(t=>t.id==='__cats'&&!t.deleted);CATS=Array.isArray(c?.cats)&&c.cats.length?c.cats:DEF_CATS;renderCats()};
function renderCats(){
  const sel=$('#fCat');const v=sel.value;
  sel.innerHTML=CATS.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');if(v&&hasCat(v))sel.value=v;
  $('#legend').innerHTML=CATS.map(c=>'<span><i class="dot" style="background:'+esc(c.color)+'"></i>'+esc(c.name)+'</span>').join('')+'<span><i class="dot" style="background:var(--coral);border-radius:2px;height:3px;width:12px"></i>Fecha límite</span><span><i class="dot" style="background:var(--festbg);border:1px solid var(--fest);border-radius:3px;width:12px;height:12px"></i>Festivo</span>';
}
const persist=()=>{lsSet(LS,all);lsSet(LSD,[...dirty])};
const newId=()=>'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function put(t){t={...t,updatedAt:new Date().toISOString()};const i=all.findIndex(x=>x.id===t.id);if(i>=0)all[i]=t;else all.push(t);dirty.add(t.id);persist();refresh();render();sync()}
function del(id){const t=all.find(x=>x.id===id);if(t)put({...t,deleted:true})}

// ---------- sincronización (Supabase, opcional) ----------
const DEF_URL='https://kjjgrcsymlksrsqyxaoq.supabase.co',DEF_KEY='sb_publishable_StNJlRJDnyGhB2oIgAVJVg_UTdN6dhr';
let cfg=lsGet(LSC,{});
let syncing=false,again=false;
async function token(){
  if(!cfg.url||!cfg.refresh)return null;
  if(cfg.access&&cfg.exp>Date.now()+60e3)return cfg.access;
  const r=await fetch(cfg.url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:cfg.refresh})});
  if(!r.ok){cfg.refresh='';lsSet(LSC,cfg);syncLabel('Vuelve a conectar');return null}
  const j=await r.json();cfg.access=j.access_token;cfg.refresh=j.refresh_token;cfg.exp=Date.now()+j.expires_in*1000;lsSet(LSC,cfg);return cfg.access;
}
async function login(url,key,email,pass){
  url=url.trim().replace(/\/+$/,'');key=key.trim();
  const r=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email:email.trim(),password:pass})});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error_description||j.msg||'No se pudo entrar');
  cfg={url,key,email:email.trim(),access:j.access_token,refresh:j.refresh_token,exp:Date.now()+j.expires_in*1000,last:''};
  all.forEach(t=>dirty.add(t.id));persist();lsSet(LSC,cfg);
}
function syncLabel(s,ok){const b=$('#syncBtn');b.textContent=s;b.classList.toggle('ok',!!ok)}
async function sync(){
  if(!cfg.refresh){syncLabel('Sincronizar');return}
  if(syncing){again=true;return}
  syncing=true;
  try{
    const tk=await token();if(!tk)return;
    const H={apikey:cfg.key,Authorization:'Bearer '+tk,'Content-Type':'application/json'};
    if(dirty.size){
      const ids=[...dirty];
      const rows=ids.map(id=>all.find(t=>t.id===id)).filter(Boolean).map(t=>{const{id,updatedAt,deleted,...data}=t;return{id,data,updated_at:updatedAt,deleted:!!deleted}});
      const r=await fetch(cfg.url+'/rest/v1/tareas?on_conflict=id',{method:'POST',headers:{...H,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(rows)});
      if(!r.ok)throw new Error('push '+r.status);
      ids.forEach(id=>dirty.delete(id));persist();
    }
    let q=cfg.url+'/rest/v1/tareas?select=id,data,updated_at,deleted&order=updated_at.asc';
    if(cfg.last)q+='&updated_at=gt.'+encodeURIComponent(cfg.last);
    const r=await fetch(q,{headers:H});if(!r.ok)throw new Error('pull '+r.status);
    const rows=await r.json();let changed=false;
    for(const row of rows){
      const loc=all.find(t=>t.id===row.id);
      if(!loc||(row.updated_at>(loc.updatedAt||''))){
        const t={...(row.data||{}),id:row.id,updatedAt:row.updated_at,deleted:!!row.deleted};
        if(loc)Object.assign(loc,t);else all.push(t);changed=true;
      }
      if(row.updated_at>(cfg.last||''))cfg.last=row.updated_at;
    }
    lsSet(LSC,cfg);
    if(changed){persist();refresh();render()}
    const d=new Date();syncLabel('Sincronizado '+pad(d.getHours())+':'+pad(d.getMinutes()),1);
  }catch(e){syncLabel('Sin conexión, reintentaré')}
  finally{syncing=false;if(again){again=false;setTimeout(sync,500)}}
}

// ---------- render ----------
function render(){renderHead();renderMonth();renderDay();renderPend();renderAlerts();renderLists()}
function renderHead(){
  $('#todayTxt').textContent='Hoy es '+longDate(today);
  const td=tasks.filter(t=>t.date===today&&t.type!=='event');const done=td.filter(t=>t.done).length;const left=td.length-done;
  $('#tideNum').textContent=done+'/'+td.length;
  $('#wave').style.transform='translateY('+(84-(td.length?done/td.length:0)*80)+'px)';
  $('#tideBig').textContent=td.length?(left?'Te quedan '+left:'¡Día completado!'):'Hoy sin tareas';
  $('#tideSub').textContent=td.length?(left?(left===1?'tarea para hoy':'tareas para hoy'):'Todo hecho, a descansar'):'Disfruta del hueco libre';
}
function renderMonth(){
  $('#mTitle').textContent=MONTHS[view.getMonth()]+' '+view.getFullYear();
  const off=(view.getDay()+6)%7;const start=new Date(view);start.setDate(1-off);
  let h='';
  for(let i=0;i<42;i++){
    const d=new Date(start);d.setDate(start.getDate()+i);const s=ymd(d);
    if(i===35&&d.getMonth()!==view.getMonth())break;
    const ts=tasks.filter(t=>t.date===s);const dl=tasks.some(t=>t.type!=='event'&&t.deadline===s&&!t.done);
    const cls=['day',FEST.has(s)?'fest':'',d.getMonth()!==view.getMonth()?'out':'',s===today?'today':'',s===sel?'sel':''].join(' ');
    h+='<button class="'+cls+'" data-d="'+s+'" aria-label="'+esc(longDate(s))+', '+ts.length+' tareas"><span class="n">'+d.getDate()+'</span><span class="dots">'+
      ts.slice(0,6).map(t=>'<i class="dot'+(t.type==='event'?' ev':t.done?' done':'')+'" style="background:'+esc(col(t.cat))+'"></i>').join('')+'</span>'+(dl?'<span class="dl"></span>':'')+'</button>';
  }
  $('#days').innerHTML=h;
}
function eventRow(t){
  const time=t.start?(t.start+(t.mins?'–'+fromMin(toMin(t.start)+Number(t.mins)):'')):'Todo el día';
  return '<li class="row event"><span class="t">'+esc(time)+'</span><span class="evsq"><i style="background:'+esc(col(t.cat))+'"></i></span>'+
    '<button class="edit x" data-ed="'+esc(t.id)+'"><b>'+esc(t.title)+'</b><small>'+esc(catName(t.cat)+' · evento fijo')+'</small></button></li>';
}
function taskRow(t,showDate,lead){
  const meta=[];
  if(showDate&&t.date)meta.push('hacer: '+shortDate(t.date)+(t.start?' '+t.start:''));
  if(t.mins)meta.push(dur(t.mins));
  if(t.deadline)meta.push('límite: '+shortDate(t.deadline));
  const time=lead||(t.start?(t.start+(t.mins?'–'+fromMin(toMin(t.start)+Number(t.mins)):'')):'Sin hora');
  return '<li class="row'+(t.done?' isdone':'')+'">'+(showDate&&!lead?'':'<span class="t"'+(lead?' style="color:var(--coral)"':'')+'>'+esc(time)+'</span>')+
    '<button class="chk'+(t.done?' on':'')+'" style="--c:'+esc(col(t.cat))+'" data-tog="'+esc(t.id)+'" aria-label="Marcar hecha"></button>'+
    '<button class="edit x" data-ed="'+esc(t.id)+'"><b>'+esc(t.title)+'</b><small>'+esc(catName(t.cat)+(meta.length?' · '+meta.join(' · '):''))+'</small></button></li>';
}
function renderDay(){
  $('#dTitle').textContent=(sel===today?'Hoy, '+longDate(sel).split(' ').slice(1).join(' '):longDate(sel))+(FEST.has(sel)?' · festivo':'');
  $('#festBtn').textContent=FEST.has(sel)?'Quitar festivo':'Festivo';$('#festBtn').classList.toggle('on',FEST.has(sel));
  const dayT=tasks.filter(t=>t.date===sel);
  // si una tarea ocupa ese hueco (p. ej. auditorías 8-20), la rutina fija de ese rato se oculta
  const covered=f=>dayT.some(t=>t.start&&t.mins&&toMin(f[0])>=toMin(t.start)&&toMin(f[0])<toMin(t.start)+Number(t.mins));
  const items=[...(FIXED[parse(sel).getDay()]||[]).filter(f=>!covered(f)).map(f=>({fixed:1,start:f[0],end:f[1],title:f[2]})),...dayT];
  items.sort((a,b)=>(a.start||'00:00').localeCompare(b.start||'00:00'));
  let h=items.map(it=>it.fixed?'<li class="row fixed"><span class="t">'+esc(it.start+(it.end?'–'+it.end:''))+'</span><span class="ghost"><i class="dot" style="background:var(--fijo)"></i></span><span class="x"><b>'+esc(it.title)+'</b></span></li>':it.type==='event'?eventRow(it):taskRow(it,false)).join('');
  h+=tasks.filter(t=>t.type!=='event'&&t.deadline===sel&&t.date!==sel&&!t.done).map(t=>taskRow(t,true,'Vence hoy')).join('');
  $('#dayList').innerHTML=h||'<li class="empty">Nada este día.</li>';
}
function renderPend(){
  const p=tasks.filter(t=>!t.done&&t.type!=='event').sort((a,b)=>((a.deadline||'9999')+(a.date||'')).localeCompare((b.deadline||'9999')+(b.date||'')));
  const g={late:[],soon:[],later:[],none:[]};
  p.forEach(t=>{if(!t.deadline){(t.date&&t.date<today?g.late:g.none).push(t);return}const d=diff(today,t.deadline);(d<0?g.late:d<=2?g.soon:g.later).push(t)});
  const sec=(k,title,hot)=>g[k].length?'<h4'+(hot?' class="hot"':'')+'>'+title+'</h4><ul>'+g[k].map(t=>taskRow(t,true)).join('')+'</ul>':'';
  $('#pendList').innerHTML=(sec('late','Se te ha pasado la fecha',1)+sec('soon','Vencen en 2 días o menos',1)+sec('later','Más adelante')+sec('none','Sin fecha límite'))||'<p class="empty">No tienes nada pendiente.</p>';
  $('#tabPend').textContent='Pendientes'+(p.length?' ('+p.length+')':'');
}
function renderAlerts(){
  const a=tasks.filter(t=>!t.done&&t.type!=='event'&&t.deadline&&diff(today,t.deadline)<=2).sort((x,y)=>x.deadline.localeCompare(y.deadline));
  $('#alerts').innerHTML=a.slice(0,3).map(t=>{const d=diff(today,t.deadline);const w=d<0?'Vencida':d===0?'Vence hoy':d===1?'Vence mañana':'Vence en 2 días';
    return '<button class="alert" data-ed="'+esc(t.id)+'"><i>'+w+'</i><span>'+esc(t.title)+'</span></button>'}).join('')+(a.length>3?'<p class="empty" style="padding:0 4px">y '+(a.length-3)+' más en Pendientes</p>':'');
}

// ---------- entender el mensaje ----------
const MON={enero:0,febrero:1,marzo:2,abril:3,mayo:4,junio:5,julio:6,agosto:7,septiembre:8,setiembre:8,octubre:9,noviembre:10,diciembre:11};
const WD={domingo:0,lunes:1,martes:2,miercoles:3,jueves:4,viernes:5,sabado:6};
const NUM={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
const fold=t=>[...t].map(c=>c.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()||c).map(c=>c.length===1?c:c[0]).join('');
const DL_BEFORE=/(antes del?|antes de la|para el|para la|hasta el|limite( es)?( el)?|fecha limite( es)?( el)?|entrega\w*( es)?( el)?|vence( el)?|deadline)\s*$/;

function nextDow(dow,from,forceNext){const d=parse(from);let n=(dow-d.getDay()+7)%7;if(n===0&&forceNext)n=7;if(forceNext==='week'){if(n<=0)n+=7;const mon=(8-d.getDay())%7||7;if(n<mon)n+=7}d.setDate(d.getDate()+n);return ymd(d)}
function parseOne(raw){
  const s=fold(raw);const cut=new Array(s.length).fill(false);
  const take=(m,i0)=>{for(let i=m.index+(i0||0);i<m.index+m[0].length;i++)cut[i]=true};
  const found=[];
  const addDate=(m,date)=>{const lead=(m[0].match(/^(el|del|al|dia|este|esta)\s+/)||[''])[0];const upto=m.index+lead.length;
    const pre=s.slice(Math.max(0,m.index-28),upto).match(DL_BEFORE);
    found.push({date,dl:!!pre,i:m.index});take(m);
    if(pre){for(let i=upto-pre[0].length;i<m.index;i++)cut[i]=true}};
  let m;
  const R=(re,fn)=>{re.lastIndex=0;while((m=re.exec(s))){if(cut[m.index])continue;fn(m)}};
  R(/\bpasado manana\b/g,m=>addDate(m,addDays(today,2)));
  R(/\bmanana\b/g,m=>{if(/(la|por la|de la)\s$/.test(s.slice(Math.max(0,m.index-7),m.index)))return;addDate(m,addDays(today,1))});
  R(/\bhoy\b/g,m=>addDate(m,today));
  R(/\bdentro de (\d+|un|una|dos|tres|cuatro|cinco|seis|siete) (dias?|semanas?)\b/g,m=>{const n=NUM[m[1]]||+m[1];addDate(m,addDays(today,m[2].startsWith('semana')?n*7:n))});
  R(/\b(?:(?:el|este|esta|del|al)\s+)?(?:(proximo)\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(\s+(?:que viene|proximo|de la semana que viene))?\b/g,m=>{
    const nx=m[1]||m[3];const d=nextDow(WD[m[2]],today,nx?'week':false);
    addDate(m,d)});
  R(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/g,m=>{
    const t=parse(today);let d=new Date(t.getFullYear(),MON[m[2]],+m[1]);if(ymd(d)<today)d=new Date(t.getFullYear()+1,MON[m[2]],+m[1]);addDate(m,ymd(d))});
  R(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g,m=>{const t=parse(today);let y=m[3]?(+m[3]<100?2000+ +m[3]:+m[3]):t.getFullYear();let d=new Date(y,+m[2]-1,+m[1]);if(!m[3]&&ymd(d)<today)d=new Date(y+1,+m[2]-1,+m[1]);addDate(m,ymd(d))});
  R(/\b(?:el|del|dia|al)\s+(?:dia\s+)?(\d{1,2})\b(?!\s*(?:h\b|horas?|min|:))/g,m=>{const t=parse(today);let d=new Date(t.getFullYear(),t.getMonth(),+m[1]);if(ymd(d)<today)d=new Date(t.getFullYear(),t.getMonth()+1,+m[1]);addDate(m,ymd(d))});
  R(/\b(?:el\s+)?fin de semana(\s+que viene)?\b/g,m=>addDate(m,nextDow(6,today,m[1]?'week':false)));
  R(/\b(?:la\s+)?semana que viene\b/g,m=>addDate(m,nextDow(1,today,true)));
  // hora
  let start='';
  let rangeMins=0;
  R(/\b(?:de|desde)\s+(?:las?\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(?:h\s*)?(?:a|hasta)\s+(?:las?\s+)?(\d{1,2})(?:[:.](\d{2}))?(?:\s*h\b)?(?:\s+de\s+la\s+(manana|tarde|noche))?/g,m=>{
    if(start)return;let h1=+m[1],m1=+(m[2]||0),h2=+m[3],m2=+(m[4]||0);
    if(m[5]&&m[5]!=='manana'){if(h2<12)h2+=12;if(h1<12&&h1+12<=h2)h1+=12}
    if(h1>=1&&h1<=7&&h2<=12)h1+=12;if(h2<=h1&&h2<12)h2+=12;if(h1>23||h2>24)return;
    start=pad(h1)+':'+pad(m1);rangeMins=(h2*60+m2)-(h1*60+m1);take(m)});
  R(/\b(?:a las?|sobre las?|desde las?|de)\s+(\d{1,2})(?:[:.h](\d{2})|\s+y\s+(media|cuarto)|\s+menos\s+cuarto)?(?:\s*h\b)?(?:\s+de\s+la\s+(manana|tarde|noche)|\s+(?:por|en)\s+la\s+(manana|tarde|noche))?/g,m=>{
    if(start)return;if(/^de\s/.test(m[0])&&!m[2]&&!m[4]&&!m[5])return;
    let h=+m[1],mi=m[2]?+m[2]:m[3]==='media'?30:m[3]==='cuarto'?15:0;if(/menos cuarto/.test(m[0])){h-=1;mi=45}
    const p=m[4]||m[5];if((p==='tarde'||p==='noche')&&h<12)h+=12;else if(!p&&h>=1&&h<=7)h+=12;
    if(h>23)return;start=pad(h)+':'+pad(mi);take(m)});
  R(/\b(\d{1,2}):(\d{2})\b/g,m=>{if(start)return;start=pad(+m[1])+':'+m[2];take(m)});
  // duración
  let mins=rangeMins;
  R(/\b(?:(?:me )?(?:llevara|tardare|tardo|durara|dura|en)\s+)?(?:(?:mas o menos|unas?|unos|aprox\w*)\s+)?(\d+(?:[.,]\d+)?|un|una|dos|tres|cuatro|cinco|seis)\s*(?:h|hrs?|horas?)\b(?:\s*y\s*(media|cuarto|\d+\s*(?:min\w*)?))?/g,m=>{
    if(mins)return;let h=NUM[m[1]]||parseFloat(m[1].replace(',','.'));let x=h*60;if(m[2])x+=m[2]==='media'?30:m[2]==='cuarto'?15:parseInt(m[2]);mins=Math.round(x);take(m)});
  R(/\b(?:(?:me )?(?:llevara|tardare|durara|dura|en)\s+)?(?:(?:mas o menos|unas?|unos)\s+)?hora y media\b/g,m=>{if(mins)return;mins=90;take(m)});
  R(/\b(?:(?:me )?(?:llevara|tardare|durara|dura|en)\s+)?(?:(?:mas o menos|unos)\s+)?media hora\b/g,m=>{if(mins)return;mins=30;take(m)});
  R(/\b(?:(?:me )?(?:llevara|tardare|durara|dura|en)\s+)?(?:(?:mas o menos|unos)\s+)?(\d+)\s*(?:min|mins|minutos?)\b/g,m=>{if(mins)return;mins=+m[1];take(m)});
  R(/\b(\d+)h(\d{2})\b/g,m=>{if(mins)return;mins=+m[1]*60+ +m[2];take(m)});
  // categoría
  let cat=/descargo/.test(s)?'descargo':/dillo|inmobiliaria|martina|blanca|reel|grabar|grabacion|edicion/.test(s)?'dillo':/leinn|team|equipo|proyecto|asesor|lab\b|mondragon|training|informe|entrega|trabajo|moodle|test|clase|universidad|uni\b/.test(s)?'leinn':'personal';
  for(const c of CATS){const n=fold(c.name).trim();if(n.length>2&&new RegExp('\\b'+n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b').test(s)){cat=c.id;break}}
  if(!hasCat(cat))cat=hasCat('personal')?'personal':(CATS[0]?.id||'');
  // fechas: límite vs. día de hacerla
  const dls=found.filter(f=>f.dl).sort((a,b)=>a.date.localeCompare(b.date));const dos=found.filter(f=>!f.dl);
  let deadline=dls[0]?.date||'';let date=dos[0]?.date||'';
  if(cat==='descargo'&&!date&&deadline){date=deadline;deadline=''}
  // título
  let title=[...raw].filter((c,i)=>!cut[i]).join('');
  title=title.replace(/\b(y |pero )?(la )?(fecha l[ií]mite|l[ií]mite)( es| ser[aá])?\b/gi,' ')
    .replace(/^\s*(oye|vale|bueno|hola)[, ]+/i,'').replace(/^\s*(tengo que|tendr[eé] que|hay que|debo|necesito|quiero|recu[eé]rdame|ap[uú]ntame|apunta|a[nñ]ade|pon(me)?|nueva tarea:?)\s+/i,'')
    .replace(/\b((por|de|en) la (ma[nñ]ana|tarde|noche))\b/gi,' ').replace(/\b(quiero hacerl[oa]|hacerl[oa]|me llevar[aá]|tardar[eé]|m[aá]s o menos|aproximadamente|aprox\.?)\b/gi,' ')
    .replace(/\s+([,.;:])/g,'$1').replace(/\s{2,}/g,' ').trim()
    .replace(/^[,.;:\s-]+|[,.;:\s-]+$/g,'').replace(/(\s+(y|el|la|de|del|para|a|en|que|me|lo|los|las|antes|hasta|por))+$/i,'').trim();
  if(!title)title=raw.trim();
  title=title.charAt(0).toUpperCase()+title.slice(1);
  const event=!!date&&!deadline&&/\b(cita|reunion|clase|examen|auditoria|auditorias|evento|quedada|medico|dentista|cumple|cumpleanos|boda|cena|comida|viaje|vuelo|tren|concierto|partido|entrevista|evento fijo|fijo)\b/.test(s);
  return {title:title.slice(0,140),cat,date,start,mins,deadline,given:!!mins,event,exact:!!rangeMins};
}

// ---------- colocar en el calendario ----------
function busy(date,ignore){
  const out=[];
  for(const t of tasks)if(t.date===date&&t.start&&!ignore?.has(t.id))out.push([toMin(t.start),toMin(t.start)+(Number(t.mins)||60)]);
  return out;
}
const load=(date,extra)=>tasks.filter(t=>t.date===date&&t.type!=='event').reduce((a,t)=>a+(Number(t.mins)||0),0)+(extra[date]||0);
function findSlot(mins,cat,from,until,extra,pending){
  // pending: bloques ya decididos en este mensaje [{date,s,e}]
  for(let i=0;i<=45;i++){
    const date=addDays(from,i);if(until&&date>until)break;
    const dow=parse(date).getDay();
    if(FEST.has(date))continue;
    if(load(date,extra)+mins>DAY_CAP)continue;
    const b=busy(date).concat(pending.filter(p=>p.date===date).map(p=>[p.s,p.e]));
    for(const w of WIN[dow]){
      if(w[2]&&w[2]!==cat)continue;
      let s=toMin(w[0]);const e=toMin(w[1]);
      if(date===today)s=Math.max(s,Math.ceil((nowMin()+30)/15)*15);
      while(s+mins<=e){
        const clash=b.find(x=>s<x[1]+GAP&&s+mins+GAP>x[0]);
        if(!clash)return{date,start:fromMin(s),s,e:s+mins};
        s=Math.ceil((clash[1]+GAP)/15)*15;
      }
    }
  }
  return null;
}
const margin=m=>Math.ceil(m*1.2/5)*5;
function plan(p){
  const out=[];const extra={};const pend=[];
  const place=(title,cat,mins,from,until,deadline,fixedDate)=>{
    const parts=Math.ceil(mins/MAX_BLOCK);const each=Math.ceil(mins/parts/5)*5;
    for(let k=1;k<=parts;k++){
      const t2=parts>1?title+' ('+k+'/'+parts+')':title;
      let slot=null;
      if(fixedDate)slot=findSlot(each,cat,fixedDate,fixedDate,extra,pend);
      if(!slot&&!fixedDate)slot=findSlot(each,cat,from,until,extra,pend)||(until?findSlot(each,cat,from,null,extra,pend):null);
      const t={title:t2,cat,mins:each,deadline,date:slot?.date||fixedDate||'',start:slot?.start||''};
      if(slot){pend.push(slot);extra[slot.date]=(extra[slot.date]||0)+each;from=slot.date}
      out.push(t);
    }
  };
  const start0=p.from&&p.from>today?p.from:today;
  if(p.cat==='descargo'&&p.date){
    const D=p.date;const name=p.title.replace(/^descargo( de| del)?\s*/i,'').trim()||'módulo';const nm=name.charAt(0).toUpperCase()+name.slice(1);
    out.push({title:'Descargo: '+nm,cat:'descargo',date:D,start:p.start,mins:p.start?60:0,deadline:''});
    const study=p.given?margin(p.mins):240;
    place('Estudiar Moodle: '+nm,'descargo',study,start0,addDays(D,-3),addDays(D,-3));
    place('Tests de Moodle: '+nm,'descargo',60,start0,addDays(D,-3),addDays(D,-2));
    let r=findSlot(60,'descargo',addDays(D,-1),addDays(D,-1),extra,pend);
    if(!r&&parse(addDays(D,-1)).getDay()===4)r={date:addDays(D,-1),start:'19:15'};
    out.push({title:'Repaso: '+nm,cat:'descargo',date:addDays(D,-1),start:r?.start||'',mins:60,deadline:addDays(D,-1)});
    return out.filter(t=>!t.date||t.date>=today||t.title.startsWith('Descargo'));
  }
  const mins=p.exact?p.mins:p.given?margin(p.mins):60;
  const isMeeting=/reuni|asesor|cita|quedada|llamada/i.test(p.title);
  if(p.event&&p.date){out.push({type:'event',title:p.title,cat:p.cat,date:p.date,start:p.start,mins:p.given?p.mins:(p.start?60:0),deadline:''});return out}
  if(p.date&&p.start){out.push({title:p.title,cat:p.cat,date:p.date,start:p.start,mins:p.given?(isMeeting?p.mins:mins):(isMeeting?30:mins),deadline:p.deadline});return out}
  if(p.date){place(p.title,p.cat,mins,p.date,p.date,p.deadline,p.date);return out}
  const until=p.deadline?addDays(p.deadline,-1)>=today?addDays(p.deadline,-1):p.deadline:addDays(today,7);
  place(p.title,p.cat,mins,start0,until,p.deadline);
  return out;
}

// ---------- chat ----------
const msg=$('#msg');
msg.addEventListener('input',()=>{msg.style.height='auto';msg.style.height=Math.min(msg.scrollHeight,120)+'px'});
msg.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&innerWidth>700){e.preventDefault();send()}});
$('#send').onclick=()=>send();
function bubble(html){const b=$('#bubble');b.innerHTML=html;b.classList.toggle('show',!!html)}
function send(){
  const text=msg.value.trim();if(!text)return;
  msg.value='';msg.style.height='auto';
  const pieces=text.split(/\n+|;\s*|\.\s+(?=[A-ZÁÉÍÓÚÑa-z])/).map(x=>x.trim()).filter(x=>x.length>2);
  lastAdded=[];const lines=[];
  for(const pc of pieces){
    const p=parseOne(pc);const list=plan(p);
    for(const x of list){const t={id:newId(),done:false,created:Date.now(),...x};lastAdded.push(t.id);put(t);
      lines.push('<li><i class="dot" style="background:'+esc(col(t.cat))+'"></i><span>'+esc(t.title)+' · '+esc(t.date?shortDate(t.date)+(t.start?' '+t.start:''):'sin día')+(t.mins?' · '+esc(dur(t.mins)):'')+(t.deadline?' · límite '+esc(shortDate(t.deadline)):'')+'</span></li>')}
  }
  const added=tasks.filter(t=>lastAdded.includes(t.id));
  const tot=added.reduce((a,t)=>a+(Number(t.mins)||0),0);
  const noslot=added.some(t=>!t.start&&t.cat!=='descargo');
  bubble('<p>'+(added.length===1?'Añadida':'Añadidas '+added.length+' tareas')+(tot?', '+esc(dur(tot))+' en total (con 20 % de margen)':'')+'.'+(noslot?' No encontré hueco libre para alguna: ponle hora tú.':'')+' Toca una tarea para cambiarla.</p><ul>'+lines.join('')+'</ul><div class="acts"><button id="undo">Deshacer</button><button id="okb">Vale</button></div>');
  if(added[0]?.date){sel=added[0].date;const d=parse(sel);view=new Date(d.getFullYear(),d.getMonth(),1);render()}
}
$('#bubble').addEventListener('click',e=>{
  if(e.target.id==='okb')bubble('');
  if(e.target.id==='undo'){lastAdded.forEach(del);lastAdded=[];bubble('<p>Deshecho.</p><div class="acts"><button id="okb">Vale</button></div>')}
});

// micro: en ordenador (Chrome/Edge) usa el reconocimiento de voz del navegador; en iPhone, el micro del teclado
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const standaloneIOS=/iPhone|iPad/.test(navigator.userAgent);
if(SR&&!standaloneIOS){
  const mic=$('#mic');mic.hidden=false;let rec=null,base='';
  mic.onclick=()=>{
    if(rec){rec.stop();return}
    rec=new SR();rec.lang='es-ES';rec.interimResults=true;rec.continuous=true;base=msg.value?msg.value.trim()+' ':'';
    rec.onresult=e=>{let fin='',tmp='';for(const r of e.results){(r.isFinal?fin+=r[0].transcript:tmp+=r[0].transcript)}msg.value=base+fin+tmp};
    rec.onend=()=>{rec=null;mic.classList.remove('rec')};rec.onerror=()=>{};
    try{rec.start();mic.classList.add('rec')}catch(e){rec=null}
  };
}

// ---------- eventos ----------
document.addEventListener('click',e=>{
  const d=e.target.closest('[data-d]');if(d){sel=d.dataset.d;render();if(innerWidth<=860)$('.daycard').scrollIntoView({behavior:'smooth',block:'start'});return}
  const tg=e.target.closest('[data-tog]');if(tg){const t=tasks.find(x=>x.id===tg.dataset.tog);if(t)put({...t,done:!t.done});return}
  const ed=e.target.closest('[data-ed]');if(ed){openForm(tasks.find(x=>x.id===ed.dataset.ed));return}
});
$('#prev').onclick=()=>{view.setMonth(view.getMonth()-1);renderMonth()};
$('#next').onclick=()=>{view.setMonth(view.getMonth()+1);renderMonth()};
$('#todayBtn').onclick=()=>{view=new Date();view.setDate(1);sel=today;render()};
const setTab=t=>{$('#grid').dataset.tab=t;$('#tabMes').setAttribute('aria-selected',t==='mes');$('#tabPend').setAttribute('aria-selected',t==='pend');$('#tabList').setAttribute('aria-selected',t==='list')};
$('#tabMes').onclick=()=>setTab('mes');$('#tabPend').onclick=()=>setTab('pend');$('#tabList').onclick=()=>setTab('list');

// ---------- listas (to-do sin fecha) ----------
function saveLists(lists){const cur=all.find(t=>t.id==='__lists')||{id:'__lists'};put({...cur,lists,deleted:false})}
function renderLists(){
  if(!LISTS.length){LISTS=[];}
  if(!LISTS.find(l=>l.id===curList))curList=LISTS[0]?.id||null;
  const L=LISTS.find(l=>l.id===curList);
  $('#lChips').innerHTML=LISTS.map(l=>'<button class="chip'+(l.id===curList?' on':'')+'" data-li="'+esc(l.id)+'">'+esc(l.name)+'</button>').join('')+'<button class="chip" id="lNew">+ Nueva lista</button>';
  if(!L){$('#lItems').innerHTML='<li class="empty">Crea una lista, por ejemplo "Navidad", y apunta lo que tienes que hacer sin ponerle fecha.</li>';$('#lAdd').hidden=true;$('#lDel').hidden=true;$('#lCount').textContent='';return}
  $('#lAdd').hidden=false;$('#lDel').hidden=false;
  const its=L.items||[];const done=its.filter(i=>i.done).length;
  $('#lCount').textContent=its.length?done+' de '+its.length:'';
  const ord=[...its.filter(i=>!i.done),...its.filter(i=>i.done)];
  $('#lItems').innerHTML=ord.map(i=>'<li class="row'+(i.done?' isdone':'')+'"><button class="chk'+(i.done?' on':'')+'" data-lt="'+esc(i.id)+'" aria-label="Marcar hecho"></button><span class="x"><b>'+esc(i.text)+'</b></span><button class="rmx" data-lr="'+esc(i.id)+'" aria-label="Quitar">×</button></li>').join('')||'<li class="empty">Lista vacía. Añade la primera cosa abajo.</li>';
}
const lid=()=>'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
const editList=fn=>{const lists=LISTS.map(l=>({...l,items:[...(l.items||[])]}));fn(lists);saveLists(lists)};
$('.listcard').addEventListener('click',e=>{
  const c=e.target.closest('[data-li]');if(c){curList=c.dataset.li;renderLists();return}
  if(e.target.id==='lNew'){openListName();return}
  const t=e.target.closest('[data-lt]');if(t){editList(ls=>{const L=ls.find(l=>l.id===curList);const i=L.items.find(x=>x.id===t.dataset.lt);if(i)Object.assign(i,{done:!i.done})});return}
  const r=e.target.closest('[data-lr]');if(r){editList(ls=>{const L=ls.find(l=>l.id===curList);L.items=L.items.filter(x=>x.id!==r.dataset.lr)});return}
});
$('#lAdd').onsubmit=e=>{e.preventDefault();const v=$('#lText').value.trim();if(!v||!curList)return;$('#lText').value='';
  editList(ls=>{const L=ls.find(l=>l.id===curList);L.items.push({id:lid(),text:v.slice(0,200),done:false})})};
let delArmed=false;
$('#lDel').onclick=()=>{if(!delArmed){delArmed=true;$('#lDel').textContent='Pulsa otra vez para borrarla';setTimeout(()=>{delArmed=false;$('#lDel').textContent='Borrar esta lista'},3000);return}
  delArmed=false;$('#lDel').textContent='Borrar esta lista';editList(ls=>{const i=ls.findIndex(l=>l.id===curList);if(i>=0)ls.splice(i,1)});curList=null};
function openListName(){
  $('#lChips').insertAdjacentHTML('beforeend','<form id="lNameF" class="ladd" style="width:100%;margin:0"><input id="lName" placeholder="Nombre de la lista (ej: Navidad)" maxlength="40" autocomplete="off"><button class="add" type="submit">Crear</button></form>');
  $('#lNew').remove();$('#lName').focus();
  $('#lNameF').onsubmit=e=>{e.preventDefault();const n=$('#lName').value.trim();if(!n){renderLists();return}const id=lid();curList=id;editList(ls=>ls.push({id,name:n,items:[]}))};
}

let editing=null;
let ftype='task';
function setType(ty){ftype=ty;document.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ty===ty));
  const ev=ty==='event';$('#evRow').hidden=!ev;$('#taskRow').hidden=ev;$('#lDate').textContent=ev?'Día':'Día para hacerla';$('#lStart').textContent=ev?'Desde':'Hora';
  $('#fTitle').textContent=editing?(ev?'Editar evento':'Editar tarea'):(ev?'Nuevo evento fijo':'Nueva tarea')}
document.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>setType(b.dataset.ty));
function openForm(t){
  editing=t||null;
  $('#fName').value=t?.title||'';$('#fCat').value=t&&hasCat(t.cat)?t.cat:(CATS[0]?.id||'');$('#fDate').value=t?t.date||'':sel;
  $('#fStart').value=t?.start||'';{const m=Number(t?.mins)||0;const h=m&&m%60===0||m>=120;$('#fUnit').value=m&&!h?'min':'h';$('#fMins').value=m?(h?+(m/60).toFixed(2):m):''}$('#fDead').value=t?.deadline||'';
  $('#fEnd').value=t?.start&&t?.mins?fromMin(toMin(t.start)+Number(t.mins)):'';
  setType(t?.type==='event'?'event':'task');
  $('#fDel').style.visibility=t?'visible':'hidden';
  $('#sheet').classList.add('show');
}
const closeAll=()=>{$('#sheet').classList.remove('show');$('#sset').classList.remove('show')};
$('#addBtn').onclick=()=>openForm(null);
$('#festBtn').onclick=()=>{const cur=all.find(t=>t.id==='__fest')||{id:'__fest'};const d=new Set(FEST);d.has(sel)?d.delete(sel):d.add(sel);put({...cur,dates:[...d].sort(),deleted:false})};
$('#fCancel').onclick=closeAll;$('#sCancel').onclick=closeAll;
$('#sheet').onclick=e=>{if(e.target.id==='sheet')closeAll()};
$('#sset').onclick=e=>{if(e.target.id==='sset')closeAll()};
$('#fDel').onclick=()=>{if(editing)del(editing.id);closeAll()};
$('#form').onsubmit=e=>{e.preventDefault();
  const raw=parseFloat(String($('#fMins').value).replace(',','.'))||0;const mins=Math.round($('#fUnit').value==='h'?raw*60:raw);
  const t={...(editing||{id:newId(),done:false,created:Date.now()}),title:$('#fName').value.trim(),cat:$('#fCat').value,date:$('#fDate').value||'',start:$('#fStart').value||'',mins,deadline:$('#fDead').value||''};
  if(!t.title)return;
  if(ftype==='event'){
    const st=t.start,en=$('#fEnd').value;let m=st&&en?toMin(en)-toMin(st):0;if(m<0)m+=1440;
    put({...t,type:'event',mins:m,deadline:'',done:false});closeAll();return;
  }
  delete t.type;
  if(!editing&&mins>MAX_BLOCK&&!t.start){
    // tarea larga: la reparto en bloques de 2 h antes de la fecha límite
    const list=plan({title:t.title,cat:t.cat,date:'',start:'',mins,deadline:t.deadline,exact:true,from:t.date});
    lastAdded=[];const lines=[];
    for(const x of list){const n={id:newId(),done:false,created:Date.now(),...x};lastAdded.push(n.id);put(n);
      lines.push('<li><i class="dot" style="background:'+esc(col(n.cat))+'"></i><span>'+esc(n.title)+' · '+esc(n.date?shortDate(n.date)+(n.start?' '+n.start:''):'sin día')+' · '+esc(dur(n.mins))+'</span></li>')}
    closeAll();
    bubble('<p>Es larga, así que la he repartido en '+list.length+' bloques de máximo 2 h'+(t.deadline?' antes de la fecha límite':'')+'. Toca uno para moverlo.</p><ul>'+lines.join('')+'</ul><div class="acts"><button id="undo">Deshacer</button><button id="okb">Vale</button></div>');
    return;
  }
  put(t);closeAll();
};
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAll()});

// ---------- categorías ----------
const catRow=c=>'<div class="crow" data-id="'+esc(c.id)+'"><input type="color" value="'+esc(c.color)+'" aria-label="Color"><input type="text" value="'+esc(c.name)+'" placeholder="Nombre" maxlength="30"><button type="button" class="rm">Borrar</button></div>';
$('#catBtn').onclick=()=>{$('#catList').innerHTML=CATS.map(catRow).join('');$('#scat').classList.add('show')};
$('#catAdd').onclick=()=>{const p=['#f2c94c','#56ccf2','#eb8fd0','#9bd27c','#f2994a','#b39ddb'];$('#catList').insertAdjacentHTML('beforeend',catRow({id:'c'+Date.now().toString(36),name:'',color:p[CATS.length%p.length]}));$('#catList').lastElementChild.querySelector('input[type=text]').focus()};
$('#catList').addEventListener('click',e=>{if(e.target.classList.contains('rm'))e.target.closest('.crow').remove()});
$('#catCancel').onclick=()=>$('#scat').classList.remove('show');
$('#scat').onclick=e=>{if(e.target.id==='scat')$('#scat').classList.remove('show')};
$('#catForm').onsubmit=e=>{e.preventDefault();
  const list=[...$('#catList').querySelectorAll('.crow')].map(r=>({id:r.dataset.id,name:r.querySelector('input[type=text]').value.trim(),color:r.querySelector('input[type=color]').value})).filter(c=>c.name);
  const cur=all.find(t=>t.id==='__cats')||{id:'__cats'};
  put({...cur,cats:list,deleted:false});$('#scat').classList.remove('show');
};

$('#syncBtn').onclick=()=>{
  $('#sUrl').value=cfg.url||DEF_URL;$('#sKey').value=cfg.key||DEF_KEY;$('#sMail').value=cfg.email||'';$('#sPass').value='';
  $('#sMsg').textContent=cfg.refresh?'Conectada como '+cfg.email+'.':'';$('#sOut').style.visibility=cfg.refresh?'visible':'hidden';
  $('#sset').classList.add('show');
};
$('#setForm').onsubmit=async e=>{e.preventDefault();$('#sMsg').textContent='Conectando…';
  try{await login($('#sUrl').value,$('#sKey').value,$('#sMail').value,$('#sPass').value);$('#sMsg').textContent='¡Conectada! Tus tareas se sincronizan.';await sync();setTimeout(closeAll,900)}
  catch(err){$('#sMsg').textContent='No he podido conectar: '+err.message}};
$('#sOut').onclick=()=>{cfg={};lsSet(LSC,cfg);syncLabel('Sincronizar');closeAll()};

// ---------- arranque ----------
refresh();render();sync();
setInterval(()=>{const n=ymd(new Date());if(n!==today){today=n;render()}},60000);
setInterval(sync,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){today=ymd(new Date());render();sync()}});
window.__marea={parseOne,plan,setToday:d=>{today=d}};
}
