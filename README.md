# 停車位抽籤工作台

純本機 JavaScript、無第三方執行期依賴的靜態網站。資料不會傳到伺服器。設定頁編輯 JSON，各樓層有獨立頁籤；可載入 SVG、點選車位編輯，以及切換相鄰關係與結果圖層。

## 執行

需要 Node.js 22（測試、建置）與 Python 3（開發伺服器）。

```sh
npm run dev
# 開啟 http://localhost:5173
npm test
npm run build
```

部署 dist/ 即可。GitHub Settings → Pages → Source 選 GitHub Actions；main 通過測試後自動部署。所有路徑皆為相對路徑，支援 repository Pages 子路徑。

## 資料格式

完整範例在 examples/parking.json 與 examples/demand.json。初次開啟自動載入虛構範例與對應的 `examples/B1.svg`、`examples/B2.svg`。每層採「王」字形車道，共六區、60 位：上下 A／F 區各 13 個單排面壁車位（01、02、12、13 為一般，其餘為重機）；B／D 區各 7 位，含 2 個合併加寬的無障礙位；C／E 區各兩排、每排 5 位。C06–C10 與 E01–E05 為充電位。範例電梯口位於 B06／D01 之間；喜好順序依沿車道行走的距離分級，跨橫向車道時須經中央縱向車道繞行，每約一個車位寬度為一級，相近距離可並列（例如 D03 與 F01）。在距離排序上，重機位加 100、充電位加 200、無障礙位加 300，一般車位維持原值；多屬性車位加總各屬性偏移。範例含充電、無障礙、重機車位及不同喜好順序，每層有 36 戶、共 72 筆需求，可觀察多輪抽籤與未分配結果。

車位設定：`vehicleTypes` 將車種名稱對應必要屬性物件陣列（例如 `"充電": [{"name": "充電", "emoji": "⚡"}]`，`emoji` 可省略），必須包含 `普通: []`。`floors` 包含不同字串 `id`、選填 `name` 及非空 `slots`。車位有字串 `id`、字串陣列 `attributes`（例如 `["充電"]`）、非負整數 `preference`，以及選填陣列 `leftRight`、`frontBack`（各最多兩個同樓層車位 ID，不要求雙向宣告）。車位 ID 在樓層內唯一，跨樓層可重用；喜好順序從 0 開始，允許並列或跳號。

需求設定：`floors: [{id, users: [{id, requests: [{plate, type}]}]}]`。`type` 可省略，預設為「普通」；明確指定的車種必須存在於 `vehicleTypes`，空字串或 `null` 無效。使用人 ID 在各樓層內唯一；需求陣列順序代表第一、第二等需求。無需求的樓層可省略。

車格底色由 JavaScript 按所有樓層的不同屬性組合動態分配，相同組合同色、不同組合異色，屬性順序不影響顏色。修改屬性後重新計算；SVG 車格原有底色會被覆蓋，新增或移除組合時其他組合的顏色也可能改變。

平面圖的屬性有 emoji 時顯示 emoji，否則顯示名稱；無屬性時不顯示文字。車位可透過 Ctrl／⌘ 點擊增減選取；多選時僅能統一修改屬性與喜好順序，未修改的欄位保留原值，修改屬性則取代所有選取車位的屬性，也可清空。切換樓層或套用設定會清除選取。車位編輯器以複選下拉選單選擇屬性，選項來自所有樓層的車位屬性與車種必要屬性。emoji 統一定義於 `vehicleTypes` 的必要屬性物件，車位僅保存屬性名稱；依 `name` 匹配，不受 emoji 影響。

平面圖右側提供垂直排列的「+／−／=」按鈕，可縮放（50%–800%）或以「=」重設為符合寬度（100%），放大後可在圖內捲動，或拖曳非車位區域來平移圖面。各樓層分別保留縮放倍率。

SVG 每個車位用 `<g data-slot-id="B1-01">…</g>` 或元素 `id` 對應車位，應提供 viewBox。每樓層分別載入；必須涵蓋該樓層全部車位。匯入會以白名單移除腳本、樣式、外部參照等內容，複雜 SVG 可能需要先簡化。未載入 SVG 時自動產生網格圖。金色線為左右關係，藍色線為前後關係。

