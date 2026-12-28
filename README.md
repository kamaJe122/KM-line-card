# KM 電子名片（KM-line-card）

任何人都能用 **Google** 或 **LINE** 帳號登入，填寫名片資料後，產生一張可以在 LINE 轉傳的 **Flex Message 電子名片**。資料存在 Firebase 雲端，換手機也找得回來。

## 製作規範（依 Notion「APP 製作規範」）

| 規範 | 這個網站的做法 |
|---|---|
| 名稱前綴 KM | 網站名稱「KM 電子名片」 |
| GitHub Actions 建置、發佈 Releases、程式內更新 | push main 自動測試＋部署；升版號自動發佈 Release；網頁開著時偵測到新版會顯示「有新版本，點這裡更新」 |
| 設定頁分區塊＋總覽 | `/account`：總覽 → 一般、隱私、資料、更新、關於 |

## 開發進度

| 階段 | 內容 | 狀態 |
|---|---|---|
| 1 | 專案骨架、Firebase 設定、Security Rules 與測試 | ✅ 完成 |
| 2 | Google 登入 + 名片編輯 + Firestore 存取 | ✅ 完成 |
| 3 | 公開名片頁 + Flex Message 預覽 | ✅ 完成 |
| 4 | LIFF 整合 + LINE 登入（Cloud Function）+ shareTargetPicker | ✅ 程式完成（待設定 LINE Developers） |
| 5 | 帳號合併、刪除資料、隱私權頁 | ✅ 完成（隱私權頁聯絡方式待填） |
| 6 | 部署到 Firebase Hosting | ✅ GitHub Actions 自動部署 |

---

## 架構圖

```mermaid
flowchart LR
    subgraph 使用者端
        B[外部瀏覽器<br/>Safari / Chrome]
        L[LINE App 內<br/>LIFF 瀏覽器]
    end

    subgraph Firebase
        H[Hosting<br/>Vite + React 網站]
        A[Authentication]
        F[(Firestore<br/>users / cards / accounts)]
        S[(Storage<br/>大頭照、Logo)]
        CF[Cloud Functions<br/>asia-east1]
    end

    LINEAPI[LINE Platform<br/>/oauth2/v2.1/verify]

    B -->|開網頁| H
    L -->|liff.line.me/LIFF_ID?card=xxxx| H
    B -->|Google 登入| A
    L -->|liff.getIDToken| CF
    CF -->|驗證 ID token| LINEAPI
    CF -->|查 accounts 對應表<br/>createCustomToken 隨機 uid| A
    H -->|讀寫名片| F
    H -->|上傳圖片| S
    CF -->|寫 accounts 對應表| F
```

### LINE 登入流程（Custom Token）

```mermaid
sequenceDiagram
    participant U as 使用者（LINE App）
    participant W as 網站（LIFF）
    participant CF as Cloud Function lineLogin
    participant LINE as LINE Platform
    participant FA as Firebase Auth

    U->>W: 打開 LIFF 網址
    W->>W: liff.init() → liff.getIDToken()
    W->>CF: HTTPS 傳 ID token（不傳 userId！）
    CF->>LINE: POST /oauth2/v2.1/verify（id_token + client_id）
    LINE-->>CF: { sub: "Uxxxx", name, picture }
    CF->>CF: 查 accounts/line:{sub}<br/>有 → 用原本的 uid；沒有 → 產生隨機 uid 並寫入對應表
    CF->>FA: createCustomToken(uid)
    CF-->>W: custom token
    W->>FA: signInWithCustomToken()
    FA-->>W: 登入成功
```

> ⚠️ 後端只相信 LINE 驗證過的 ID token，**不接受前端直接傳來的 userId 或 profile**（那些可以被偽造）。
>
> 🔒 uid 一律是隨機產生的，**LINE userId 不會出現在 uid 裡**，所以公開名片上的 `ownerUid` 不會洩漏 LINE userId；「LINE ↔ uid」只存在不公開的 `accounts` 表。

---

## 資料結構（Firestore）

```
users/{uid}        → { displayName, providers: [], createdAt, updatedAt }
cards/{cardId}     → { ownerUid, name, title, company, bio, phone, email,
                       website, address, mapUrl, avatarUrl, logoUrl, themeColor,
                       template, buttons[], createdAt, updatedAt }
accounts/{key}     → { uid }      // key 例如 "line:Uxxxx"、"google:xxxx"
private/maps       → { key }      // Google 地圖金鑰，只有 Cloud Function 讀得到
mapsUse/{uid}      → { day, n }   // 今天按了幾次「幫我找」
```

- `cardId` 是 8 碼隨機短碼（不用 uid）
- 安全規則（`firestore.rules`、`storage.rules`）：

