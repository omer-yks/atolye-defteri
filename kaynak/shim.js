/* Atölye Defteri — bağımsız uygulama katmanı.
 * Uygulama Claude içinde window.claude.use(...) ile veri deposu, kullanıcı, yapay zekâ, indirme
 * ve bağlayıcılara ulaşıyordu. Burada aynı arayüz Supabase (veri + giriş), Gemini (yapay zekâ)
 * ve tarayıcının kendisiyle sağlanır; uygulamanın geri kalanı değişmeden çalışır. */
(function(){
'use strict';
const SB_URL='https://cqfplrjpgmwougakadqv.supabase.co', SB_KEY='sb_publishable_8Brw-_LO8wNc3fpSPUduQQ_GrkPR13c';
const AI_MODELS=['gemini-3.6-flash','gemini-3.5-flash','gemini-3.5-flash-lite'];
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){return null}};
const sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'atolye-auth'}});
window.ATL={sb};
let USER=null,READY=null;
/* ---------- Giriş ---------- */
const css=`#atlLogin{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:var(--bg,#EDF1F7);padding:16px;font-family:var(--f-body,system-ui)}
#atlLogin .c{width:min(380px,100%);background:var(--surface,#fff);border-radius:22px;padding:28px 24px;box-shadow:0 24px 60px rgba(10,20,40,.14);display:grid;gap:14px;animation:atlIn .45s cubic-bezier(.2,.9,.3,1)}
@keyframes atlIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
#atlLogin .bm{width:46px;height:46px;border-radius:14px;background:var(--accent,#4B3CF0);color:#fff;display:grid;place-items:center}
#atlLogin h1{margin:0;font-family:var(--f-display,system-ui);font-size:1.5rem;font-weight:600;color:var(--ink,#17191F)}
#atlLogin p{margin:0;color:var(--mute,#7A8395);font-size:.9rem}
#atlLogin label{display:grid;gap:5px;font-size:.8rem;font-weight:600;color:var(--mute,#7A8395)}
#atlLogin input{border:1px solid var(--line,#E7EBF2);border-radius:12px;background:var(--soft,#F3F5FA);padding:11px 12px;font:inherit;font-size:1rem;color:var(--ink,#17191F)}
#atlLogin input:focus{outline:2px solid var(--accent,#4B3CF0);outline-offset:0;background:var(--surface,#fff)}
#atlLogin button.go{border:0;border-radius:12px;background:var(--char,#2E2F34);color:var(--on-char,#fff);padding:12px;font:inherit;font-weight:600;cursor:pointer}
#atlLogin button.go:disabled{opacity:.6}
#atlLogin .atl-sw{border:0;background:none;color:var(--accent,#4B3CF0);font:inherit;font-weight:600;font-size:.88rem;cursor:pointer;padding:0;justify-self:start}
#atlLogin .msg{font-size:.86rem;border-radius:10px;padding:9px 12px;display:none}
#atlLogin .msg.err{display:block;background:var(--late-bg,#FFE9E9);color:var(--late,#DE454A)}
#atlLogin .msg.ok{display:block;background:var(--ok-bg,#E1F7E9);color:var(--ok,#178F49)}`;
function loginUI(){
  return new Promise(resolve=>{
    const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
    const w=document.createElement('div');w.id='atlLogin';
    w.innerHTML=`<form class="c" novalidate><div class="bm"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M21 8l-9-5-9 5v8l9 5 9-5zM3.3 7.5L12 12.5l8.7-5M12 22v-9.5"/></svg></div>
      <h1>Atölye Defteri</h1><p class="sub">Defterine girmek için e-posta ve şifreni yaz.</p>
      <label>E-posta<input type="email" name="e" autocomplete="username" required></label>
      <label>Şifre<input type="password" name="p" autocomplete="current-password" minlength="6" required></label>
      <div class="msg"></div><button type="submit" class="go">Giriş yap</button><button type="button" class="atl-sw">Hesabın yok mu? Hesap oluştur</button></form>`;
    document.body.appendChild(w);
    const f=w.querySelector('form'),msg=w.querySelector('.msg'),go=w.querySelector('.go'),swb=w.querySelector('.atl-sw'),sub=w.querySelector('.sub');let mode='in';
    const say=(t,ok)=>{msg.textContent=t;msg.className='msg '+(ok?'ok':'err')};
    swb.onclick=()=>{mode=mode==='in'?'up':'in';go.textContent=mode==='in'?'Giriş yap':'Hesap oluştur';swb.textContent=mode==='in'?'Hesabın yok mu? Hesap oluştur':'Hesabın var mı? Giriş yap';sub.textContent=mode==='in'?'Defterine girmek için e-posta ve şifreni yaz.':'Bir kez hesap oluştur; sonra her cihazdan bu bilgilerle girersin.';msg.className='msg';f.p.autocomplete=mode==='in'?'current-password':'new-password'};
    f.onsubmit=async e=>{e.preventDefault();const em=f.e.value.trim(),pw=f.p.value;
      if(!/^\S+@\S+\.\S+$/.test(em))return say('Geçerli bir e-posta yaz.');if(pw.length<6)return say('Şifre en az 6 karakter olmalı.');
      go.disabled=true;
      try{
        if(mode==='up'){const{data,error}=await sb.auth.signUp({email:em,password:pw,options:{emailRedirectTo:location.origin+location.pathname}});if(error)throw error;
          if(!data.session){say('Hesap oluşturuldu. E-postana gelen bağlantıya tıkla; açılan sayfa hata gösterse bile hesabın onaylanır. Sonra buraya dönüp giriş yap.',true);swb.onclick();go.disabled=false;return}
          w.remove();resolve(data.session.user);return}
        const{data,error}=await sb.auth.signInWithPassword({email:em,password:pw});if(error)throw error;w.remove();resolve(data.user);
      }catch(er){const m=String(er&&er.message||er);say(/invalid login/i.test(m)?'E-posta ya da şifre yanlış.':/not confirmed/i.test(m)?'E-postanı henüz onaylamadın; gelen bağlantıya tıkla.':/already registered/i.test(m)?'Bu e-postayla zaten hesap var; giriş yap.':/sahibi var|Database error saving new user/i.test(m)?'Bu defterin zaten bir sahibi var; yeni hesap açılamaz. Kendi hesabınla giriş yap.':/rate|too many/i.test(m)?'Çok fazla deneme oldu; biraz sonra tekrar dene.':'Olmadı: '+m)}
      finally{go.disabled=false}};
    setTimeout(()=>{try{f.e.focus()}catch(e){}},50);
  });
}
async function auth(){
  if(READY)return READY;
  READY=(async()=>{const{data}=await sb.auth.getSession();USER=data.session?data.session.user:await loginUI();return USER})();
  return READY;
}
sb.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_OUT'){USER=null;location.reload()}});
/* ---------- Veri deposu: claude 'db' arayüzünün Supabase karşılığı ---------- */
const COLMAP=new Map(),SUBS=new Map();let CH=null,LOADING=null;
function snapOf(c){const m=COLMAP.get(c)||new Map();const docs=[...m.entries()].map(([id,d])=>({id,data:()=>d}));return{metadata:{fromCache:false},size:docs.length,docs}}
function emit(c){(SUBS.get(c)||[]).forEach(cb=>{try{cb(snapOf(c))}catch(e){console.error(e)}})}
async function loadAll(){
  const all=[];for(let from=0;;from+=1000){const{data,error}=await sb.from('docs').select('col,id,data').neq('col','models').range(from,from+999);if(error)throw error;all.push(...data);if(data.length<1000)break}
  COLMAP.clear();all.forEach(r=>{if(!COLMAP.has(r.col))COLMAP.set(r.col,new Map());COLMAP.get(r.col).set(r.id,r.data)});
}
function realtime(){
  if(CH)return;
  CH=sb.channel('docs-'+USER.id).on('postgres_changes',{event:'*',schema:'public',table:'docs',filter:'owner=eq.'+USER.id},p=>{
    const r=p.eventType==='DELETE'?p.old:p.new;if(!r||!r.col||r.col==='models')return;
    if(!COLMAP.has(r.col))COLMAP.set(r.col,new Map());
    if(p.eventType==='DELETE')COLMAP.get(r.col).delete(r.id);else COLMAP.get(r.col).set(r.id,r.data);emit(r.col);
  }).subscribe(s=>{if(s==='CHANNEL_ERROR'||s==='TIMED_OUT')setTimeout(()=>{try{sb.removeChannel(CH)}catch(e){}CH=null;realtime()},5000)});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')loadAll().then(()=>[...SUBS.keys()].forEach(emit)).catch(()=>{})});
}
/* 3D modeller gibi büyük dosyalar: açılışta yüklenmez, gerektiğinde tek tek çekilir */
window.__atlBlob={
  /* büyük model (≥ 600 bin karakter) satırlara bölünür: ana satırda {…,d:null,chunks:n}, parçalar id~p0, id~p1 …; her istek en fazla 60 sn */
  async get(id){await auth();const{data,error}=await TO(sb.from('docs').select('data').eq('owner',USER.id).eq('col','models').eq('id',id).maybeSingle());if(error)throw error;const v=data?data.data:null;
    if(v&&v.chunks){const{data:rows,error:e2}=await TO(sb.from('docs').select('id,data').eq('owner',USER.id).eq('col','models').like('id',id+'~p%'));if(e2)throw e2;const L=(rows||[]).map(r=>r.data).sort((a,b)=>a.p-b.p);if(L.length!==v.chunks)throw err('partial','Model buluta tam yüklenmemiş');const o={...v,d:L.map(x=>x.d).join('')};delete o.chunks;return o}return v},
  async set(id,data){await auth();const now=new Date().toISOString(),up=(i,d)=>TO(sb.from('docs').upsert({owner:USER.id,col:'models',id:i,data:d,updated_at:now},{onConflict:'owner,col,id'})).then(({error})=>{if(error)throw error});
    const d=data&&typeof data.d==='string'?data.d:null,CH=600000;if(!d||d.length<=CH){await up(id,data);return}
    const n=Math.ceil(d.length/CH);for(let i=0;i<n;i++)await up(`${id}~p${i}`,{p:i,d:d.slice(i*CH,(i+1)*CH)});await up(id,{...data,d:null,chunks:n})},
  async del(id){await auth();const{error}=await sb.from('docs').delete().match({owner:USER.id,col:'models',id});if(error)throw error;await sb.from('docs').delete().eq('owner',USER.id).eq('col','models').like('id',id+'~p%')}
};
const err=(code,message)=>Object.assign(new Error(message||code),{code});
const TO=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(err('timeout','Bulut 60 sn içinde cevap vermedi')),ms||60000))]);
const DB={
  doc(){return{collection(c){return{
    doc(id){return{
      async set(data){const{error}=await sb.from('docs').upsert({owner:USER.id,col:c,id,data,updated_at:new Date().toISOString()},{onConflict:'owner,col,id'});if(error)throw err(/fetch|network/i.test(error.message)?'unavailable':'write_failed',error.message);
        if(!COLMAP.has(c))COLMAP.set(c,new Map());COLMAP.get(c).set(id,data)},
      async delete(){const{error}=await sb.from('docs').delete().match({owner:USER.id,col:c,id});if(error)throw err(/fetch|network/i.test(error.message)?'unavailable':'write_failed',error.message);
        COLMAP.get(c)&&COLMAP.get(c).delete(id)}}},
    onSnapshot(cb,onErr){if(!SUBS.has(c))SUBS.set(c,[]);SUBS.get(c).push(cb);
      (LOADING||(LOADING=loadAll().then(realtime))).then(()=>cb(snapOf(c)),e=>{LOADING=null;onErr&&onErr(e)});return()=>{const L=SUBS.get(c)||[];const i=L.indexOf(cb);if(i>=0)L.splice(i,1)}}}}}}
};
const USERAPI={id:async()=>USER&&USER.id,me:async()=>({id:USER.id,name:USER.email||'',email:USER.email||''}),isOwner:()=>true,canEdit:()=>true,can:()=>true,profiles:async()=>({}),search:async()=>[]};
/* ---------- İndirme ---------- */
const DOWNLOADS={async save({filename,data}){const b=data instanceof Blob?data:new Blob([data]);const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename||'dosya';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},3000);return{}}};
/* ---------- Yazıcı: Supabase'teki tablolar (atölyedeki Windows servisi yazar) ---------- */
const MCP={
  async callTool(server,tool,args){
    if(server==='Supabase'&&tool==='execute_sql'){
      const[s,j]=await Promise.all([sb.from('printer_status').select('data,device,updated_at').eq('id','main').maybeSingle(),sb.from('printer_jobs').select('*').order('ended_at',{ascending:false,nullsFirst:false}).limit(200)]);
      if(s.error&&j.error)throw err('tool_error',(s.error||j.error).message);
      const ms=v=>v?Date.parse(v):null;
      const r={status:s.data?{data:s.data.data,device:s.data.device,updatedAt:ms(s.data.updated_at)}:null,
        jobs:(j.data||[]).map(x=>({id:x.id,name:x.name,startedAt:ms(x.started_at),endedAt:ms(x.ended_at),durationSec:x.duration_sec,result:x.result,grams:x.grams,predSec:x.pred_sec,filaments:x.filaments,late:x.late,approx:x.approx,device:x.device}))};
      return{payload:[{r}],content:[]};
    }
    throw err('server_not_connected','Bu araç bağımsız uygulamada yok');
  },
  watchTool(server,tool,input,handler){setTimeout(()=>{try{handler({type:'error',error:err('server_not_connected')})}catch(e){}},0);return()=>{}},
  listTools:async()=>[],describeTool:async()=>null
};
/* ---------- Yapay zekâ: Gemini (ücretsiz plan). Müşteri adları takma adla gönderilir. ---------- */
function aiKey(){return(LS('atl-gemini-key')||'').trim()}
function aliasMap(){
  const names=new Map();
  try{['customers','orders','sales'].forEach(c=>(S[c]||[]).forEach(r=>{const n=String((c==='customers'?r.name:r.cust)||'').trim();if(n.length>=2)names.set(n.toLocaleLowerCase('tr'),n)}))}catch(e){}
  const list=[...names.values()].sort((a,b)=>b.length-a.length),M=[];
  const tokCount=new Map();list.forEach(n=>n.split(/\s+/).filter(w=>w.length>=4).forEach(w=>{const k=w.toLocaleLowerCase('tr');tokCount.set(k,(tokCount.get(k)||0)+1)}));
  list.forEach((n,i)=>{const al=`Müşteri ${i+1}`;M.push([n,al]);n.split(/\s+/).filter(w=>w.length>=4&&tokCount.get(w.toLocaleLowerCase('tr'))===1&&!/^(atölye|optik|tekstil|branda|anaokulu|restoran|resturant|market|ltd|şti|limited)$/i.test(w)).forEach(w=>M.push([w,al]))});
  M.sort((a,b)=>b[0].length-a[0].length);
  return{M,back:new Map(list.map((n,i)=>[`Müşteri ${i+1}`,n]))};
}
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function mask(t,A){if(!t||!A.M.length)return t;let s=String(t);A.M.forEach(([n,al])=>{s=s.replace(new RegExp('(^|[^\\p{L}\\p{N}])('+reEsc(n)+')(?=[^\\p{L}\\p{N}]|$)','giu'),(m,p)=>p+al)});return s}
function unmask(t,A){if(!t||!A.back.size)return t;return String(t).replace(/Müşteri (\d+)/g,(m,n)=>A.back.get('Müşteri '+n)||m)}
async function b64(blob){const buf=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=32768)s+=String.fromCharCode.apply(null,buf.subarray(i,i+32768));return btoa(s)}
async function toContents(input,images,A){
  const turns=typeof input==='string'?[{role:'user',content:input}]:input;
  const C=turns.map(t=>({role:t.role==='assistant'?'model':'user',parts:[{text:mask(String(t.content||''),A)}]}));
  const imgs=images?(Array.isArray(images)?images:[images]).filter(Boolean):[];
  if(imgs.length){const last=C[C.length-1];for(const b of imgs.slice(0,8))last.parts.push({inline_data:{mime_type:b.type||'image/png',data:await b64(b)}})}
  return C;
}
let MODEL_OK=LS('atl-gemini-model')||'';
/* Hesapta açık olan Gemini modellerini Google'a sorar (günde bir), en uygun “flash” modelleri sıralar */
async function aiModels(key){
  try{const c=JSON.parse(LS('atl-gemini-models')||'null');if(c&&c.k===key.slice(-6)&&Date.now()-c.t<864e5&&c.m.length)return c.m}catch(e){}
  try{const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',{headers:{'x-goog-api-key':key}});if(!r.ok)return[];
    const j=await r.json(),ver=n=>{const m=/gemini-(\d+(?:\.\d+)?)/.exec(n);return m?+m[1]:0};
    const L=(j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>String(m.name||'').replace(/^models\//,''))
      .filter(n=>/^gemini-[\d.]+-flash/.test(n)&&!/(image|tts|audio|live|embedding|thinking-exp)/.test(n))
      .sort((a,b)=>(/lite/.test(a)-/lite/.test(b))||(/(preview|exp)/.test(a)-/(preview|exp)/.test(b))||(ver(b)-ver(a))||(a.length-b.length));
    LS('atl-gemini-models',JSON.stringify({k:key.slice(-6),t:Date.now(),m:L.slice(0,8)}));return L.slice(0,8)}catch(e){return[]}
}
function gErr(status,t){let m='';try{m=JSON.parse(t).error.message||''}catch(e){m=t||''}return String(m).replace(/\s+/g,' ').slice(0,220)}
/* Hızlı mod: okuma/sınıflama işlerinde modelin “düşünme” adımını kısar (çok daha hızlı cevap). Model desteklemezse bir kez onsuz dener. */
const NOTHINK=new Set();
const thinkCfg=m=>NOTHINK.has(m)?{}:/gemini-3/.test(m)?{thinkingConfig:{thinkingLevel:'low'}}:/gemini-2\.5-flash/.test(m)?{thinkingConfig:{thinkingBudget:0}}:{};
async function gem(contents,{stream,json,signal,onText,A,temp,web,quick,search,meta,fast}){
  const key=aiKey();if(!key)throw err('not_granted','Gemini anahtarı girilmemiş');
  const found=await aiModels(key);
  let models=[MODEL_OK,...found,...AI_MODELS].filter((m,i,a)=>m&&a.indexOf(m)===i);let last=null,rate=null;
  if(quick)models=[...models.filter(m=>/lite/.test(m)),...models.filter(m=>!/lite/.test(m))];
  for(let mi=0;mi<models.length;mi++){const model=models[mi];
    const url=`https://generativelanguage.googleapis.com/v1beta/models/${model}:${stream?'streamGenerateContent?alt=sse':'generateContent'}`;
    const tc=new AbortController(),onAb=()=>tc.abort();if(signal){if(signal.aborted)throw err('cancelled');signal.addEventListener('abort',onAb,{once:true})}const tm=stream?null:setTimeout(()=>{tc.timedOut=true;tc.abort()},90000);
    let r;try{r=await fetch(url,{method:'POST',signal:tc.signal,headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents,...(search||web?{tools:[{url_context:{}}]}:{}),generationConfig:{temperature:temp!=null?temp:json?0.2:0.5,maxOutputTokens:web||search?16384:quick?2048:8192,...(json&&!web?{responseMimeType:'application/json'}:{}),...(fast?thinkCfg(model):{})}})})}
    catch(e){clearTimeout(tm);if(signal)signal.removeEventListener('abort',onAb);if(e&&e.name==='AbortError'){if(tc.timedOut)throw err('timeout','Yapay zekâ 90 sn içinde cevap vermedi; biraz sonra tekrar dene.');throw err('cancelled')}throw err('upstream_error','İnternet bağlantısı yok gibi görünüyor.')}
    clearTimeout(tm);if(signal)signal.removeEventListener('abort',onAb);
    if(!r.ok){const t=await r.text().catch(()=>''),msg=gErr(r.status,t);
      if(fast&&r.status===400&&/think/i.test(t)&&!NOTHINK.has(model)){NOTHINK.add(model);mi--;continue}
      if((r.status===400||r.status===401||r.status===403)&&/API key|API_KEY|PERMISSION_DENIED.*key|unregistered callers/i.test(t))throw err('not_granted','Gemini anahtarı geçersiz: '+msg);
      if(r.status===429){rate=err('rate_limited',`${model}: ${msg}`);if(MODEL_OK===model){MODEL_OK='';LS('atl-gemini-model',null)}continue}
      last=err(r.status===404?'model_unavailable':'upstream_error',`Gemini ${r.status} (${model}): ${msg}`);if(MODEL_OK===model){MODEL_OK='';LS('atl-gemini-model',null)}continue}
    if(MODEL_OK!==model&&!quick){MODEL_OK=model;LS('atl-gemini-model',model)}
    const gm=j=>{try{const g=((j.candidates||[])[0]||{}).groundingMetadata;if(g&&meta){if(Array.isArray(g.groundingChunks))meta.sources=g.groundingChunks.map(c=>c.web).filter(Boolean).map(w=>({u:w.uri,t:w.title||''}));if(Array.isArray(g.webSearchQueries))meta.queries=g.webSearchQueries;meta.model=model}
      const u=((j.candidates||[])[0]||{}).urlContextMetadata||((j.candidates||[])[0]||{}).url_context_metadata;const L=u&&(u.urlMetadata||u.url_metadata);if(Array.isArray(L)&&meta)meta.urls=L.map(x=>({u:x.retrievedUrl||x.retrieved_url||'',ok:/SUCCESS/i.test(x.urlRetrievalStatus||x.url_retrieval_status||'')}))}catch(e){}};
    if(meta)meta.model=model;
    if(!stream){const j=await r.json();gm(j);const t=(((j.candidates||[])[0]||{}).content||{}).parts||[];return t.map(p=>p.text||'').join('')}
    const rd=r.body.getReader(),dec=new TextDecoder();let buf='',full='';
    try{for(;;){const{done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
      while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!line.startsWith('data:'))continue;
        try{const j=JSON.parse(line.slice(5));gm(j);const d=((((j.candidates||[])[0]||{}).content||{}).parts||[]).map(p=>p.text||'').join('');if(d){full+=d;onText&&onText({text:unmask(full,A),delta:unmask(d,A)})}}catch(e){}}}}
    catch(e){if(e&&e.name==='AbortError')throw Object.assign(err('cancelled'),{text:unmask(full,A)});throw e}
    return full;
  }
  throw rate||last||err('model_unavailable','Hesabında kullanılabilir Gemini modeli bulunamadı');
}
function sample(input,opts){opts=opts||{};const A=aliasMap();return(async()=>{const C=await toContents(input,opts.images,A);
  const meta={};let searched=!!opts.search;
  const run=s=>gem(C,{stream:true,signal:opts.signal,onText:opts.onText,A,web:!!opts.web,search:s,meta,quick:opts.modelTier==='quick'&&!s});
  try{const t=await run(searched);
    return{text:unmask(t,A),truncated:false,searched,sources:(meta.sources||[]).map(x=>({...x,t:unmask(x.t,A)})),queries:meta.queries||[],urls:meta.urls||[]}}
  catch(e){if(e&&e.text)e.text=unmask(e.text,A);throw e}})()}
