// 核心：CSV、資料載入、本機暫存(overlay)、雲端同步(選用)
export const VER = '5.0.0';
export const MODE = window.__HUB_MODE__ || 'team';
export const GAS_URL = '';            // 全公司共用的 Apps Script /exec（選填；各案也可在 project.json 設 gasUrl）

export const SHEETS = {
  progress:  { file:'progress.csv',  label:'進度看板',   cols:['樓層','區域','狀態','備註','更新日期'] },
  diary:     { file:'diary.csv',     label:'施工日誌',   cols:['日期','天氣','出工人數','廠商','施工內容','明日預定','問題','填寫人'] },
  rfi:       { file:'rfi.csv',       label:'RFI／送審',  cols:['編號','類型','標題','系統','提出日期','需回覆日期','回覆日期','狀態','負責人','備註'] },
  issues:    { file:'issues.csv',    label:'待辦／卡關', cols:['編號','類別','事項','系統','位置','負責人','期限','狀態','建立日期','備註'] },
  schedule:  { file:'schedule.csv',  label:'月曆排程',   cols:['日期','結束日期','項目','類別','廠商','位置','備註'] },
  billing:   { file:'billing.csv',   label:'計價(百分比)',cols:['項次','項目','對象','權重%','累計完成%','本期完成%','備註'] },
  selfcheck: { file:'selfcheck.csv', label:'自主檢查',   cols:['日期','檢查表','位置','系統','結果','檢查人','缺失說明','改善期限','改善狀態'] },
  links:     { file:'links.csv',     label:'雲端連結',   cols:['名稱','分類','網址','備註'] }
};

