// ─────────────────────────────────────────────────────────────
// 我的帳號 /account
// 依「APP 製作規範」：設定分區塊 ＋ 總覽
//   總覽 → 一般（登入方式）→ 隱私 → 資料 → 更新 → 關於
// ─────────────────────────────────────────────────────────────
import type { User } from 'firebase/auth'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import LoginPanel from '../components/LoginPanel'
import { GoogleIcon, LineIcon } from '../components/icons'
import {
  deleteEverything,
  exportMyData,
  linkGoogle,
  loadAccountInfo,
  resumePendingLinkLine,
  startLinkLine,
  unlinkGoogle,
  unlinkLine,
  type AccountInfo,
} from '../lib/account'
import { useAuth } from '../lib/auth'
import { toChineseError } from '../lib/errors'
import { LIFF_ID, isInLine, openExternal, useLiff } from '../lib/liff'
import { canUseGoogleLogin } from '../lib/platform'
import { APP_VERSION, BUILD_ID, fetchRemoteVersion } from '../lib/version'

export default function AccountPage() {
  const { user } = useAuth()
  if (user === undefined) return <div className="panel muted">確認登入狀態中…</div>
  if (user === null) return <LoginPanel reason="請先登入，才能管理你的帳號。" />
  return <Account key={user.uid} user={user} />
}

type Msg = { kind: 'ok' | 'error'; text: string } | null

const SECTIONS = [
  { id: 'general', icon: '👤', title: '一般' },
  { id: 'privacy', icon: '🔒', title: '隱私' },
  { id: 'data', icon: '🗂', title: '資料' },
  { id: 'update', icon: '🔄', title: '更新' },
  { id: 'about', icon: 'ℹ️', title: '關於' },
] as const