sample.json=async(input,opts)=>{opts=opts||{};const A=aliasMap();const C=await toContents(input,opts.images,A);
  const t=unmask(await gem(C,{stream:false,json:true,signal:opts.signal,A,fast:!!opts.fast}),A);
  try{return JSON.parse(t)}catch(e){const m=/[\[{][\s\S]*[\]}]/.exec(t);if(m)return JSON.parse(m[0]);throw err('bad_json','Yapay zekânın cevabı okunamadı')}};
/* Link okuma: Gemini sayfayı kendi tarafında açar (url_context); cevap JSON olarak ayrıştırılır */
sample.web=async(input,opts)=>{opts=opts||{};const A=aliasMap();const C=await toContents(input,null,A);
  const t=unmask(await gem(C,{stream:false,signal:opts.signal,A,web:true,temp:0.1}),A);
  if(!opts.json)return{text:t};const m=/```(?:json)?\s*([\s\S]*?)```/.exec(t),raw=m?m[1]:((/[\[{][\s\S]*[\]}]/.exec(t)||[])[0]||'');
  try{return JSON.parse(raw)}catch(e){}
  const fix=raw.replace(/(\d)\.(\d{3})(?=[,.]\d|\D)/g,'$1$2').replace(/(\d),(\d{1,2})(?!\d)/g,'$1.$2').replace(/,\s*([}\]])/g,'$1').replace(/[“”]/g,'"');
  try{return JSON.parse(fix)}catch(e){throw err('bad_json','Sayfadaki bilgiler okunamadı')}};
