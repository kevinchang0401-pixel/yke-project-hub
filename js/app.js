import { MODE, VER, getJSON, loadProject, esc, toast } from './core.js';
import { PAGES, ORDER } from './pages.js';

const $ = id => document.getElementById(id);
let INDEX = [], PRESETS = {}, ctx = null;
const LAST = 'yke_hub_last_project';

const route = () => { const p=(location.hash||'#/').replace(/^#\/?/,'').split('/').map(decodeURIComponent); return { code:p[0]||'', page:p[1]||'home' }; };
const visible = () => MODE==='public' ? INDEX.filter(p=>p.public) : INDEX;
const allowedPages = p => MODE==='public' ? ORDER.filter(k=>PAGES[k].pub && (p.publicModules||['board','photos']).includes(k)) : ORDER;

function chrome(code){
  const list = visible();
  $('top').innerHTML = `<select id="sw"><option value="">🏠 所有案件（${list.length}）</option>${list.map(p=>`<option value="${esc(p.code)}" ${p.code===code?'selected':''}>${esc(p.code)}｜${esc(p.name)}</option>`).join('')}</select>
   <span class="sp"></span><span class="ver">${MODE==='public'?'外部看板（唯讀）':'內部完整版'} · v${VER}</span>`;
  $('sw').onchange = e => { location.hash = e.target.value ? `#/${encodeURIComponent(e.target.value)}/home` : '#/'; };
}
function side(code, page, p){
  const pages = p ? allowedPages(p) : [];
  $('side').innerHTML = `<div class="brand"><img src="assets/yke-logo.png" alt=""><span>工程戰情中心</span></div>
   <a href="#/" class="${!code?'on':''}">🏠 案件總覽</a>
   ${p? `<div class="sec">${esc(p.code)}</div>`+pages.map(k=>`<a class="${k==='health'?'teamonly ':''}${k===page?'on':''}" href="#/${encodeURIComponent(code)}/${k}">${PAGES[k].icon} ${PAGES[k].title}</a>`).join(''):''}`;
}

function hub(){
  chrome(''); side('', '', null);
  const list = visible();
  $('view').innerHTML = `<h1>案件總覽</h1><p class="sub">選擇案件進入。每個案件的資料都放在 <code>projects/&lt;案號&gt;/</code>，同一套網站、隨時切換。</p>
   <div class="grid g3">${list.map(p=>`<div class="card hubcard" data-c="${esc(p.code)}"><div class="ic">${esc(p.icon||'🏗️')}</div><h2>${esc(p.code)}</h2><div>${esc(p.name)}</div>
     <p class="muted">${esc(p.client||'')} ｜ ${esc(p.typeLabel||'')}</p>
     <div class="bar" style="margin:6px 0"><i style="width:${p.overall||0}%"></i></div>
     <div class="muted">完成度 ${p.overall==null?'—':p.overall+'%'} ｜ 開放卡關 ${p.openIssues??'—'} ｜ 照片 ${p.photos??0} ｜ 資料完整度 ${p.score??'—'}%</div></div>`).join('') || `<div class="empty"><h2>尚無案件</h2><p>${MODE==='public'?'目前沒有開放外部瀏覽的案件。':'請複製 <code>projects/_TEMPLATE</code> 為 <code>projects/&lt;案號&gt;</code> 並編輯 project.json（或執行 <code>python tools/new_project.py</code>）。'}</p></div>`}</div>
   ${MODE==='team'?`<div class="card" style="margin-top:14px"><h2>➕ 建立新案件</h2><p>在電腦執行 <code>python tools/new_project.py Y2260001 "案名" --type datacenter --client "客戶"</code>，會自動產生資料夾骨架、範本 CSV 與 project.json；上傳 GitHub 後此處就會出現新案件。類型：${Object.entries(PRESETS).filter(([k])=>k[0]!=='_').map(([k,v])=>`<code>${k}</code>=${v.label}`).join('、')}。</p></div>`:''}`;
  document.querySelectorAll('.hubcard').forEach(c=>c.onclick=()=>location.hash=`#/${encodeURIComponent(c.dataset.c)}/home`);
}

async function show(){
  const { code, page } = route();
  if(!code){ hub(); return; }
  const entry = INDEX.find(p=>p.code===code);
  if(MODE==='public' && !(entry&&entry.public)){ $('view').innerHTML='<div class="empty"><h2>此案件未開放外部瀏覽</h2></div>'; chrome(''); side('','',null); return; }
  if(!ctx || ctx.code!==code){
    $('view').innerHTML='<p class="muted pad">載入案件資料中…</p>'; chrome(code);
    ctx = await loadProject(code);
    if(!ctx){ $('view').innerHTML=`<div class="empty"><h2>找不到案件 ${esc(code)}</h2><p>請確認 <code>projects/${esc(code)}/project.json</code> 已上傳。</p></div>`; side('','',null); ctx=null; return; }
    ctx.presetTypes = PRESETS._common||{}; ctx.entry = entry;
    localStorage.setItem(LAST, code);
  }
  const ok = allowedPages(ctx.project);
  const key = ok.includes(page) ? page : ok[0];
  chrome(code); side(code, key, ctx.project);
  document.title = `${ctx.project.code}｜${PAGES[key].title}｜YKE 工程戰情中心`;
  const draw = () => { const pg=PAGES[key]; const v=$('view'); v.innerHTML = pg.render(ctx); pg.bind && pg.bind(ctx, v, draw); };
  try{ draw(); }catch(e){ console.error(e); $('view').innerHTML=`<div class="empty"><h2>此頁顯示失敗</h2><p>${esc(e.message)}</p><p class="muted">請檢查資料檔欄位是否符合規範（見「專案健檢」）。</p></div>`; }
}

async function boot(){
  window.__HUB_OK = true;
  const [idx, pre] = await Promise.all([getJSON('projects/index.json'), getJSON('config/presets.json')]);
  INDEX = (idx&&idx.projects)||[]; PRESETS = pre||{};
  if(!location.hash || location.hash==='#/'){
    const last = localStorage.getItem(LAST);
    if(last && INDEX.some(p=>p.code===last) && (MODE==='team'||INDEX.find(p=>p.code===last).public) && INDEX.length===1) location.hash=`#/${encodeURIComponent(last)}/home`;
  }
  window.addEventListener('hashchange', show); await show();
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
}
boot().catch(e=>{ console.error(e); document.getElementById('view').innerHTML='<div class="empty"><h2>啟動錯誤</h2><p><code>'+esc(e.message)+'</code></p></div>'; });