function Account({ user }: { user: User }) {
  useLiff()
  const [info, setInfo] = useState<AccountInfo | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState('')
  const [updateText, setUpdateText] = useState('')

  const refresh = useCallback(async () => {
    try {
      await user.reload()
      setInfo(await loadAccountInfo(user))
    } catch (e) {
      setMsg({ kind: 'error', text: toChineseError(e, '讀取帳號資料失敗，請重新整理。') })
    }
  }, [user])

  useEffect(() => {
    // 從 LINE 登入頁跳回來 → 接著完成綁定
    resumePendingLinkLine()
      .then((done) => done && setMsg({ kind: 'ok', text: '已綁定 LINE！' }))
      .catch((e) => setMsg({ kind: 'error', text: toChineseError(e, '綁定 LINE 失敗，請再試一次。') }))
      .finally(refresh)
  }, [refresh])

  async function run(key: string, fn: () => Promise<unknown>, okText: string, fallback: string) {
    setBusy(key)
    setMsg(null)
    try {
      await fn()
      setMsg({ kind: 'ok', text: okText })
      await refresh()
    } catch (e) {
      setMsg({ kind: 'error', text: toChineseError(e, fallback) })
    } finally {
      setBusy('')
    }
  }

  async function handleLinkLine() {
    setBusy('line')
    setMsg(null)
    try {
      if ((await startLinkLine()) === 'done') {
        setMsg({ kind: 'ok', text: '已綁定 LINE！' })
        await refresh()
      }
    } catch (e) {
      setMsg({ kind: 'error', text: toChineseError(e, '綁定 LINE 失敗，請再試一次。') })
    } finally {
      setBusy('')
    }
  }

  async function handleDelete() {
    if (!confirm('確定要刪除你的名片與所有資料嗎？\n\n刪除後無法復原，已經轉傳出去的名片連結也會失效。')) return
    const typed = prompt('最後確認：請輸入「刪除」兩個字')
    if (typed?.trim() !== '刪除') {
      setMsg({ kind: 'error', text: '沒有輸入「刪除」，已取消。' })
      return
    }
    setBusy('delete')
    try {
      await deleteEverything(user)
      alert('已刪除你的名片與所有資料。')
      location.href = '/'
    } catch (e) {
      setMsg({ kind: 'error', text: toChineseError(e, '刪除失敗，請稍後再試。資料沒有被刪除。') })
      setBusy('')
    }
  }

  async function checkUpdate() {
    setUpdateText('檢查中…')
    const remote = await fetchRemoteVersion()
    if (!remote) setUpdateText('無法檢查（可能沒有網路）。')
    else if (remote.buildId === BUILD_ID) setUpdateText('✅ 已經是最新版本。')
    else {
      setUpdateText(`有新版本 v${remote.version}，正在更新…`)
      setTimeout(() => location.reload(), 800)
    }
  }

  if (!info) return <div className="panel muted">載入帳號資料中…</div>

  const inLine = isInLine()
  const googleOk = canUseGoogleLogin() && !inLine
  const linkedCount = Number(info.google.linked) + Number(info.line.linked)

  return (
    <div className="account">
      <h1>我的帳號</h1>
      {msg && <div className={`alert alert-${msg.kind === 'ok' ? 'ok' : 'error'}`} role="status">{msg.text}</div>}

      {/* ── 總覽 ── */}
      <section className="panel overview">
        <div className="overview-grid">
          <OverviewItem label="名片" value={info.card ? '已建立' : '尚未建立'} ok={!!info.card} />
          <OverviewItem label="Google" value={info.google.linked ? '已綁定' : '未綁定'} ok={info.google.linked} />
          <OverviewItem label="LINE" value={info.line.linked ? '已綁定' : '未綁定'} ok={info.line.linked} />
          <OverviewItem label="版本" value={`v${APP_VERSION}`} ok />
        </div>
        <nav className="section-nav">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`}>{s.icon} {s.title}</a>
          ))}
        </nav>
      </section>

      {/* ── 一般 ── */}
      <section className="panel" id="general">
        <h2>👤 一般</h2>
        <div className="kv"><span>顯示名稱</span><b>{user.displayName || '（未設定）'}</b></div>
        <div className="kv">
          <span>我的名片</span>
          {info.card ? <Link to={`/?card=${info.card.id}`}>{info.card.content.name}（{info.card.id}）</Link> : <Link to="/edit">建立名片 →</Link>}
        </div>

        <h3>登入方式</h3>
        <p className="muted small">綁定後，用 Google 或 LINE 登入都會看到同一張名片。</p>

        <div className="provider-row">
          <GoogleIcon />
          <div className="provider-info">
            <b>Google</b>
            <span className="muted small">{info.google.linked ? info.google.email || '已綁定' : '未綁定'}</span>
          </div>
          {info.google.linked ? (
            <button className="btn btn-small btn-ghost" disabled={!!busy || linkedCount < 2} title={linkedCount < 2 ? '至少要保留一種登入方式' : ''}
              onClick={() => run('google', () => unlinkGoogle(user, info.line.linked), '已解除 Google。', '解除 Google 失敗，請再試一次。')}>
              解除
            </button>
          ) : googleOk ? (
            <button className="btn btn-small" disabled={!!busy}
              onClick={() => run('google', () => linkGoogle(user), '已綁定 Google！', '綁定 Google 失敗，請再試一次。')}>
              {busy === 'google' ? '綁定中…' : '綁定'}
            </button>
          ) : (
            <button className="btn btn-small" onClick={() => openExternal()}>用外部瀏覽器綁定</button>
          )}
        </div>

        <div className="provider-row">
          <span className="line-badge"><LineIcon /></span>
          <div className="provider-info">
            <b>LINE</b>
            <span className="muted small">{info.line.linked ? '已綁定' : LIFF_ID ? '未綁定' : '網站尚未設定 LINE'}</span>
          </div>
          {info.line.linked ? (
            <button className="btn btn-small btn-ghost" disabled={!!busy || linkedCount < 2} title={linkedCount < 2 ? '至少要保留一種登入方式' : ''}
              onClick={() => run('line', unlinkLine, '已解除 LINE。', '解除 LINE 失敗，請再試一次。')}>
              解除
            </button>
          ) : (
            <button className="btn btn-small" disabled={!!busy || !LIFF_ID} onClick={handleLinkLine}>
              {busy === 'line' ? '綁定中…' : '綁定'}
            </button>
          )}
        </div>
        {linkedCount < 2 && <p className="muted small">只有一種登入方式時不能解除（否則會登入不了）。</p>}
      </section>

      {/* ── 隱私 ── */}
      <section className="panel" id="privacy">
        <h2>🔒 隱私</h2>
        <ul className="plain-list">
          <li>你的<b>名片內容是公開的</b>：拿到連結的人都看得到（這是名片的用途）。</li>
          <li>登入資訊（Google、LINE）不會公開，只用來確認是你本人。</li>
          <li>網站不會用你的 LINE 帳號傳訊息，只有你按「轉傳」時才會送出名片。</li>
        </ul>
        <Link to="/privacy" className="btn btn-small">閱讀完整隱私權政策</Link>
      </section>

      {/* ── 資料 ── */}
      <section className="panel" id="data">
        <h2>🗂 資料</h2>
        <div className="data-actions">
          <button className="btn btn-small" onClick={() => exportMyData(user, info)}>⬇️ 匯出我的資料（JSON）</button>
        </div>
        <div className="danger-zone">
          <h3>刪除我的名片與所有資料</h3>
          <p className="small">
            會永久刪除：名片、上傳的大頭照與 Logo、登入方式的綁定、帳號本身。已經轉傳出去的名片會變成「找不到這張名片」。<b>無法復原。</b>
          </p>
          <button className="btn btn-danger" disabled={!!busy} onClick={handleDelete}>
            {busy === 'delete' ? '刪除中…' : '刪除我的所有資料'}
          </button>
        </div>
      </section>

      {/* ── 更新 ── */}
      <section className="panel" id="update">
        <h2>🔄 更新</h2>
        <div className="kv"><span>目前版本</span><b>v{APP_VERSION}（{BUILD_ID}）</b></div>
        <p className="muted small">有新版本上線時，畫面上方會自動出現「有新版本」提示。</p>
        <button className="btn btn-small" onClick={checkUpdate}>檢查更新</button>
        {updateText && <p className="small">{updateText}</p>}
      </section>

      {/* ── 關於 ── */}
      <section className="panel" id="about">
        <h2>ℹ️ 關於</h2>
        <div className="kv"><span>名稱</span><b>KM 電子名片</b></div>
        <div className="kv"><span>用途</span><span>製作可以在 LINE 轉傳的 Flex Message 電子名片</span></div>
        <div className="kv"><span>技術</span><span>React、Firebase、LINE LIFF</span></div>
        <div className="kv"><span>聯絡我們</span><span>請見 <Link to="/privacy">隱私權政策</Link></span></div>
      </section>
    </div>
  )
}

function OverviewItem({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className={`overview-item ${ok ? 'ok' : ''}`}>
      <span className="small muted">{label}</span>
      <b>{value}</b>
    </div>
  )
}