sample.limits=async()=>({maxInputBytes:4e6,images:{maxCount:8,maxBytes:7e6,types:['image/png','image/jpeg','image/webp']},modelTiers:['quick','default','complex']});
/* ---------- Sesle yazma: mikrofon kaydı → Gemini ile yazıya dökme (Brave ve masaüstü uygulamasında da çalışır) ---------- */
async function toWav(blob){
  const AC=window.AudioContext||window.webkitAudioContext,ac=new AC();
  try{const ab=await ac.decodeAudioData(await blob.arrayBuffer());const sr=16000,len=Math.max(1,Math.ceil(ab.duration*sr));
    const oc=new OfflineAudioContext(1,len,sr),src=oc.createBufferSource();src.buffer=ab;src.connect(oc.destination);src.start();
    const d=(await oc.startRendering()).getChannelData(0),buf=new ArrayBuffer(44+d.length*2),v=new DataView(buf);
    const w=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))};
    w(0,'RIFF');v.setUint32(4,36+d.length*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
    v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,d.length*2,true);
    let peak=0;for(let i=0;i<d.length;i++){const x=Math.max(-1,Math.min(1,d[i]));peak=Math.max(peak,Math.abs(x));v.setInt16(44+i*2,x<0?x*0x8000:x*0x7fff,true)}
    return{wav:new Blob([buf],{type:'audio/wav'}),sec:ab.duration,peak}}
  finally{try{ac.close()}catch(e){}}
}
const STT_MAX=120000;
const STT={rec:null,stopT:null,
  active(){return!!this.rec},
  stop(){if(this.rec&&this.rec.state!=='inactive')this.rec.stop()},
  async start(onState){
    if(this.rec)throw err('busy','Kayıt zaten sürüyor');
    if(!aiKey())throw err('not_granted','Gemini anahtarı girilmemiş');
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.MediaRecorder)throw err('mic_none','Bu tarayıcı ses kaydını desteklemiyor');
    let st;try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}})}
    catch(e){throw err(e&&(e.name==='NotAllowedError'||e.name==='SecurityError')?'mic_denied':e&&(e.name==='NotReadableError'||e.name==='AbortError')?'mic_busy':'mic_none',e&&e.message||'')}
    const mime=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'].find(m=>{try{return MediaRecorder.isTypeSupported(m)}catch(e){return false}})||'';
    const rec=new MediaRecorder(st,mime?{mimeType:mime}:undefined),chunks=[];this.rec=rec;
    rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
    const done=new Promise(res=>{rec.onstop=res});
    rec.start(1000);onState&&onState('rec');this.stopT=setTimeout(()=>this.stop(),STT_MAX);
    await done;clearTimeout(this.stopT);st.getTracks().forEach(t=>t.stop());this.rec=null;
    try{
      if(!chunks.length)return'';
      onState&&onState('busy');
      const{wav,sec,peak}=await toWav(new Blob(chunks,{type:rec.mimeType||mime||'audio/webm'}));
      if(sec<0.4||peak<0.01)return'';
      const C=[{role:'user',parts:[{text:'Bu ses kaydında Türkçe konuşan birinin söylediklerini aynen yazıya dök. Uygun noktalama ve büyük harf kullan; sayıları rakamla yaz. Yalnızca söylenen metni yaz: açıklama, tırnak, başlık ekleme. Kayıtta anlaşılır konuşma yoksa hiçbir şey yazma.'},{inline_data:{mime_type:'audio/wav',data:await b64(wav)}}]}];
      const t=await gem(C,{stream:false,temp:0,A:{M:[],back:new Map()}});
      return String(t||'').replace(/^\s*["“”]|["“”]\s*$/g,'').trim();
    }finally{onState&&onState('idle')}
  }
};
window.__atlSTT=STT;
const IS_DESKTOP=/Electron\//.test(navigator.userAgent);
function micHelp(code){
  if(code==='mic_denied')return IS_DESKTOP
    ?'Mac mikrofon iznini kapalı tutuyor.\nSistem Ayarları → Gizlilik ve Güvenlik → Mikrofon → “Atolye Defteri”nin anahtarını aç. Sonra uygulamayı kapatıp (⌘Q) yeniden aç.'
    :'Tarayıcı mikrofon iznini kapalı tutuyor.\nAdres çubuğunun solundaki simgeye tıkla → Mikrofon → İzin ver ve sayfayı yenile.\nAyrıca Mac’te: Sistem Ayarları → Gizlilik ve Güvenlik → Mikrofon → tarayıcının (ör. Brave Browser) anahtarı açık olmalı.';
  if(code==='mic_none')return'Mikrofon bulunamadı. Mac’te Sistem Ayarları → Ses → Giriş bölümünde bir mikrofon seçili olmalı.';
  if(code==='mic_busy')return'Mikrofon şu an başka bir uygulama tarafından kullanılıyor olabilir (ör. görüntülü görüşme). O uygulamayı kapatıp tekrar dene.';
  if(code==='not_granted')return'Gemini anahtarı girilmemiş: ses yazıya dökülemez. Bu sayfanın üstündeki “Yapay zekâ (Gemini)” bölümüne anahtarını yapıştır.';
  return'';
}
window.__atlMicHelp=micHelp;
async function micPerm(){try{const r=await navigator.permissions.query({name:'microphone'});return r.state}catch(e){return'?'}}
async function micPaint(){const ul=document.getElementById('atlMicSt');if(!ul)return;const k=!!aiKey(),p=await micPerm();
  ul.innerHTML=`<li>Gemini anahtarı: ${k?'✓ girildi':'✗ <b>girilmedi</b> (sesle yazma için gerekli)'}</li><li>Mikrofon izni: ${p==='granted'?'✓ verildi':p==='denied'?'✗ <b>engellenmiş</b>':'henüz sorulmadı (“Mikrofonu dene”ye bas)'}</li>`}
