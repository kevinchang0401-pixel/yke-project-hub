# 02｜新案件建立 SOP（5 分鐘）

1. 在電腦執行（需安裝 Python 3）：
   ```
   python tools/new_project.py Y2260001 "XX 無塵室新建統包工程" --type cleanroom --client "客戶名" --pm "王經理" --floors B1:5 --start 2026-03-01 --end 2027-09-30
   ```
   `--type` 可選：`office_mep` 辦公大樓機電、`cleanroom` 無塵室、`datacenter` 數據中心、`epc_all` EPC 統包全系統、`civil` 土建、`substation` 變電站／特高壓。
   （類型內建該領域的系統、區域、狀態字詞與計價項目；可在 `config/presets.json` 新增自己的類型。）
2. 開啟 `projects/Y2260001/project.json`，確認 `levels`（樓層，由上到下）、`zones`（區域）、`systems`。
   需要對外看板時把 `"public": true`（只會開放 `publicModules` 內的頁面，預設為看板與照片）。
3. 請專案同仁依「01-資料夾與檔案規範」把 CSV／照片／文件放進對應資料夾。
4. 上傳 GitHub（網頁 Add file → Upload files 即可）。約 1 分鐘後 Actions 自動重建索引，案件出現在「案件總覽」。
5. 開啟「專案健檢」頁，依「待補項目」補齊資料，完整度到 100%。

沒有電腦環境時：直接複製整個 `projects/_TEMPLATE` 資料夾、改名為案號、編輯 `project.json` 即可。
