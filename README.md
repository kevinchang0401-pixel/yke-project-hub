# YKE 工程戰情中心（Project Hub）v5.0 — 全案件通用模板

純靜態網站（HTML + CSS + ES Modules，不需打包），一套程式服務 **EPC 統包、辦公大樓、無塵室、數據中心、土建、變電站** 等所有案件；
案件資料放在 `projects/<案號>/`，網站頂端下拉即可切換案件。

- `index.html`：外部看板（唯讀，只顯示 `public:true` 案件的看板與照片）
- `team.html`：內部完整版（總覽、看板、照片、日誌、RFI、待辦、月曆、計價％、自主檢查、文件、專案健檢）
- `projects/_TEMPLATE/`：新案件空白範本；`projects/DEMO-0001/`：範例案件（假資料，可刪）
- `tools/new_project.py`：一行指令建立新案件；`tools/build_index.py`：自動索引（Actions 會跑）
- `gas/Code.gs`：選用的 Google 試算表同步後端
- `docs/`：資料夾規範、新案 SOP、部署、雲端同步、功能藍圖

快速開始：先讀 `docs/03-GitHub-Pages-部署.md`（含**資料保密提醒**），再讀 `docs/01`、`docs/02`。
本機預覽：`python -m http.server 8000` 後開 `http://localhost:8000/team.html`。
