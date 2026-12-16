import { SHEETS, MODE, esc, today, normDate, num, isClosed, light, toast, openModal, closeModal, saveSheet, resetSheet, toCSV, download, dirtyCount, syncCloud, gasOf } from './core.js';

const edit = () => MODE==='team';
const pill = (t,l) => `<span class="pill ${l||'gray'}">${esc(t)||'—'}</span>`;
const bar = p => `<div class="bar" title="${p.toFixed(1)}%"><i style="width:${Math.max(0,Math.min(100,p))}%"></i></div>`;
const kpi = (n,l,c='') => `<div class="card kpi ${c}"><div class="n">${n}</div><div class="l">${l}</div></div>`;
const rows = (ctx,k) => ctx.data[k] || [];
const missingBox = (ctx,k) => `<div class="empty"><h2>尚未提供「${SHEETS[k].label}」資料</h2>
 <p>請將檔案放到指定資料夾後重新整理：<br><code>projects/${esc(ctx.code)}/data/${SHEETS[k].file}</code></p>
 <p class="muted">欄位（第一列標題）：${SHEETS[k].cols.map(c=>`<code>${c}</code>`).join(' ')}</p>
 <p class="muted">範本在 <code>projects/_TEMPLATE/data/</code>；完整規範見「專案健檢」頁。</p></div>`;
const need = (ctx,k) => ctx.data[k]===null;

function saveBar(ctx){
  if(!edit()) return '';
  const n = dirtyCount(ctx);
  return `<div class="bar2"><span class="muted">${n? `⚠ ${n} 張表有本機暫存、尚未同步` : '所有變更已同步'}</span>
   <button class="ghost" data-act="sync">☁ 暫存並同步給同事</button><button class="ghost" data-act="export">⬇ 匯出 CSV</button>
   ${n?'<button class="ghost" data-act="reset">↺ 放棄本機變更</button>':''}</div>`;
}
function bindSave(ctx, root, rerender, keys){
  root.querySelector('[data-act=sync]')?.addEventListener('click', async()=>{ try{ const n=await syncCloud(ctx); toast(n?`已同步 ${n} 張表`:'沒有需要同步的變更'); rerender(); }catch(e){ toast(e.message); } });
  root.querySelector('[data-act=export]')?.addEventListener('click', ()=>{ keys.forEach(k=>download(`${ctx.code}_${SHEETS[k].file}`, toCSV(rows(ctx,k), SHEETS[k].cols))); toast('已匯出，請放入 data/ 資料夾並上傳 GitHub'); });
  root.querySelector('[data-act=reset]')?.addEventListener('click', ()=>{ if(confirm('放棄本機變更並重新載入？')){ keys.forEach(k=>resetSheet(ctx,k)); location.reload(); } });
}
const fld = (id,label,val='',type='text',opts) => `<div class="fld"><label>${label}</label>${opts?`<select id="${id}">${opts.map(o=>`<option ${o===val?'selected':''}>${esc(o)}</option>`).join('')}</select>`:`<input id="${id}" type="${type}" value="${esc(val)}">`}</div>`;
const val = id => document.getElementById(id).value.trim();

