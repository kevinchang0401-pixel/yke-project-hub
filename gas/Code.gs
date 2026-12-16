/**
 * YKE 工程戰情中心｜通用雲端同步後端（Google Apps Script）— 多案件共用一支
 * 用途：讓同事在網頁修改（進度格、日誌、RFI、待辦…）後「暫存並同步」，所有人重新整理即看到最新。
 * 安裝：建立 Google 試算表 → 擴充功能 → Apps Script → 貼上本檔 → 專案設定 → 指令碼屬性 新增 WRITE_TOKEN=（自訂寫入密碼）
 *       → 部署 → 新增部署 → 網頁應用程式（執行身分：我；存取：任何人）→ 複製 /exec 網址 → 填入 project.json 的 gasUrl
 * 更新程式：管理部署作業 → 編輯 → 新版本 → 部署（網址不變）。
 * 資料表命名：<案號>__<表名>（例如 Y2260001__issues）。寫入前自動備份上一版為 __prev。
 * 安全：讀取只需知道網址；寫入需 WRITE_TOKEN。機密資料請勿放在公開 Repo/公開網址。
 */
function _out(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function _ss(){ return SpreadsheetApp.getActiveSpreadsheet(); }
function _name(p,s){ return String(p).replace(/[^\w\-]/g,'_') + '__' + String(s).replace(/[^\w\-]/g,'_'); }

function doGet(e){
  try{
    var a = (e.parameter.action||'ping');
    if(a==='ping') return _out({ok:true, time:new Date().toISOString()});
    if(a==='getTable'){
      var sh = _ss().getSheetByName(_name(e.parameter.project, e.parameter.sheet));
      if(!sh || sh.getLastRow()<2) return _out({ok:true, rows:[]});
      var v = sh.getDataRange().getDisplayValues(), h = v[0];
      return _out({ok:true, rows: v.slice(1).map(function(r){ var o={}; h.forEach(function(c,i){ o[c]=r[i]; }); return o; })});
    }
    return _out({ok:false, error:'unknown action'});
  }catch(err){ return _out({ok:false, error:String(err)}); }
}

function doPost(e){
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try{
    var b = JSON.parse(e.postData.contents);
    var tok = PropertiesService.getScriptProperties().getProperty('WRITE_TOKEN');
    if(!tok) return _out({ok:false, error:'後端尚未設定 WRITE_TOKEN'});
    if(b.token !== tok) return _out({ok:false, error:'寫入密碼錯誤 (token)'});
    if(b.action !== 'saveTable') return _out({ok:false, error:'unknown action'});
    var name = _name(b.project, b.sheet), ss = _ss(), sh = ss.getSheetByName(name);
    if(sh){ var prev = ss.getSheetByName(name+'__prev'); if(prev) ss.deleteSheet(prev); sh.copyTo(ss).setName(name+'__prev'); sh.clearContents(); }
    else sh = ss.insertSheet(name);
    var cols = b.cols || [];
    var out = [cols].concat((b.rows||[]).map(function(r){ return cols.map(function(c){ return r[c]==null?'':String(r[c]); }); }));
    sh.getRange(1,1,out.length,cols.length).setNumberFormat('@').setValues(out);
    sh.setFrozenRows(1);
    return _out({ok:true, rows:(b.rows||[]).length});
  }catch(err){ return _out({ok:false, error:String(err)}); }
  finally{ lock.releaseLock(); }
}
