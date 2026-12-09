// ─────────────────────────────────────────────────────────────
// 登入面板
//   一般瀏覽器：用 LINE 登入 ＋ 用 Google 登入
//   LINE 裡（liff.isInClient() 或 User-Agent）：只顯示用 LINE 登入 ＋「用外部瀏覽器開啟」
//   （Google 禁止在 WebView 裡登入，會出現 403 disallowed_useragent）
// ─────────────────────────────────────────────────────────────
import { useAuth } from '../lib/auth'
import { LIFF_ID, isInLine, openExternal, useLiff } from '../lib/liff'
import { canUseGoogleLogin, isOtherInAppBrowser } from '../lib/platform'
import { GoogleIcon, LineIcon } from './icons'

export default function LoginPanel({ reason = '請先登入，才能編輯你的名片。' }: { reason?: string }) {
  const { signInWithGoogle, signInWithLine, busy, error } = useAuth()
  useLiff() // 讓 LIFF 狀態變化時重新判斷是不是在 LINE 裡
  const inLine = isInLine()
  const googleOk = canUseGoogleLogin() && !inLine

  return (
    <section className="panel login-panel">
      <h1>登入</h1>
      <p className="muted">{reason}</p>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="login-buttons">
        {LIFF_ID && (
          <button className="btn btn-line" onClick={signInWithLine} disabled={busy}>
            <LineIcon />
            {busy ? '登入中…' : '用 LINE 登入'}
          </button>
        )}
        {googleOk && (
          <button className="btn btn-google" onClick={signInWithGoogle} disabled={busy}>
            <GoogleIcon />
            {busy ? '登入中…' : '用 Google 登入'}
          </button>
        )}
        {!googleOk && (
          <div className="alert alert-info">
            {inLine ? '想用 Google 登入？LINE 裡無法使用 Google 登入，請改用外部瀏覽器開啟。' : isOtherInAppBrowser() ? '這個 App 的內建瀏覽器無法使用 Google 登入，請改用 Safari 或 Chrome 開啟。' : ''}
            <button className="btn btn-small" onClick={() => openExternal()}>用外部瀏覽器開啟</button>
          </div>
        )}
      </div>

      <p className="fine-print">
        登入即表示你同意本站的 <a href="/privacy">隱私權政策</a>。
      </p>
    </section>
  )
}