export function parseCSV(text){
  text = String(text||'').replace(/^\uFEFF/, '');
  const rows=[]; let row=[], f='', q=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(q){ if(c==='"'){ if(text[i+1]==='"'){f+='"';i++;} else q=false; } else f+=c; }
    else if(c==='"') q=true;
    else if(c===','){ row.push(f); f=''; }
    else if(c==='\n'||c==='\r'){ if(c==='\r'&&text[i+1]==='\n') i++; row.push(f); f=''; rows.push(row); row=[]; }
    else f+=c;
  }
  if(f!==''||row.length){ row.push(f); rows.push(row); }
  const clean = rows.filter(r=>r.some(x=>String(x).trim()!==''));
  if(!clean.length) return [];
  const head = clean[0].map(h=>h.trim());
  return clean.slice(1).map(r=>{ const o={}; head.forEach((h,i)=>o[h]=(r[i]??'').trim()); return o; });
}
export function toCSV(rows, cols){
  const e = v => { v=String(v??''); return /[",\n\r]/.test(v) ? '"'+v.replace(/"/g,'""')+'"' : v; };
  return '\uFEFF' + [cols.join(',')].concat(rows.map(r=>cols.map(c=>e(r[c])).join(','))).join('\r\n') + '\r\n';
}

const ft = async (url, ms=9000) => {
  const ac = new AbortController(); const t = setTimeout(()=>ac.abort(), ms);
  try { return await fetch(url, {signal:ac.signal, cache:'no-cache'}); } finally { clearTimeout(t); }
};
export async function getJSON(url){ try{ const r=await ft(url); return r.ok? await r.json(): null; }catch(e){ return null; } }
async function getText(url){ try{ const r=await ft(url); return r.ok? await r.text(): null; }catch(e){ return null; } }

const hash = s => { let h=0; for(let i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))|0; return String(h); };
const okey = (code,sheet) => `yke_hub_ov_${code}_${sheet}`;

export const gasOf = p => (p && p.gasUrl) || GAS_URL || '';
export const tokenKey = 'yke_hub_token';

export async function loadProject(code){
  const base = `projects/${encodeURIComponent(code)}/`;
  const [project, manifest] = await Promise.all([getJSON(base+'project.json'), getJSON(base+'manifest.json')]);
  if(!project) return null;
  const data = {}, meta = {};
  const gas = gasOf(project);
  await Promise.all(Object.entries(SHEETS).map(async ([k,s])=>{
    let rows=null, src='';
    const txt = await getText(base+'data/'+s.file);
    if(txt!==null){ rows = parseCSV(txt); src='repo'; }
    if(gas){
      const j = await getJSON(`${gas}?action=getTable&project=${encodeURIComponent(code)}&sheet=${k}`);
      if(j && j.ok && Array.isArray(j.rows) && j.rows.length){ rows=j.rows; src='cloud'; txt!==null&&0; }
    }
    const h = hash(JSON.stringify(rows||[]));
    let dirty=false;
    try{ const ov=JSON.parse(localStorage.getItem(okey(code,k))||'null');
      if(ov){ if(ov.base===h){ rows=ov.rows; dirty=true; src+='+本機暫存'; } else { localStorage.setItem(okey(code,k)+'_bak', JSON.stringify(ov)); localStorage.removeItem(okey(code,k)); } } }catch(e){}
    data[k]=rows; meta[k]={src, dirty, base:h, missing: rows===null};
  }));
  return { project, manifest, data, meta, code };
}
export function saveSheet(ctx, k, rows){
  ctx.data[k]=rows; ctx.meta[k].dirty=true; ctx.meta[k].missing=false;
  localStorage.setItem(okey(ctx.code,k), JSON.stringify({base:ctx.meta[k].base, rows, at:Date.now()}));
}
export function resetSheet(ctx,k){ localStorage.removeItem(okey(ctx.code,k)); }
export const dirtyCount = ctx => Object.values(ctx.meta).filter(m=>m.dirty).length;

export async function syncCloud(ctx){
  const gas = gasOf(ctx.project);
  if(!gas) throw new Error('尚未設定雲端同步網址（project.json 的 gasUrl）。請改用「匯出 CSV」後上傳到 GitHub。');
  let tok = localStorage.getItem(tokenKey);
  if(!tok){ tok = prompt('請輸入寫入密碼（由專案管理員提供）'); if(!tok) throw new Error('已取消'); localStorage.setItem(tokenKey,tok); }
  let n=0;
  for(const [k,m] of Object.entries(ctx.meta)) if(m.dirty){
    const r = await fetch(gas,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({action:'saveTable',token:tok,project:ctx.code,sheet:k,cols:SHEETS[k].cols,rows:ctx.data[k]})});
    const j = await r.json();
    if(!j.ok){ if(/token|密碼/.test(j.error||'')) localStorage.removeItem(tokenKey); throw new Error(j.error||'同步失敗'); }
    resetSheet(ctx,k); m.dirty=false; n++;
  }
  return n;
}
export function download(name, text, type='text/csv;charset=utf-8'){
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type})); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}

// ---------- 共用小工具 ----------
export const esc = s => String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const today = () => { const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
export const normDate = s => { const m=String(s||'').match(/(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})/); return m? `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}` : ''; };
export const num = v => { const n=parseFloat(String(v||'').replace(/[%,\s]/g,'')); return isNaN(n)?0:n; };
export const isClosed = s => /已回覆|結案|已完成|核准|關閉|已解決|合格|已改善|完成|Closed|Approved/i.test(s||'');
export function light(status, project){
  const s=String(status||'').trim(); if(!s) return 'none';
  const o=(project.statusOptions||[]).find(x=>x.label===s); if(o) return o.light;
  if(/已完工|已移交|完成|合格|結案|核准|已回覆|OK/.test(s)) return 'green';
  if(/卡關|待釐清|逾期|不合格|阻塞|缺失|退件|NCR|未達標|異常/.test(s)) return 'red';
  if(/中|待|審查|施作|查驗|試壓|Cx/.test(s)) return 'amber';
  return 'gray';
}
export function toast(msg){ const t=document.getElementById('toast'); const d=document.createElement('div'); d.textContent=msg; t.appendChild(d); setTimeout(()=>d.remove(),3200); }
export function openModal(html, wide=false){ const m=document.getElementById('modal'); m.innerHTML=`<div class="box ${wide?'wide':''}">${html}</div>`; m.classList.add('on'); m.onclick=e=>{ if(e.target===m) closeModal(); }; return m; }
export function closeModal(){ const m=document.getElementById('modal'); m.classList.remove('on'); m.innerHTML=''; }
