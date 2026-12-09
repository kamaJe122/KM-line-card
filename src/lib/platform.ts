// ─────────────────────────────────────────────────────────────
// 執行環境偵測
// Google 禁止在 WebView 裡做 OAuth（403 disallowed_useragent），
// 所以在 LINE 內建瀏覽器裡要隱藏 Google 登入。
// 第 4 階段會再加上 liff.isInClient() 一起判斷。
// ─────────────────────────────────────────────────────────────

/** User-Agent 是否為 LINE 內建瀏覽器（含 LIFF） */
export function isLineUserAgent(ua = navigator.userAgent): boolean {
  return /\bLine\/\d/i.test(ua)
}

/** 其他常見的 App 內建瀏覽器（Facebook、Instagram 等）也會被 Google 擋 */
export function isOtherInAppBrowser(ua = navigator.userAgent): boolean {
  return /FBAN|FBAV|Instagram|Messenger|; wv\)/i.test(ua)
}

/** 這個環境能不能用 Google 登入 */
export function canUseGoogleLogin(): boolean {
  return !isLineUserAgent() && !isOtherInAppBrowser()
}
