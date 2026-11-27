'use strict';
(function(root){
const E=root.ARCO||(typeof require==='function'?require('./engine.js'):null);
const R=root.ARCOResearch||(typeof require==='function'?require('./engine_v05.js'):null);
const KEY='arco645.v05',LEGACY='arco645.v04';
const names=['','균등확률','통계 강제 활성화','통합 확률','ARCO-AI','ARCO-INF'];
const BASE_KEYS=['uniform','ising','cb50','hybrid'];
const EXTRA_KEYS=['ai_long','ai_recent','inf_temporal','inf_graph'];
const FIVE_IDS='ABCDE',FIVE_MODELS=[1,1,2,2,3];
const TEN_IDS='ABCDEFGHIJ',TEN_MODELS=[1,1,2,2,3,3,4,4,5,5];
const EXTRA_IDS='FGHIJ',EXTRA_MODELS=[3,4,4,5,5];
function gameOk(g,id,model){return !!g&&g.id===id&&g.model===model&&Array.isArray(g.numbers)&&g.numbers.length===6&&new Set(g.numbers).size===6&&g.numbers.every(n=>Number.isInteger(n)&&n>=1&&n<=45)}
function gamesOk(games,ids,models){return Array.isArray(games)&&games.length===ids.length&&games.every((g,i)=>gameOk(g,ids[i],models[i]))}
function legacyFive(r){return !!r&&gamesOk(r.games,FIVE_IDS,FIVE_MODELS)}
function distOk(q){return Array.isArray(q)&&q.length===45&&q.every(p=>Number.isFinite(p)&&p>=0&&p<=1)&&Math.abs(q.reduce((a,b)=>a+b,0)-6)<1e-7}
function validRecord(r){
  if(!r||!Number.isInteger(r.round)||r.round<501||r.through!==r.round-1)return false;
  const five=legacyFive(r),ten=gamesOk(r.games,TEN_IDS,TEN_MODELS);
  if(!five&&!ten)return false;
  if(!r.probabilities||!BASE_KEYS.every(k=>distOk(r.probabilities[k])))return false;
  if(EXTRA_KEYS.some(k=>r.probabilities[k]!==undefined&&!distOk(r.probabilities[k])))return false;
  if(r.v05){
    if(ten||r.v05.version!=='0.5.0-research'||typeof r.v05.createdAt!=='string'||!Number.isFinite(Date.parse(r.v05.createdAt)))return false;
    if(r.v05.kpi!==undefined&&typeof r.v05.kpi!=='boolean')return false;
    if(!gamesOk(r.v05.games,EXTRA_IDS,EXTRA_MODELS))return false;
  }
  return true;
}
function shownGames(r){return legacyFive(r)&&r.v05?r.games.concat(r.v05.games):r.games}
function ensure1252(records,draws,now){
  if(!Array.isArray(records))throw Error('기록 오류');
  const out=records.map(r=>({...r}));
  if(draws.length<1251)return {records:out,changed:false};
  let changed=false,idx=out.findIndex(r=>r.round===1252);
  if(idx<0){
    const seeded=E.generate(draws.slice(0,1251));
    seeded.kind='imported';
    seeded.createdAt=null;
    out.push(seeded);
    idx=out.length-1;
    changed=true;
  }
  const rec=out[idx];
  if(legacyFive(rec)&&!rec.v05){
    const full=R.generate(draws.slice(0,1251));
    out[idx]={...rec,v05:{version:'0.5.0-research',createdAt:now||new Date().toISOString(),games:full.games.slice(5).map(g=>({id:g.id,model:g.model,numbers:g.numbers.slice()}))}};
    changed=true;
  }
  return {records:out,changed};
}
function metrics5(records,draws){
  return [1,2,3,4,5].map(model=>{
    let n=0,sum=0,three=0,four=0,five=0;
    for(const r of records){
      const actual=draws[r.round-1];
      if(!actual||r.kind!=='prospective')continue;
      const extra=legacyFive(r)&&r.v05&&r.v05.kpi?r.v05.games:[];
      for(const g of r.games.concat(extra).filter(g=>g.model===model)){
        const k=E.rank(g.numbers,actual).k;
        n++;sum+=k;three+=k>=3;four+=k>=4;five+=k>=5;
      }
    }
    return {model,n,mean:n?sum/n:null,kpi:n?sum/n/.8*100:null,three,four,five};
  });
}
function restoreRecords(existing,backupRecords){
  if(!Array.isArray(backupRecords)||!backupRecords.every(validRecord))throw Error('백업 기록 오류');
  const map=new Map(existing.map(r=>[r.round,r]));
  for(const r of backupRecords){
    if(map.has(r.round)&&JSON.stringify(map.get(r.round).games)!==JSON.stringify(r.games))throw Error('확정 기록 충돌: '+r.round);
    if(!map.has(r.round))map.set(r.round,{...r,kind:'imported'});
  }
  return [...map.values()];
}
const api={validRecord,legacyFive,shownGames,ensure1252,metrics5,restoreRecords,names};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;
const $=id=>document.getElementById(id);
let draws=[],records=[],preview=null,busy=false,lastSync='',researchCache=new Map();
function read(){try{const cur=localStorage.getItem(KEY);if(cur)return JSON.parse(cur);const old=localStorage.getItem(LEGACY);return old?JSON.parse(old):{}}catch{return {}}}
function save(){try{localStorage.setItem(KEY,JSON.stringify({draws,records,lastSync}));return true}catch{$('connection').textContent='저장 실패';return false}}
function research(n){if(!researchCache.has(n))researchCache.set(n,R.generate(draws.slice(0,n)));return researchCache.get(n)}
function balls(ns,actual){return '<div class="balls">'+ns.map(n=>`<span class="ball ${actual?.numbers.includes(n)?'hit':''} ${actual?.bonus===n?'bonus':''}" style="background:${n<=10?'#b88a20':n<=20?'#387ab5':n<=30?'#bd4c50':n<=40?'#69758a':'#42885a'}">${String(n).padStart(2,'0')}</span>`).join('')+'</div>'}
function format(d){return new Date(d).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}
function actualHTML(d){return d?balls(d.numbers)+`<small>보너스 ${d.bonus} · ${d.date}</small>`:'회차를 확인하세요.'}
function composePreview(){
  const next=draws.length+1,stored=records.find(r=>r.round===next);
  if(!stored)return research(draws.length);
  const through=stored.through||draws.length,full=research(through),extra={};
  for(const k of EXTRA_KEYS)extra[k]=full.probabilities[k];
  return {...stored,games:shownGames(stored),probabilities:{...stored.probabilities,...extra}};
}
function refresh(){
  const last=draws.at(-1),r=last.round+1;
  preview=composePreview();
  $('nextRound').textContent=`제${r}회`;
  $('nextDate').textContent=new Date(Date.parse(last.date)+604800000).toISOString().slice(0,10)+' 추첨';
  $('count').textContent=last.round.toLocaleString();
  $('lastRound').textContent=`제${last.round}회`;
  $('latest').innerHTML=actualHTML(last);
  $('source').textContent='마지막 확인: '+(lastSync?format(lastSync):'내장 데이터 · 2026-11-21');
  $('target').textContent=`제${r}회`;
  const locked=records.some(x=>x.round===r&&x.kind==='prospective');
  $('tickets').innerHTML=[1,2,3,4,5].map(m=>`<div class="panel"><div class="between"><h3>분석모델 ${m}</h3><small>${names[m]}</small></div>${preview.games.filter(g=>g.model===m).map(g=>`<div class="game"><small>GAME ${g.id}${preview.v05&&'FGHIJ'.includes(g.id)?' · V0.5':''}</small>${balls(g.numbers)}</div>`).join('')}</div>`).join('');
  $('lock').disabled=locked||Date.now()>=E.deadline(draws);
  $('lockStatus').textContent=locked?'확정 기록 · 변경 불가':Date.now()>=E.deadline(draws)?'예측 마감 또는 데이터 갱신 필요':'연구용 미확정 번호 · 추첨일 20:00 KST 이전 확정';
  showBars();showHistory();$('roundInput').max=last.round;lookup();
}
function showBars(){if(!preview)return;const q=preview.probabilities[$('modelSelect').value];if(!q){$('bars').innerHTML='';return}$('bars').innerHTML=q.map((p,i)=>`<div class="barrow"><span>${i+1}</span><div class="track"><div class="fill" style="width:${Math.min(100,p*500)}%"></div></div><span>${(p*100).toFixed(4)}%</span></div>`).join('')}
function showHistory(){
  const ms=metrics5(records,draws);
  $('metrics').innerHTML=ms.map(m=>`<div class="panel"><h3>모델 ${m.model} · ${names[m.model]}</h3><div class="statgrid"><div><small>검증 게임</small><b>${m.n}</b></div><div><small>평균 적중 / 기준 0.8</small><b>${m.mean===null?'—':m.mean.toFixed(3)}</b></div><div><small>평균 적중 KPI</small><b>${m.kpi===null?'—':m.kpi.toFixed(1)+'%'}</b></div><div><small>3등 이상 적중</small><b>${m.five}</b></div><div><small>3개 이상</small><b>${m.three}</b></div><div><small>4개 이상</small><b>${m.four}</b></div></div></div>`).join('');
  $('records').innerHTML=records.slice().sort((a,b)=>b.round-a.round).map(r=>{
    const d=draws[r.round-1];
    const extraNote=r.v05&&!r.v05.kpi?(r.kind==='prospective'?' · 전향적 KPI 제외':' · 확정 전 추가분'):'';
    const note=r.v05?`<p class="muted">GAME F–J · ${r.v05.version} · ${format(r.v05.createdAt)}${extraNote}</p>`:'';
    return `<details class="record"><summary>제${r.round}회 · ${d?'검증 완료':'추첨 대기'} · ${r.kind==='prospective'?'사전 기록':'이전 기록'}</summary>${note}${shownGames(r).map(g=>{const k=d?E.rank(g.numbers,d):null;return `<div class="game"><small>GAME ${g.id} / 모델 ${g.model} · ${k?k.k+'개 일치 / '+(k.rank?k.rank+'등':'낙첨'):'미검증'}</small>${balls(g.numbers,d)}</div>`}).join('')}</details>`;
  }).join('')||'아직 확정한 예측이 없습니다.';
}
function lookup(){const r=Number($('roundInput').value);$('lookup').innerHTML=actualHTML(draws[r-1])}
async function sync(){if(busy)return;busy=true;$('sync').disabled=true;$('syncStatus').textContent='데이터 확인 중';try{const res=await fetch('draws.json?ts='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!res.ok||res.headers.get('X-ARCO-Cache')==='1')throw Error('HTTP 또는 오프라인');const incoming=await res.json(),before=draws.length;draws=E.merge(draws,incoming);if(draws.length!==before)researchCache.clear();lastSync=new Date().toISOString();save();$('syncStatus').textContent=draws.length>before?`${draws.length-before}개 회차 업데이트 완료`:`배포 데이터 제${draws.length}회까지 확인 (원천 최신 여부 별도)`;$('connection').textContent='서버 확인';refresh()}catch(e){$('syncStatus').textContent='갱신 실패 · 기존 데이터 보존';$('connection').textContent='오프라인'}finally{busy=false;$('sync').disabled=false}}
function lock(){
  if(records.some(r=>r.round===preview.round&&r.kind==='prospective')||Date.now()>=E.deadline(draws))return;
  const previous=records.slice(),existing=records.find(r=>r.round===preview.round);
  let r;
  if(existing&&legacyFive(existing)){
    r=structuredClone(existing);
    r.kind='prospective';
    if(!r.createdAt)r.createdAt=new Date().toISOString();
    if(r.v05)r.v05.kpi=true;
    else r.v05={version:'0.5.0-research',createdAt:new Date().toISOString(),kpi:true,games:preview.games.slice(5).map(g=>({id:g.id,model:g.model,numbers:g.numbers.slice()}))};
  }else{
    r=structuredClone(preview);
    r.kind='prospective';
    r.createdAt=new Date().toISOString();
    r.version='0.5.0-research';
    delete r.v05;
  }
  if(!validRecord(r)){$('lockStatus').textContent='기록 형식 오류 · 확정되지 않음';return}
  records=records.filter(x=>x.round!==r.round);records.push(r);
  if(!save()){records=previous;$('lockStatus').textContent='저장 실패 · 확정되지 않음';return}
  refresh();
}
async function init(){
  try{
    const saved=read(),res=await fetch('draws.json');
    const base=E.validate(await res.json());
    draws=Array.isArray(saved.draws)?E.merge(base,saved.draws):base;
    records=Array.isArray(saved.records)?saved.records.filter(validRecord):[];
    lastSync=saved.lastSync||'';
    const ext=ensure1252(records,draws);
    records=ext.records;
    save();
    refresh();
    sync();
    setInterval(sync,15*60*1000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
  }catch(e){$('connection').textContent='초기화 오류';$('syncStatus').textContent=e.message}
}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>{document.querySelectorAll('.page').forEach(p=>p.classList.toggle('hidden',p.id!==b.dataset.page));document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('selected',x===b));window.scrollTo(0,0)};
$('sync').onclick=sync;$('lock').onclick=lock;$('modelSelect').onchange=showBars;$('roundInput').oninput=lookup;
$('copy').onclick=async()=>{if(!preview)return;const s=`ARCO-645 제${preview.round}회\n`+preview.games.map(g=>`${g.id} / 모델 ${g.model}: ${g.numbers.join(', ')}`).join('\n');try{await navigator.clipboard.writeText(s);$('lockStatus').textContent='복사 완료'}catch{$('lockStatus').textContent='복사 제한: '+s}};
$('upload').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;draws=E.merge(draws,E.csv(await f.text()));researchCache.clear();save();refresh();$('importStatus').textContent=`제${draws.length}회까지 확인 완료`}catch(err){$('importStatus').textContent=err.message}};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify({draws,records,lastSync},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='ARCO645-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('restore').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;const b=JSON.parse(await f.text());const next=E.merge(draws,b.draws);records=restoreRecords(records,b.records);draws=next;researchCache.clear();save();refresh();$('restoreStatus').textContent='복원 완료 · 가져온 기록은 별도 분류'}catch(err){$('restoreStatus').textContent=err.message}};
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
init();
})(typeof globalThis!=='undefined'?globalThis:this);
