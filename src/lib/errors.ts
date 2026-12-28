// ─────────────────────────────────────────────────────────────
// 把 Firebase／瀏覽器錯誤轉成給使用者看的中文提示
// 原始錯誤仍會印到 console 方便除錯，但畫面上一定要有中文
// ─────────────────────────────────────────────────────────────

const MESSAGES: Record<string, string> = {
  // Auth
  'auth/popup-closed-by-user': '登入視窗被關閉了，請再試一次。',
  'auth/cancelled-popup-request': '登入已取消，請再試一次。',
  'auth/popup-blocked': '瀏覽器擋住了登入視窗，正在改用整頁跳轉登入…',
  'auth/network-request-failed': '網路連線失敗，請確認網路後再試一次。',
  'auth/too-many-requests': '嘗試次數太多，請稍後再試。',
  'auth/user-disabled': '這個帳號已被停用。',
  'auth/unauthorized-domain': '這個網址還沒加入 Firebase 授權網域，請聯絡網站管理員。',
  'auth/operation-not-allowed': 'Firebase 尚未啟用這種登入方式，請聯絡網站管理員。',
  'auth/web-storage-unsupported': '瀏覽器關閉了儲存功能（可能是無痕模式），無法登入。',
  'auth/internal-error': '登入時發生內部錯誤，請重新整理後再試。',
  'auth/account-exists-with-different-credential': '這個 Email 已經用其他方式登入過，請改用原本的登入方式。',
  // Firestore
  'permission-denied': '沒有權限執行這個動作（可能是登入過期，請重新登入）。',
  'unavailable': '暫時連不上伺服器，請確認網路後再試一次。',
  'deadline-exceeded': '伺服器回應太慢，請再試一次。',
  'not-found': '找不到資料，可能已經被刪除。',
  'resource-exhausted': '使用量已達上限，請稍後再試。',
  'unauthenticated': '請先登入。',
  // Storage
  'storage/unauthorized': '沒有權限上傳這個檔案（只接受 2MB 以內的 JPG／PNG 圖片）。',
  'storage/canceled': '上傳已取消。',
  'storage/quota-exceeded': '儲存空間已滿，請聯絡網站管理員。',
  'storage/retry-limit-exceeded': '上傳逾時，請確認網路後再試一次。',
  'storage/unknown': '上傳時發生未知錯誤，請再試一次。',
  // 帳號綁定
  'auth/credential-already-in-use': '這個 Google 帳號已經是另一個帳號了。請先用 Google 登入，從那邊綁定 LINE；或先刪除其中一個帳號的資料。',
  'auth/provider-already-linked': '已經綁定過 Google 了。',
  'auth/requires-recent-login': '為了安全，請先登出再重新登入，然後再試一次。',
  'auth/invalid-custom-token': 'LINE 登入憑證無效，請再試一次。',
  // Cloud Functions
  'functions/not-found': '伺服器功能還沒部署完成，請稍後再試。',
  'functions/unavailable': '暫時連不上伺服器，請確認網路後再試一次。',
  'functions/deadline-exceeded': '伺服器回應太慢，請再試一次。',
}

/** 字串裡有沒有中文（Cloud Function 回傳的錯誤訊息本身就是中文） */
const hasChinese = (s: string) => /[\u4e00-\u9fff]/.test(s)

/** 把任何錯誤轉成中文訊息；fallback 是給這個動作用的預設說明 */
export function toChineseError(err: unknown, fallback = '發生未預期的錯誤，請再試一次。'): string {
  console.error(err)
  if (err && typeof err === 'object') {
    const code = (err as { code?: unknown }).code
    if (typeof code === 'string') {
      // Firestore 的 code 可能是 "firestore/permission-denied" 或 "permission-denied"
      const key = code.replace(/^firestore\//, '')
      if (MESSAGES[key]) return MESSAGES[key]
      // Cloud Function 丟出的 HttpsError：訊息已經是中文，直接顯示
      const msg = (err as { message?: unknown }).message
      // （新版 SDK 會在後面加上「 [400]」這種代碼，使用者不需要看）
      if (code.startsWith('functions/') && typeof msg === 'string' && hasChinese(msg)) return msg.replace(/\s*\[\d{3}\]$/, '')
    }
    // 我們自己丟出的錯誤（已經是中文）
    if (err instanceof UserFacingError) return err.message
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return '目前沒有網路連線，請連上網路後再試一次。'
  }
  return fallback
}

/** 已經是中文、可以直接顯示給使用者的錯誤 */
export class UserFacingError extends Error {}