let MIC_T=null;
async function micTest(){const m=document.getElementById('atlMicMsg'),bar=document.getElementById('atlMicBar'),b=document.getElementById('atlMicTest');
  if(MIC_T)return;m.textContent='Mikrofon açılıyor…';bar.style.width='0';
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){m.textContent='Bu tarayıcı mikrofonu desteklemiyor.';return}
  let st;try{st=await navigator.mediaDevices.getUserMedia({audio:true})}
  catch(e){const n=e&&e.name;m.textContent='✗ '+micHelp(n==='NotAllowedError'||n==='SecurityError'?'mic_denied':n==='NotReadableError'||n==='AbortError'?'mic_busy':'mic_none')+(n?`\n(hata: ${n})`:'');micPaint();return}
  const tr=st.getAudioTracks()[0],AC=window.AudioContext||window.webkitAudioContext,ac=new AC(),an=ac.createAnalyser();an.fftSize=1024;ac.createMediaStreamSource(st).connect(an);
  const buf=new Float32Array(an.fftSize);let peak=0;b.disabled=true;m.textContent=`Dinliyorum: “${tr&&tr.label||'mikrofon'}”. Bir şeyler söyle…`;
  const t0=Date.now();await new Promise(res=>{MIC_T=setInterval(()=>{an.getFloatTimeDomainData(buf);let s=0;for(const x of buf)s+=x*x;const rms=Math.sqrt(s/buf.length);peak=Math.max(peak,rms);bar.style.width=Math.min(100,rms*400)+'%';if(Date.now()-t0>4000){clearInterval(MIC_T);MIC_T=null;res()}},60)});
  st.getTracks().forEach(t=>t.stop());try{ac.close()}catch(e){}bar.style.width='0';b.disabled=false;
  m.textContent=peak>0.02?`✓ Mikrofon çalışıyor (${tr&&tr.label||'mikrofon'}).`+(aiKey()?' Sesle yazmaya hazır.':'\n'+micHelp('not_granted')):`Mikrofon açıldı ama ses gelmedi (${tr&&tr.label||'mikrofon'}). Mac’te Sistem Ayarları → Ses → Giriş’ten doğru mikrofonun seçili ve sesinin açık olduğunu denetle.`;
  micPaint();
}
/* ---------- window.claude ---------- */
window.claude={use:async name=>{
  if(name==='db'){await auth();return DB}
  if(name==='user'){await auth();return USERAPI}
  if(name==='sample')return sample;
  if(name==='downloads')return DOWNLOADS;
  if(name==='mcp'){await auth();return MCP}
  return null;
}};
/* ---------- Ayarlar sayfasına: hesap, yapay zekâ, yedekten içe aktarma ---------- */
function settingsUI(){
  const pg=document.getElementById('pg-settings');if(!pg||document.getElementById('atlSet'))return;
  const sec=document.createElement('section');sec.className='set';sec.id='atlSet';sec.setAttribute('aria-labelledby','atlAiT');
  sec.innerHTML=`<h2 id="atlAiT">Yapay zekâ (Gemini)</h2>
    <p>Asistan ve ekran görüntüsünden okuma Google Gemini'nin ücretsiz planıyla çalışır. Anahtarı <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> adresinden ücretsiz alıp buraya yapıştır. Müşteri adları Google'a gönderilmeden önce “Müşteri 1” gibi takma adlarla değiştirilir. Mikrofonla yazarken ses kaydı yazıya dökülmek için Gemini'ye gönderilir.</p>
    <div class="bk"><input id="atlKey" type="password" autocomplete="off" placeholder="AIza…" style="flex:1;min-width:200px;border:1px solid var(--line);border-radius:12px;background:var(--soft);padding:10px 12px;font:inherit"><button type="button" class="btn primary" id="atlKeySave">Kaydet ve dene</button></div>
    <span class="bk-last" id="atlKeyMsg"></span>
    <h2>Mikrofon ve sesle yazma</h2>
    <p>🎤 düğmesine bas, konuş, tekrar bas; söylediklerin yazıya dökülür. Çalışmıyorsa aşağıdan dene, sorun neyse burada yazar.</p>
    <ul id="atlMicSt" style="margin:0 0 10px;padding-left:18px;line-height:1.7"></ul>
    <div class="bk"><button type="button" class="btn" id="atlMicTest">Mikrofonu dene</button>
      <span style="flex:1;min-width:140px;height:10px;border-radius:99px;background:var(--soft);overflow:hidden;align-self:center"><i id="atlMicBar" style="display:block;height:100%;width:0;background:var(--ok,#1F9D55);transition:width .08s"></i></span></div>
    <span class="bk-last" id="atlMicMsg" style="white-space:pre-line"></span>
    <h2>Hesap</h2><p id="atlAcc"></p>
    <div class="bk"><button type="button" class="btn" id="atlImp">Yedekten içe aktar (JSON)</button><button type="button" class="btn danger" id="atlOut">Çıkış yap</button><input type="file" id="atlImpF" accept=".json,application/json" hidden></div>
    <span class="bk-last" id="atlImpMsg"></span>`;
  const first=pg.querySelector('.set');first?first.after(sec):pg.appendChild(sec);
  const paint=()=>{const k=aiKey();document.getElementById('atlKey').value='';document.getElementById('atlKey').placeholder=k?'Anahtar kayıtlı (değiştirmek için yenisini yapıştır)':'AIza…';document.getElementById('atlKeyMsg').textContent=k?'✓ Anahtar bu cihazda kayıtlı'+(MODEL_OK?` · model: ${MODEL_OK}`:''):'Anahtar girilmedi: asistan ve ekran görüntüsü okuma kapalı.';document.getElementById('atlAcc').textContent=USER?`Giriş yapılan hesap: ${USER.email}`:''};
  paint();micPaint();
  document.getElementById('atlMicTest').onclick=micTest;
  document.getElementById('atlKeySave').onclick=async()=>{const v=document.getElementById('atlKey').value.trim()||aiKey();if(!v){LS('atl-gemini-key',null);paint();return}LS('atl-gemini-models',null);document.getElementById('atlKeyMsg').style.whiteSpace='pre-line';
    const m=document.getElementById('atlKeyMsg');m.textContent='Deneniyor…';LS('atl-gemini-key',v);
    try{await gem([{role:'user',parts:[{text:'Sadece "tamam" yaz.'}]}],{stream:false,A:{M:[],back:new Map()}});paint();micPaint();m.textContent='✓ Anahtar çalışıyor · model: '+MODEL_OK}
    catch(e){m.textContent=(e.code==='not_granted'?'✗ Anahtar geçersiz; aistudio.google.com/apikey adresinden tekrar kopyalayıp yapıştır.':e.code==='rate_limited'?'Anahtar kaydedildi ama Google şu an kullanım sınırı diyor; biraz sonra tekrar dene.':'Anahtar kaydedildi ama çalışmadı.')+(e.message?`\nGoogle’ın cevabı: ${e.message}`:'')}};
  document.getElementById('atlOut').onclick=()=>{if(confirm('Bu cihazda çıkış yapılsın mı?'))sb.auth.signOut()};
  document.getElementById('atlImp').onclick=()=>document.getElementById('atlImpF').click();
  document.getElementById('atlImpF').onchange=async e=>{const f=e.target.files[0];if(!f)return;const m=document.getElementById('atlImpMsg');
    try{const j=JSON.parse(await f.text()),cols=j&&j.collections||j;let n=0,rows=[];
      Object.entries(cols).forEach(([c,list])=>{if(!/^[a-z_]{1,32}$/.test(c)||!Array.isArray(list))return;list.forEach(r=>{if(!r||!r.id)return;const{id,...data}=r;rows.push({owner:USER.id,col:c,id:String(id),data,updated_at:new Date().toISOString()})})});
      if(!rows.length)throw new Error('Dosyada kayıt bulunamadı');
      if(!confirm(`${rows.length} kayıt içe aktarılacak. Aynı kimlikteki kayıtların üzerine yazılır. Devam edilsin mi?`))return;
      for(let i=0;i<rows.length;i+=500){m.textContent=`Aktarılıyor… ${Math.min(rows.length,i+500)}/${rows.length}`;const{error}=await sb.from('docs').upsert(rows.slice(i,i+500),{onConflict:'owner,col,id'});if(error)throw error;n+=Math.min(500,rows.length-i)}
      m.textContent=`✓ ${n} kayıt aktarıldı`;await loadAll();[...SUBS.keys()].forEach(emit);
    }catch(er){m.textContent='Aktarılamadı: '+(er.message||er)}finally{e.target.value=''}};
}
document.addEventListener('DOMContentLoaded',()=>{settingsUI();const pg=document.getElementById('pg-settings');if(pg)new MutationObserver(()=>settingsUI()).observe(pg,{childList:true})});
/* ---------- Güncelleme: yeni sürüm yayınlanınca kendiliğinden yenile ---------- */
/* Sayfanın kendi sürümü shim.js?v=… adresinde; version.json daha yeniyse önbelleği atlayarak yeniden yükle */
const VER0=(()=>{try{const sc=document.currentScript||[...document.scripts].find(x=>/shim\.js/.test(x.src));return new URL(sc.src).searchParams.get('v')}catch(e){return null}})();
let VERNEW=null;
const busyNow=()=>!!((window.__atlBusy&&window.__atlBusy())||document.querySelector('dialog[open]')||document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
function goNew(){if(!VERNEW)return;if(busyNow()){window.__atlUpd=true;return}
  try{if(sessionStorage.getItem('atl-upd')===VERNEW)return;sessionStorage.setItem('atl-upd',VERNEW)}catch(e){}
  location.replace(location.pathname+'?v='+encodeURIComponent(VERNEW)+location.hash)}
async function verCheck(){try{if(!VER0||/__V__/.test(VER0))return;const r=await fetch('version.json?'+Date.now(),{cache:'no-store'});if(!r.ok)return;const j=await r.json();
  if(j.v&&j.v!==VER0){VERNEW=j.v;goNew()}}catch(e){}}
verCheck();setInterval(verCheck,60000);setInterval(()=>{if(VERNEW&&window.__atlUpd&&!busyNow())goNew()},10000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')verCheck()});
})();