## 分配規則

每個樓層獨立，逐輪以 Fisher–Yates 洗牌決定本輪使用人順位，隨機索引來自 Web Crypto 並以 rejection sampling 避免取模偏差。依順位從剩餘且完全涵蓋車種屬性的車位中選最小 preference；若沒有符合需求的車位，則從所有剩餘車位中選最小 preference，即使不符合需求屬性也會分配。喜好順序並列時可隨機或按 ID，不比較屬性數量。普通沒有必要屬性，因此從所有剩餘車位依 preference 選擇。車位耗盡即停止該樓層分配與後續輪次抽籤；剩餘需求仍列入結果為未分配，尚未抽籤輪次的順位為 `null`（表格顯示「—」），已抽出的本輪順位保留。其他樓層仍獨立處理。這版依最新規則，不做同戶相鄰最佳化。

結果表格各欄標題可點擊排序，再次點擊切換升冪／降冪；輪次、順位按數值排序，其餘欄位採自然排序，未分配車位始終置底。排序僅影響顯示，不改變匯出的抽籤紀錄。

套用設定、編輯車位或重新抽籤會清除舊結果。匯出結果含當次設定、需求、規則、時間與每輪順位（含未分配記錄）。車位與需求匯出以編輯區內容為準，會先套用設定並清除結果；需要保存抽籤結果時請先匯出完整結果。

資料與 SVG 僅存在記憶體，重新整理會遺失；請下載備份。SVG 不包含在結果 JSON 中，需保留原始檔案。純前端無法阻止操作者修改程式或重抽，也不提供多人同步或可驗證公平性的證明。請勿將真實個資提交到 repository。

## License

Licensed under the GNU General Public License version 3 only (`GPL-3.0-only`). See [LICENSE](LICENSE).

## 開發檢查

先執行 `npm ci` 安裝鎖定版本的開發工具，再安裝 pre-commit 並啟用 Git hook：

```sh
python3 -m pip install pre-commit
pre-commit install
pre-commit run --all-files
```

每次 commit 會使用本專案的 Prettier 自動格式化文字檔，並以 ESLint 檢查 JavaScript。若格式被修改，請檢閱、重新 stage 後再 commit。新增的設定檔必須先加入 Git，才會被 `--all-files` 納入。

也可直接執行 `npm run lint`、`npm run format:check` 或 `npm run format`。CI 使用相同工具檢查全專案，再執行測試與建置。格式規範為兩空格縮排、JavaScript 單引號與尾逗號；LICENSE 與自動產生的 lockfile 不做格式化。

## 自動版本發布

Release Please 在 `main` 更新或手動執行 workflow 時，依 Conventional Commits 建立及更新 release PR。合併 release PR 後會建立版本 tag 與 GitHub Release；Node 策略會同步更新 `package.json`、`package-lock.json`、`CHANGELOG.md` 與版本 manifest。不會發布到 npm，Pages 維持原有部署流程。

目前以 `0.1.0` 為版本基準。後續提交使用 `feat: ...`（功能）、`fix: ...`（修正），破壞性變更使用 `feat!: ...` 或 `BREAKING CHANGE:` footer；`chore:` 與純格式調整通常不會單獨觸發版本 PR。Squash merge 時也需保留符合格式的 PR 標題或最終 commit 訊息。

GitHub Settings → Actions → General 必須允許 GitHub Actions 建立及核准 pull requests。預設使用 `GITHUB_TOKEN`；它建立的 release PR 不會自動觸發其他 Actions workflow。若需要 release PR 自動執行現有 CI，可設定 `RELEASE_PLEASE_TOKEN` secret，使用具備此 repo Contents、Issues、Pull requests 讀寫權限的 token。未設定時可由管理者在 Actions 的 Check and deploy Pages 選擇 release PR 分支手動執行 CI；發布 workflow 也支援 `workflow_dispatch`。此限制與 token 設定見 [Release Please 官方說明](https://github.com/googleapis/release-please-action#other-actions-on-release-please-prs)。