export const PAGES = {
// ───────────── 總覽 ─────────────
home: { title:'專案總覽', icon:'📊', render(ctx){
  const t=today(), p=ctx.project;
  const bill = rows(ctx,'billing'), wsum=bill.reduce((a,r)=>a+num(r['權重%']),0)||0;
  const overall = wsum? bill.reduce((a,r)=>a+num(r['權重%'])*num(r['累計完成%']),0)/wsum : null;
  const prog = rows(ctx,'progress'), done = prog.filter(r=>light(r['狀態'],p)==='green').length, red=prog.filter(r=>light(r['狀態'],p)==='red');
  const rfiOpen = rows(ctx,'rfi').filter(r=>!isClosed(r['狀態']));
  const rfiLate = rfiOpen.filter(r=>normDate(r['需回覆日期']) && normDate(r['需回覆日期'])<t);
  const issOpen = rows(ctx,'issues').filter(r=>!isClosed(r['狀態']));
  const issLate = issOpen.filter(r=>normDate(r['期限']) && normDate(r['期限'])<t);
  const stuck = issOpen.filter(r=>/卡關|NCR/.test(r['類別']));
  const d7 = new Date(Date.now()+7*864e5).toISOString().slice(0,10);
  const soon = rows(ctx,'schedule').filter(r=>normDate(r['日期'])>=t && normDate(r['日期'])<=d7).sort((a,b)=>normDate(a['日期']).localeCompare(normDate(b['日期'])));
  const diary = rows(ctx,'diary').slice().sort((a,b)=>normDate(b['日期']).localeCompare(normDate(a['日期'])));
  const sc = rows(ctx,'selfcheck'), scFail = sc.filter(r=>/不合格|待改善/.test(r['結果']) && !isClosed(r['改善狀態']));
  const start=normDate(p.startDate), end=normDate(p.endDate); let timePct=null;
  if(start&&end){ timePct = Math.max(0,Math.min(100,(Date.now()-new Date(start))/(new Date(end)-new Date(start))*100)); }
  const alerts = [
    ...rfiLate.map(r=>`🔴 逾期未回覆：<b>${esc(r['編號'])}</b> ${esc(r['標題'])}（應回覆 ${esc(r['需回覆日期'])}，${esc(r['負責人'])}）`),
    ...issLate.map(r=>`🔴 逾期未結：<b>${esc(r['編號'])}</b> ${esc(r['事項'])}（期限 ${esc(r['期限'])}，${esc(r['負責人'])}）`),
    ...stuck.filter(r=>!issLate.includes(r)).map(r=>`🟠 ${esc(r['類別'])}：<b>${esc(r['編號'])}</b> ${esc(r['事項'])} — ${esc(r['位置'])}`),
    ...scFail.map(r=>`🟠 自主檢查待改善：${esc(r['檢查表'])} / ${esc(r['位置'])}：${esc(r['缺失說明'])}`)
  ];
  return `<h1>${esc(p.name)}</h1><p class="sub">${esc(p.code)} ｜ ${esc(p.client||'')} ｜ ${esc(ctx.entry?.typeLabel||p.type||'')} ｜ 專案經理：${esc(p.pm||'—')}</p>
  <div class="grid g4">
   ${kpi(overall==null?'—':overall.toFixed(1)+'%','整體完成度（計價加權）','green')}
   ${kpi(prog.length? Math.round(done/prog.length*100)+'%':'—', `看板完工率（${done}/${prog.length}）`)}
   ${kpi(red.length,'看板紅燈（卡關）', red.length?'red':'')}
   ${kpi(rfiOpen.length, `RFI／送審未回覆（逾期 ${rfiLate.length}）`, rfiLate.length?'red':'amber')}
   ${kpi(issOpen.length, `待辦／卡關未結（逾期 ${issLate.length}）`, issLate.length?'red':'amber')}
   ${kpi(soon.length,'未來 7 天排程')}
   ${kpi(diary[0]? esc(diary[0]['出工人數']||'—'):'—', diary[0]?`最近出工人數（${esc(diary[0]['日期'])}）`:'最近出工人數')}
   ${timePct==null? kpi('—','工期（請在 project.json 設定起訖日）') : kpi(timePct.toFixed(0)+'%','工期已過')}
  </div>
  ${overall!=null&&timePct!=null? `<div class="card" style="margin-top:12px"><h2>進度 vs 時間</h2><div class="muted">完成度 ${overall.toFixed(1)}% ／ 工期已過 ${timePct.toFixed(0)}% ${overall+5<timePct?'<b class="bad"> ⚠ 進度落後</b>':'<b class="ok"> ✓ 正常</b>'}</div>${bar(overall)}<div style="height:6px"></div>${bar(timePct)}</div>`:''}
  <div class="grid g2" style="margin-top:12px">
   <div class="card"><h2>🚨 今日預警（${alerts.length}）</h2>${alerts.length? alerts.slice(0,12).map(a=>`<div style="padding:4px 0;border-bottom:1px solid #eef2f1">${a}</div>`).join('') : '<p class="muted">目前沒有逾期或卡關事項。</p>'}</div>
   <div class="card"><h2>📅 未來 7 天排程</h2>${soon.length? soon.map(r=>`<div style="padding:4px 0;border-bottom:1px solid #eef2f1"><b>${esc(normDate(r['日期']).slice(5))}</b> ${pill(r['類別'],'gray')} ${esc(r['項目'])} <span class="muted">${esc(r['廠商'])} ${esc(r['位置'])}</span></div>`).join('') : '<p class="muted">無排程（或尚未提供 schedule.csv）。</p>'}</div>
  </div>
  ${(ctx.manifest?.health?.score??null)!==null? `<p class="muted" style="margin-top:12px">資料完整度 ${ctx.manifest.health.score}%（最後更新 ${esc((ctx.manifest.generatedAt||'').slice(0,16).replace('T',' '))} UTC）— 詳見「專案健檢」。</p>`:''}`;
}},

// ───────────── 進度看板 ─────────────
board: { title:'進度看板', icon:'🧱', pub:true, render(ctx){
  const p=ctx.project, lv=p.levels||[], zs=p.zones||[];
  if(need(ctx,'progress')) return `<h1>進度看板</h1>${missingBox(ctx,'progress')}`;
  const map={}; rows(ctx,'progress').forEach(r=>map[r['樓層']+'|'+r['區域']]=r);
  const opts=(p.statusOptions||[]);
  const legend = opts.map(o=>pill(o.label,o.light)).join(' ');
  let done=0,tot=0;
  const body = lv.map(f=>`<tr><td class="fl">${esc(f)}</td>${zs.map(z=>{ const r=map[f+'|'+z]; const s=r?r['狀態']:''; const l=light(s,p); if(r){tot++; if(l==='green')done++;}
    return `<td><div class="cell ${l}" data-f="${esc(f)}" data-z="${esc(z)}" title="${esc(r?.['備註']||'')}">${esc(s)||'·'}</div></td>`; }).join('')}</tr>`).join('');
  return `<h1>進度看板</h1><p class="sub">樓層 × 區域｜完工 ${done}/${tot} 格　${edit()?'（點格子可更新狀態）':''}</p>${saveBar(ctx)}<p>${legend}</p>
   <div class="tw"><table class="board"><thead><tr><th>樓層</th>${zs.map(z=>`<th>${esc(z)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}, bind(ctx,root,rerender){
  bindSave(ctx,root,rerender,['progress']);
  if(!edit()) return;
  root.querySelectorAll('.cell').forEach(c=>c.addEventListener('click',()=>{
    const f=c.dataset.f,z=c.dataset.z; const r=rows(ctx,'progress').find(x=>x['樓層']===f&&x['區域']===z)||{};
    const opts=['',...(ctx.project.statusOptions||[]).map(o=>o.label)];
    openModal(`<h2>${esc(f)}／${esc(z)}</h2>${fld('f_s','狀態',r['狀態']||'','text',opts)}${fld('f_n','備註',r['備註']||'')}
      <div class="bar2"><button id="ok">儲存</button><button class="ghost" id="no">取消</button></div>`);
    document.getElementById('no').onclick=closeModal;
    document.getElementById('ok').onclick=()=>{ const list=rows(ctx,'progress').filter(x=>!(x['樓層']===f&&x['區域']===z));
      if(val('f_s')) list.push({'樓層':f,'區域':z,'狀態':val('f_s'),'備註':val('f_n'),'更新日期':today()});
      saveSheet(ctx,'progress',list); closeModal(); rerender(); };
  }));
}},

// ───────────── 照片 ─────────────
photos: { title:'現場照片', icon:'📷', pub:true, render(ctx){
  const ph = ctx.manifest?.photos||[];
  if(!ph.length) return `<h1>現場照片</h1><div class="empty"><h2>尚無照片</h2><p>請把照片放進 <code>projects/${esc(ctx.code)}/photos/</code>，檔名格式：<code>2026-03-15_5F辦公區_冰水管吊架.jpg</code>（日期_位置_說明）。<br>上傳後系統會自動建立索引與縮圖。</p></div>`;
  const locs=[...new Set(ph.map(x=>x.location).filter(Boolean))].sort();
  const months=[...new Set(ph.map(x=>(x.date||'').slice(0,7)).filter(Boolean))].sort().reverse();
  return `<h1>現場照片（${ph.length}）</h1><div class="bar2"><select id="pl"><option value="">全部位置</option>${locs.map(l=>`<option>${esc(l)}</option>`).join('')}</select>
   <select id="pm"><option value="">全部月份</option>${months.map(l=>`<option>${l}</option>`).join('')}</select><input id="pq" placeholder="搜尋說明…"></div><div class="photos" id="pg"></div>`;
}, bind(ctx,root){
  const ph=(ctx.manifest?.photos||[]).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  if(!ph.length) return; const base=`projects/${encodeURIComponent(ctx.code)}/photos/`; const enc=s=>s.split('/').map(encodeURIComponent).join('/');
  const draw=()=>{ const l=root.querySelector('#pl').value,m=root.querySelector('#pm').value,q=root.querySelector('#pq').value.trim();
    const list=ph.filter(x=>(!l||x.location===l)&&(!m||(x.date||'').startsWith(m))&&(!q||(x.desc+x.name).includes(q)));
    root.querySelector('#pg').innerHTML=list.slice(0,300).map((x,i)=>`<figure data-i="${i}"><img loading="lazy" src="${base+enc(x.thumb||x.path)}" alt=""><figcaption><b>${esc(x.date||'')}</b> ${esc(x.location||'')}<br>${esc(x.desc||'')}</figcaption></figure>`).join('')+(list.length>300?`<p class="muted">僅顯示前 300 張，請用篩選縮小範圍。</p>`:'');
    root.querySelectorAll('#pg figure').forEach(f=>f.onclick=()=>{ const x=list[+f.dataset.i]; openModal(`<img class="big" src="${base+enc(x.path)}"><p><b>${esc(x.date||'')}</b> ${esc(x.location||'')} ${esc(x.desc||'')}</p><button class="ghost" onclick="document.getElementById('modal').click()">關閉</button>`,true); }); };
  ['#pl','#pm'].forEach(s=>root.querySelector(s).onchange=draw); root.querySelector('#pq').oninput=draw; draw();
}},

// ───────────── 施工日誌 ─────────────
diary: { title:'施工日誌', icon:'📝', render(ctx){
  if(need(ctx,'diary')) return `<h1>施工日誌</h1>${missingBox(ctx,'diary')}`;
  const list=rows(ctx,'diary').slice().sort((a,b)=>normDate(b['日期']).localeCompare(normDate(a['日期'])));
  const days=new Set(list.map(r=>r['日期'])).size, manday=list.reduce((a,r)=>a+num(r['出工人數']),0);
  return `<h1>施工日誌</h1><p class="sub">共 ${days} 天紀錄｜累計出工 ${manday} 人日</p>${saveBar(ctx)}
   <div class="bar2">${edit()?'<button id="add">＋ 新增今日日誌</button>':''}<input id="q" placeholder="搜尋內容／廠商…"></div>
   <div class="tw"><table><thead><tr>${SHEETS.diary.cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody id="tb">${list.map(r=>`<tr>${SHEETS.diary.cols.map(c=>`<td>${esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}, bind(ctx,root,rerender){ bindSave(ctx,root,rerender,['diary']);
  root.querySelector('#q')?.addEventListener('input',e=>{ const q=e.target.value; root.querySelectorAll('#tb tr').forEach(tr=>tr.style.display=tr.textContent.includes(q)?'':'none'); });
  root.querySelector('#add')?.addEventListener('click',()=>{
    openModal(`<h2>新增施工日誌</h2>${fld('d1','日期',today(),'date')}${fld('d2','天氣','晴')}${fld('d3','出工人數','','number')}${fld('d4','廠商')}
     <div class="fld"><label>施工內容</label><textarea id="d5"></textarea></div>${fld('d6','明日預定')}${fld('d7','問題')}${fld('d8','填寫人')}<div class="bar2"><button id="ok">儲存</button><button class="ghost" id="no">取消</button></div>`);
    document.getElementById('no').onclick=closeModal;
    document.getElementById('ok').onclick=()=>{ const r={'日期':val('d1'),'天氣':val('d2'),'出工人數':val('d3'),'廠商':val('d4'),'施工內容':val('d5'),'明日預定':val('d6'),'問題':val('d7'),'填寫人':val('d8')};
      saveSheet(ctx,'diary',[...rows(ctx,'diary'),r]); closeModal(); rerender(); }; });
}},

// ───────────── RFI/送審 ─────────────
rfi: { title:'RFI／送審', icon:'📨', render(ctx){
  if(need(ctx,'rfi')) return `<h1>RFI／送審</h1>${missingBox(ctx,'rfi')}`;
  const t=today(), all=rows(ctx,'rfi'), open=all.filter(r=>!isClosed(r['狀態']));
  const late=r=>!isClosed(r['狀態'])&&normDate(r['需回覆日期'])&&normDate(r['需回覆日期'])<t;
  return `<h1>RFI／送審</h1><p class="sub">共 ${all.length} 件｜未回覆 ${open.length}｜逾期 ${all.filter(late).length}</p>${saveBar(ctx)}
   <div class="bar2">${edit()?'<button id="add">＋ 新增</button>':''}<select id="ft"><option value="">全部類型</option>${[...new Set(all.map(r=>r['類型']))].map(x=>`<option>${esc(x)}</option>`).join('')}</select><label><input type="checkbox" id="op"> 只看未回覆</label></div>
   <div class="tw"><table><thead><tr>${SHEETS.rfi.cols.map(c=>`<th>${c}</th>`).join('')}${edit()?'<th></th>':''}</tr></thead><tbody id="tb">${all.map((r,i)=>`<tr class="${late(r)?'late':''}" data-t="${esc(r['類型'])}" data-o="${isClosed(r['狀態'])?0:1}">${SHEETS.rfi.cols.map(c=>`<td>${c==='狀態'?pill(r[c],isClosed(r[c])?'green':(late(r)?'red':'amber')):esc(r[c])}</td>`).join('')}${edit()?`<td>${isClosed(r['狀態'])?'':`<button class="ghost" data-i="${i}">結案</button>`}</td>`:''}</tr>`).join('')}</tbody></table></div>`;
}, bind(ctx,root,rerender){ bindSave(ctx,root,rerender,['rfi']);
  const f=()=>{ const t=root.querySelector('#ft').value, o=root.querySelector('#op').checked; root.querySelectorAll('#tb tr').forEach(tr=>tr.style.display=((!t||tr.dataset.t===t)&&(!o||tr.dataset.o==='1'))?'':'none'); };
  root.querySelector('#ft')?.addEventListener('change',f); root.querySelector('#op')?.addEventListener('change',f);
  root.querySelectorAll('button[data-i]').forEach(b=>b.onclick=()=>{ const l=rows(ctx,'rfi').map(r=>({...r})); l[+b.dataset.i]['狀態']='已回覆'; l[+b.dataset.i]['回覆日期']=today(); saveSheet(ctx,'rfi',l); rerender(); });
  root.querySelector('#add')?.addEventListener('click',()=>{ const types=ctx.presetTypes?.rfiTypes||['RFI','Submittal'];
    openModal(`<h2>新增 RFI／送審</h2>${fld('r1','編號',`${ctx.code.slice(-4)}-${String(rows(ctx,'rfi').length+1).padStart(3,'0')}`)}${fld('r2','類型','RFI','text',types)}${fld('r3','標題')}${fld('r4','系統','','text',['',...(ctx.project.systems||[])])}${fld('r5','提出日期',today(),'date')}${fld('r6','需回覆日期','','date')}${fld('r8','負責人')}
     <div class="bar2"><button id="ok">儲存</button><button class="ghost" id="no">取消</button></div>`);
    document.getElementById('no').onclick=closeModal;
    document.getElementById('ok').onclick=()=>{ saveSheet(ctx,'rfi',[...rows(ctx,'rfi'),{'編號':val('r1'),'類型':val('r2'),'標題':val('r3'),'系統':val('r4'),'提出日期':val('r5'),'需回覆日期':val('r6'),'回覆日期':'','狀態':'待回覆','負責人':val('r8'),'備註':''}]); closeModal(); rerender(); }; });
}},

// ───────────── 待辦／卡關 ─────────────
issues: { title:'待辦／卡關', icon:'🚧', render(ctx){
  if(need(ctx,'issues')) return `<h1>待辦／卡關</h1>${missingBox(ctx,'issues')}`;
  const t=today(), all=rows(ctx,'issues'); const late=r=>!isClosed(r['狀態'])&&normDate(r['期限'])&&normDate(r['期限'])<t;
  return `<h1>待辦／卡關</h1><p class="sub">未結 ${all.filter(r=>!isClosed(r['狀態'])).length}／共 ${all.length}｜逾期 ${all.filter(late).length}</p>${saveBar(ctx)}
   <div class="bar2">${edit()?'<button id="add">＋ 新增</button>':''}<select id="ft"><option value="">全部類別</option>${[...new Set(all.map(r=>r['類別']))].map(x=>`<option>${esc(x)}</option>`).join('')}</select><label><input type="checkbox" id="op" checked> 只看未結</label></div>
   <div class="tw"><table><thead><tr>${SHEETS.issues.cols.map(c=>`<th>${c}</th>`).join('')}${edit()?'<th></th>':''}</tr></thead><tbody id="tb">${all.map((r,i)=>`<tr class="${late(r)?'late':''}" data-t="${esc(r['類別'])}" data-o="${isClosed(r['狀態'])?0:1}">${SHEETS.issues.cols.map(c=>`<td>${c==='狀態'?pill(r[c],isClosed(r[c])?'green':(late(r)?'red':'amber')):esc(r[c])}</td>`).join('')}${edit()?`<td>${isClosed(r['狀態'])?'':`<button class="ghost" data-i="${i}">結案</button>`}</td>`:''}</tr>`).join('')}</tbody></table></div>`;
}, bind(ctx,root,rerender){ bindSave(ctx,root,rerender,['issues']);
  const f=()=>{ const t=root.querySelector('#ft').value, o=root.querySelector('#op').checked; root.querySelectorAll('#tb tr').forEach(tr=>tr.style.display=((!t||tr.dataset.t===t)&&(!o||tr.dataset.o==='1'))?'':'none'); };
  root.querySelector('#ft')?.addEventListener('change',f); root.querySelector('#op')?.addEventListener('change',f); f();
  root.querySelectorAll('button[data-i]').forEach(b=>b.onclick=()=>{ const l=rows(ctx,'issues').map(r=>({...r})); l[+b.dataset.i]['狀態']='已結案'; saveSheet(ctx,'issues',l); rerender(); });
  root.querySelector('#add')?.addEventListener('click',()=>{ const types=ctx.presetTypes?.issueTypes||['待辦','卡關','NCR'];
    openModal(`<h2>新增待辦／卡關</h2>${fld('i1','編號',`T-${String(rows(ctx,'issues').length+1).padStart(3,'0')}`)}${fld('i2','類別','待辦','text',types)}${fld('i3','事項')}${fld('i4','系統','','text',['',...(ctx.project.systems||[])])}${fld('i5','位置')}${fld('i6','負責人')}${fld('i7','期限','','date')}
     <div class="bar2"><button id="ok">儲存</button><button class="ghost" id="no">取消</button></div>`);
    document.getElementById('no').onclick=closeModal;
    document.getElementById('ok').onclick=()=>{ saveSheet(ctx,'issues',[...rows(ctx,'issues'),{'編號':val('i1'),'類別':val('i2'),'事項':val('i3'),'系統':val('i4'),'位置':val('i5'),'負責人':val('i6'),'期限':val('i7'),'狀態':'處理中','建立日期':today(),'備註':''}]); closeModal(); rerender(); }; });
}},

// ───────────── 月曆 ─────────────
schedule: { title:'月曆排程', icon:'📅', render(ctx){
  if(need(ctx,'schedule')) return `<h1>月曆排程</h1>${missingBox(ctx,'schedule')}`;
  return `<h1>月曆排程</h1>${saveBar(ctx)}<div class="bar2"><button class="ghost" id="pv">◀</button><b id="mt"></b><button class="ghost" id="nx">▶</button><button class="ghost" id="tdy">今天</button></div><div id="cal"></div>`;
}, bind(ctx,root,rerender){ bindSave(ctx,root,rerender,['schedule']);
  if(need(ctx,'schedule')) return; let d=new Date(); d.setDate(1);
  const draw=()=>{ const y=d.getFullYear(),m=d.getMonth(); root.querySelector('#mt').textContent=`${y} 年 ${m+1} 月`;
    const first=new Date(y,m,1).getDay(), n=new Date(y,m+1,0).getDate(); const ev=rows(ctx,'schedule'); let h=['日','一','二','三','四','五','六'].map(x=>`<div class="h">${x}</div>`).join('');
    for(let i=0;i<first;i++) h+='<div class="o"></div>';
    for(let day=1;day<=n;day++){ const ds=`${y}-${String(m+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      const list=ev.filter(r=>{ const a=normDate(r['日期']),b=normDate(r['結束日期'])||a; return a&&ds>=a&&ds<=b; });
      h+=`<div class="${ds===today()?'td':''}"><b>${day}</b>${list.slice(0,4).map(r=>`<div class="ev" title="${esc(r['項目']+' '+r['廠商']+' '+r['位置'])}">${esc(r['類別'])}·${esc(r['項目'])}</div>`).join('')}${list.length>4?`<div class="muted">+${list.length-4}</div>`:''}</div>`; }
    root.querySelector('#cal').innerHTML=`<div class="cal">${h}</div>`; };
  root.querySelector('#pv').onclick=()=>{d.setMonth(d.getMonth()-1);draw();}; root.querySelector('#nx').onclick=()=>{d.setMonth(d.getMonth()+1);draw();}; root.querySelector('#tdy').onclick=()=>{d=new Date();d.setDate(1);draw();}; draw();
}},

// ───────────── 計價 ─────────────
billing: { title:'計價進度(%)', icon:'💹', render(ctx){
  if(need(ctx,'billing')) return `<h1>計價進度</h1>${missingBox(ctx,'billing')}`;
  const b=rows(ctx,'billing'), ws=b.reduce((a,r)=>a+num(r['權重%']),0)||1, ov=b.reduce((a,r)=>a+num(r['權重%'])*num(r['累計完成%']),0)/ws;
  const prd=b.reduce((a,r)=>a+num(r['權重%'])*num(r['本期完成%']),0)/ws;
  return `<h1>計價進度（純百分比，不含金額）</h1><p class="sub">整體累計 <b>${ov.toFixed(1)}%</b>｜本期 +${prd.toFixed(1)}%｜權重合計 ${ws.toFixed(1)}%${Math.abs(ws-100)>0.5?' <b class="bad">（權重合計應為 100%）</b>':''}</p>
   <div class="tw"><table><thead><tr><th>項次</th><th>項目</th><th>對象</th><th class="right">權重%</th><th style="min-width:160px">累計完成</th><th class="right">累計%</th><th class="right">本期%</th><th>備註</th></tr></thead>
   <tbody>${b.map(r=>`<tr><td>${esc(r['項次'])}</td><td>${esc(r['項目'])}</td><td>${esc(r['對象'])}</td><td class="right">${esc(r['權重%'])}</td><td>${bar(num(r['累計完成%']))}</td><td class="right">${num(r['累計完成%']).toFixed(1)}</td><td class="right">${esc(r['本期完成%'])}</td><td>${esc(r['備註'])}</td></tr>`).join('')}</tbody></table></div>`;
}},

// ───────────── 自主檢查 ─────────────
selfcheck: { title:'自主檢查', icon:'✅', render(ctx){
  if(need(ctx,'selfcheck')) return `<h1>自主檢查</h1>${missingBox(ctx,'selfcheck')}`;
  const l=rows(ctx,'selfcheck'), ok=l.filter(r=>/^合格/.test(r['結果'])).length;
  return `<h1>自主檢查</h1><p class="sub">共 ${l.length} 筆｜合格率 ${l.length?Math.round(ok/l.length*100):0}%｜待改善 ${l.filter(r=>/不合格|待改善/.test(r['結果'])&&!isClosed(r['改善狀態'])).length}</p>
   <div class="tw"><table><thead><tr>${SHEETS.selfcheck.cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${l.map(r=>`<tr>${SHEETS.selfcheck.cols.map(c=>`<td>${c==='結果'?pill(r[c],/^合格/.test(r[c])?'green':'red'):esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}},

// ───────────── 文件 ─────────────
docs: { title:'圖說文件', icon:'🗂️', render(ctx){
  const d=ctx.manifest?.docs||{}, labels=ctx.manifest?.docLabels||{}, links=rows(ctx,'links');
  const keys=Object.keys(d).filter(k=>d[k].length);
  const base=`projects/${encodeURIComponent(ctx.code)}/docs/`; const enc=s=>s.split('/').map(encodeURIComponent).join('/');
  return `<h1>圖說文件</h1><p class="sub">GitHub 內的文件（單檔 &lt; 25MB 建議）＋ SharePoint／OneDrive 雲端連結</p>
  ${links.length?`<div class="card"><h2>☁ 雲端資料夾連結</h2>${links.map(r=>`<div style="padding:4px 0"><a href="${esc(r['網址'])}" target="_blank" rel="noopener">${esc(r['名稱'])}</a> ${pill(r['分類'],'gray')} <span class="muted">${esc(r['備註'])}</span></div>`).join('')}</div>`:''}
  ${keys.length? keys.map(k=>`<div class="card" style="margin-top:12px"><h2>${esc(labels[k]||k)}（${d[k].length}）</h2>${d[k].map(f=>`<div style="padding:3px 0"><a href="${base+enc(f.path)}" target="_blank">${esc(f.name)}</a> <span class="muted">${(f.size/1048576).toFixed(2)} MB · ${esc((f.modified||'').slice(0,10))}</span></div>`).join('')}</div>`).join('')
   : `<div class="empty" style="margin-top:12px"><h2>尚無文件</h2><p>請將文件放進 <code>projects/${esc(ctx.code)}/docs/&lt;分類資料夾&gt;/</code>；大檔請改放 SharePoint 並於 <code>data/links.csv</code> 登記連結。</p></div>`}`;
}},

// ───────────── 專案健檢 ─────────────
health: { title:'專案健檢／導入', icon:'🩺', team:true, render(ctx){
  const h=ctx.manifest?.health; const ph=(ctx.manifest?.photos||[]).length;
  const rowsHtml=Object.entries(SHEETS).map(([k,s])=>{ const n=ctx.data[k]?.length; const miss=ctx.data[k]===null;
    const cm=(ctx.manifest?.csv||{})[k]; return `<tr><td>${s.label}</td><td><code>data/${s.file}</code></td><td>${miss?'<span class="bad">未提供</span>':(n?`<span class="ok">${n} 筆</span>`:'<span class="muted">空白</span>')}</td><td>${esc(ctx.meta[k].src||'')}</td><td>${cm?.missingCols?.length?`<span class="bad">缺欄位：${cm.missingCols.join('、')}</span>`:''}</td></tr>`; }).join('');
  return `<h1>專案健檢／資料導入</h1><p class="sub">資料放進指定資料夾，網站才會顯示。這裡檢查每個模組是否就緒。</p>
  <div class="grid g4">${kpi((h?.score??'—')+(h?'%':''),'資料完整度', h&&h.score>=70?'green':'amber')}${kpi(ph,'照片數')}${kpi(Object.values(ctx.manifest?.docs||{}).reduce((a,x)=>a+x.length,0),'文件數')}${kpi(dirtyCount(ctx),'未同步變更',dirtyCount(ctx)?'amber':'')}</div>
  <h2 style="margin-top:14px">資料表狀態</h2><div class="tw"><table><thead><tr><th>模組</th><th>檔案位置</th><th>狀態</th><th>來源</th><th>欄位檢查</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
  ${h?.issues?.length?`<h2 style="margin-top:14px">待補項目</h2><div class="card">${h.issues.map(x=>`<div>• ${esc(x)}</div>`).join('')}</div>`:''}
  <h2 style="margin-top:14px">如何導入資料（3 步）</h2><div class="card"><ol>
   <li>在 GitHub 打開 <code>projects/${esc(ctx.code)}/</code>，依資料夾規範把 CSV／照片／文件拖曳上傳（<b>Add file → Upload files</b>）。</li>
   <li>Commit 後，GitHub Actions 約 1 分鐘自動重建索引（照片縮圖、文件清單、健檢分數）。</li>
   <li>重新整理本頁即可。也可在各頁按「匯出 CSV」，把網頁上修改的結果回存到 <code>data/</code>。</li></ol>
   <p class="muted">雲端同步：${gasOf(ctx.project)?'<span class="ok">已設定</span>':'尚未設定（可在 project.json 填 gasUrl，見 docs/04-雲端同步設定.md）'}</p></div>`;
}}
};
export const ORDER = ['home','board','photos','diary','rfi','issues','schedule','billing','selfcheck','docs','health'];
