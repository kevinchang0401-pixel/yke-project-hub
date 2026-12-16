# 03｜GitHub 部署（一次性）

1. GitHub 建立新 Repository（例如 `yke-project-hub`），把整個資料夾內容上傳（含隱藏檔 `.nojekyll`、`.github/`）。
2. **Settings → Pages**：Source 選 `Deploy from a branch`，Branch 選 `main` / `(root)` → Save。
3. **Settings → Actions → General → Workflow permissions** 選 *Read and write permissions*（讓自動索引能提交）。
4. 網址：
   - 外部看板：`https://<帳號>.github.io/<repo>/`（`index.html`，唯讀、僅開放 `public:true` 案件的看板與照片）
   - 內部完整版：`https://<帳號>.github.io/<repo>/team.html`
5. 更新版本：修改程式後同步改 `js/core.js` 的 `VER`、`sw.js` 的 `V`、兩個 html 的 `?v=` 查詢字串。

## ⚠ 資料保密（務必閱讀）
GitHub Pages 是**公開網站**：只要 Repo 是公開的，`projects/` 內所有檔案（含沒有 `public:true` 的案件）任何人知道網址都能下載。
`public` 旗標只控制「外部看板入口顯示什麼」，**不是**存取控管。因此：
- 客戶機密案件請使用**私有 Repo**（需 GitHub Team/Enterprise 才能發布私有 Pages），或改用 Cloudflare Pages + Cloudflare Access（Email 登入）、Azure Static Web Apps 等有登入驗證的託管。
- 公開 Repo 只放可對外的資料（看板、照片）；契約、單價、成本請放 SharePoint，僅以 `links.csv` 放連結。