| 集合 | 讀 | 寫 |
|---|---|---|
| `cards` | 任何人 | 只有 `ownerUid` 本人（並驗證欄位白名單、https 網址、按鈕 ≤ 3） |
| `users` | 本人 | 本人只能改 `displayName`；`providers` 由 Cloud Function 寫 |
| `accounts` | 本人自己的對應 | **一律禁止**（只能由 Cloud Function 寫） |
| `private`、`mapsUse` | **一律禁止** | **一律禁止**（只能由 Cloud Function 讀寫） |
| Storage `cards/{uid}/*` | 單張圖：任何人；列出資料夾：本人 | 本人；只收 jpeg/png/webp、2MB 以內 |

---

## 本機開發（Firebase Emulator）

需要：Node.js 22、Java 17 以上（Emulator 需要）。

```bash
npm install
npm --prefix functions install
cp .env.example .env          # 本機開發保持 VITE_USE_EMULATOR=true 即可

# 終端機 1：啟動 Emulator（Auth / Firestore / Functions / Storage）
npm run emulators              # Emulator 管理介面：http://localhost:4000

# 終端機 2：啟動網站
npm run dev                    # http://localhost:5173

# 全部測試（Security Rules、Cloud Functions、Flex Message；會自動開關 Emulator）
npm test
```

> 💡 Emulator 模式下，瀏覽器 console 可以用 `__emulatorGoogleSignIn('id', '姓名', 'a@b.com')` 直接登入假 Google 帳號（自動化測試用；正式環境不會有這個函式）。

Emulator 用的是 `demo-line-card` 這個假專案，不會碰到正式資料；資料會在關閉時存到 `emulator-data/`（已加入 .gitignore）。

---

## 🙋 你需要自己動手的部分

### A. Firebase 專案

