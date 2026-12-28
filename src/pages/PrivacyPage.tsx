// ─────────────────────────────────────────────────────────────
// 隱私權政策 /privacy（草稿）
// ⚠️ 上線前請填寫 CONTACT 的聯絡方式，並請法律專業人士確認內容
// ─────────────────────────────────────────────────────────────
import { Link } from 'react-router-dom'

/** 請填寫：營運者名稱與聯絡方式 */
const OPERATOR = '【請填寫：營運者名稱】'
const CONTACT = '【請填寫：聯絡 Email】'
const UPDATED = '2026 年 12 月 9 日'

export default function PrivacyPage() {
  return (
    <article className="panel prose">
      <h1>隱私權政策</h1>
      <p className="muted small">最後更新：{UPDATED}</p>

      <p>
        「KM 電子名片」（以下簡稱「本服務」）由 {OPERATOR} 營運。我們重視你的個人資料保護，並依《個人資料保護法》說明本服務如何蒐集、使用與保存你的資料。
      </p>

      <h2>一、我們蒐集哪些資料</h2>
      <table>
        <thead>
          <tr><th>類別</th><th>內容</th><th>來源</th></tr>
        </thead>
        <tbody>
          <tr><td>登入資料</td><td>Google：名稱、Email、大頭貼；LINE：名稱、大頭貼、LINE 使用者識別碼</td><td>你選擇登入時由 Google／LINE 提供</td></tr>
          <tr><td>名片內容</td><td>姓名、職稱、公司、介紹、電話、Email、網站、地址、地圖連結、大頭照、Logo、主題色、自訂按鈕</td><td>你自行填寫與上傳</td></tr>
          <tr><td>技術資料</td><td>瀏覽器類型、登入時間等系統紀錄</td><td>Firebase 自動記錄</td></tr>
        </tbody>
      </table>
      <p>我們<b>不會</b>讀取你的 LINE 好友名單或聊天內容，也不會用你的帳號主動傳送訊息。只有在你按下「轉傳這張名片」時，才會由你自己選擇要傳給誰。</p>

      <h2>二、使用目的</h2>
      <ul>
        <li>確認你的身分，讓你可以編輯自己的名片。</li>
        <li>產生並顯示你的電子名片，讓你轉傳給其他人。</li>
        <li>維護服務安全、排除錯誤。</li>
      </ul>
      <p>你按「幫我找」時，公司名稱和地址會送給 <b>Google 地圖</b>查詢店家位置；沒按就不會送出。</p>
      <p>我們不會將你的資料出售、出租，或用於廣告行銷。</p>

      <h2>三、哪些資料是公開的</h2>
      <p>
        <b>名片內容是公開的</b>：任何拿到名片連結的人都能看到你填寫的名片內容（這是名片的用途）。請只填寫你願意公開的資訊。登入資料（Email、LINE 識別碼等）不會顯示在名片上。
      </p>

      <h2>四、存放位置與保存期間</h2>
      <ul>
        <li>資料存放於 Google 的 <b>Firebase</b> 服務（Authentication、Cloud Firestore、Cloud Storage），主要機房位於台灣（asia-east1）。</li>
        <li>資料會保存到你刪除帳號為止。</li>
        <li>Firebase 依 Google 的安全措施保護資料，傳輸過程全程使用 HTTPS 加密。</li>
      </ul>

      <h2>五、你的權利與如何刪除</h2>
      <p>依《個人資料保護法》第 3 條，你可以查詢、閱覽、取得複本、補充或更正、停止使用、刪除你的個人資料：</p>
      <ul>
        <li><b>查詢與更正</b>：登入後到 <Link to="/edit">編輯名片</Link> 修改。</li>
        <li><b>取得複本</b>：到 <Link to="/account#data">我的帳號 → 資料</Link> 按「匯出我的資料」。</li>
        <li><b>刪除</b>：到 <Link to="/account#data">我的帳號 → 資料</Link> 按「刪除我的所有資料」，經二次確認後，會立即刪除名片、圖片、登入綁定與帳號，<b>無法復原</b>。</li>
        <li>也可以來信要求，我們會在 30 天內處理。</li>
      </ul>

      <h2>六、第三方服務</h2>
      <ul>
        <li>Google Firebase：<a href="https://firebase.google.com/support/privacy" target="_blank" rel="noreferrer">Firebase 隱私權與安全性</a></li>
        <li>LINE：<a href="https://line.me/zh-hant/terms/policy/" target="_blank" rel="noreferrer">LINE 隱私權政策</a></li>
      </ul>

      <h2>七、政策修訂</h2>
      <p>本政策如有修訂，會公告於本頁並更新「最後更新」日期。</p>

      <h2>八、聯絡我們</h2>
      <p>對本政策或你的個人資料有任何問題，請聯絡：{CONTACT}</p>
    </article>
  )
}