1. 到 [Firebase 主控台](https://console.firebase.google.com/) → 新增專案（例如 `km-line-card`）。
2. **升級 Blaze 方案（隨用隨付）**：左下角「升級」→ 選 Blaze → 綁定信用卡。
   Cloud Functions 和 Storage 需要 Blaze；這個規模的用量通常落在免費額度內。
3. **設定預算警示**（避免意外帳單）：
   [Google Cloud 主控台 → 帳單 → 預算與快訊](https://console.cloud.google.com/billing/budgets) → 建立預算 → 金額例如 NT$300 → 在 50%、90%、100% 時寄信通知。
   （預算警示只會通知，不會自動停用服務。）
4. 開啟服務：
   - **Authentication** → 開始使用 → 登入方式 → 啟用「Google」。
   - **Firestore Database** → 建立資料庫 → 位置選 `asia-east1（台灣）` → 正式模式。
   - **Storage** → 開始使用 → 位置同上。
5. 專案設定 → 一般 → 你的應用程式 → 新增「網頁應用程式」→ 把 `firebaseConfig` 的值填進 `.env`。
6. 在本機把專案綁上去：
   ```bash
   npx firebase login
   npx firebase use --add      # 選你的專案，別名打 default
   ```

### A-2. 自動部署（GitHub Actions）

```
push 到 main ──▶ 測試（lint、build、Security Rules）──▶ 部署到 https://km-line-card.web.app
                └▶ package.json 版本號是新的 → 自動建立 GitHub Release（附網站檔案 zip）
```

一次性設定（只用瀏覽器）：

1. Firebase 主控台 → Hosting → 開始使用（一路按下一步，不用跑指令）。
2. [Google Cloud → IAM → 服務帳戶](https://console.cloud.google.com/iam-admin/serviceaccounts?project=km-line-card) → 建立 `github-deployer`，角色：
   **Firebase 管理員**（Firebase Admin）、**服務帳戶使用者**（Service Account User）、**服務使用情形消費者**（Service Usage Consumer）。
3. 該服務帳戶 → 金鑰 → 新增金鑰 → JSON → 下載。
4. GitHub repo → Settings → Secrets and variables → Actions → New repository secret：
   名稱 `FIREBASE_SERVICE_ACCOUNT`，內容貼上整個 JSON。之後**刪掉電腦裡下載的 JSON 檔**。
5. GitHub → Actions → 「部署到 Firebase」→ Run workflow。

> 想在自己電腦手動部署也可以：建立 `.env`（`VITE_USE_EMULATOR=false`）→ `npx firebase login` → `npm run deploy:web`。

### B. LINE Developers

1. 登入 [LINE Developers](https://developers.line.biz/console/) → **Create a new provider**（例如你的名字或公司）。
2. 在 Provider 下 **Create a LINE Login channel**：
   - App types 勾 **Web app**
   - 填 Channel name、說明、Email、隱私權政策網址（第 5 階段完成後填 `https://你的網址/privacy`）
3. 進入頻道 → **Basic settings** → 記下 **Channel ID**（Cloud Function 驗證 ID token 用）。
4. 頻道 → **LIFF** 分頁 → **Add**：
   - Size：**Full**
   - Endpoint URL：部署後的網址（例如 `https://km-line-card.web.app/`）；本機測試時可以先填 ngrok 等 https 網址
   - Scopes：勾 **openid**、**profile**、**chat_message.write**
   - **Share target picker：打開（On）**
   - 建好後記下 **LIFF ID**

### C. 填寫設定（GitHub，不用改程式）

GitHub repo → **Settings → Secrets and variables → Actions → Variables 分頁 → New repository variable**：

| Name | Value |
|---|---|
| `LIFF_ID` | LIFF ID（例如 `2001234567-AbCdEfGh`） |
| `LINE_CHANNEL_ID` | LINE Login 頻道的 Channel ID（例如 `2001234567`） |

新增後到 Actions → 「部署到 Firebase」→ Run workflow，重新部署一次。
本機開發則寫在 `.env`（`VITE_LIFF_ID`）與 `functions/.env`（`LINE_CHANNEL_ID`），範本見 `.env.example`、`functions/.env.example`。

### C-2. 開啟 Cloud Functions 需要的 API 與權限（Google Cloud 主控台）

1. **開啟 API（一個連結全部開）**：
   [點這裡開啟 7 個 API](https://console.cloud.google.com/flows/enableapi?apiid=cloudfunctions.googleapis.com,cloudbuild.googleapis.com,artifactregistry.googleapis.com,run.googleapis.com,eventarc.googleapis.com,pubsub.googleapis.com,iamcredentials.googleapis.com&project=km-line-card) → 確認專案是 km-line-card → 下一步 → 啟用。
2. **部署帳號加權限**：[IAM](https://console.cloud.google.com/iam-admin/iam?project=km-line-card) → `github-deployer` 那一列按 ✏️ → 新增角色：
   **Cloud Functions 管理員**、**Cloud Run 管理員**、**Artifact Registry 管理員**、**Cloud Build 編輯者**。
3. **LINE 登入簽發權限**：同一頁找 `數字-compute@developer.gserviceaccount.com`（Compute Engine 預設服務帳戶；
   要先完成步驟 1，它才會出現）→ ✏️ → 新增角色 **服務帳戶憑證建立者**（Service Account Token Creator）。
   ↳ 少了這個，LINE 登入會出現「伺服器發生錯誤」。
4. GitHub → Actions → 「部署到 Firebase」→ **Run workflow**。

### C-3. 地址旁的「幫我找」（選用）

```
地址 ──▶ Cloud Function findPlace ──（地圖金鑰）──▶ Google 地圖 ──▶ 對準那一家的連結
```

不設定也可以用：把 Google 地圖「分享」的連結貼進「Google 地圖連結」，點地址就會打開那一家。

1. 先完成 C-2（Cloud Functions 要部署成功）。
2. 取得金鑰：[Maps Demo Key](https://mapsplatform.google.com/maps-demo-key/)（免費、不用信用卡，一天 100 次）。
   使用的人變多時，換成 Google Cloud 的正式金鑰，並啟用「Maps Grounding Lite API」。
3. Firebase 主控台 → Firestore Database → 資料 → 新增集合 `private` → 文件 ID `maps` → 欄位 `key`（字串）貼上金鑰。
   金鑰只放在這裡，不要放進程式碼或 GitHub。

每個人一天最多 10 次，全部的人一天 90 次（`functions/src/maps.ts` 最上面可以改）。

### D. 上線前

1. LINE Developers → LINE Login 頻道 → 頂端狀態從 **Developing** 改成 **Published**
   （Developing 狀態下只有頻道管理員和測試人員能登入）。
2. Firebase 主控台 → Authentication → 設定 → **授權網域** → 加入正式網址（例如 `km-line-card.web.app`、自訂網域）。
3. 填好隱私權政策中的營運者名稱與聯絡方式（`src/pages/PrivacyPage.tsx` 最上面的 `OPERATOR`、`CONTACT`）。
4. LIFF App 的 Endpoint URL 填 `https://km-line-card.web.app/`。

---

## 專案結構

```
km-line-card/
├─ src/
│  ├─ components/      共用元件（Layout 等）
│  ├─ pages/           各頁面（/、/edit、/account、/privacy）
│  ├─ lib/             firebase、登入、LIFF、Flex、vCard、帳號、驗證、草稿、圖片、更新檢查
│  └─ types/card.ts    名片資料型別
├─ functions/          Cloud Functions：lineLogin、linkLine、unlinkLine、syncProviders、deleteMyData、findPlace
├─ tests/              Security Rules、Flex Message 測試
├─ functions/test/     帳號合併、刪除資料、幫我找地點測試（Emulator）
├─ .github/workflows/  自動測試、部署、發佈 Release
├─ firestore.rules
├─ storage.rules
├─ firebase.json       Hosting / Emulator 設定
└─ .env.example
```
