import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { checkConfig, useEmulator } from '../lib/firebase'
import { APP_VERSION, BUILD_ID, useUpdateAvailable } from '../lib/version'

// 共用版面：頂部導覽列 + 設定警示 + 內容 + 頁尾
export default function Layout() {
  const problems = checkConfig()
  const { user, signOut } = useAuth()
  const update = useUpdateAvailable()

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden>KM</span>
          <span>電子名片</span>
        </Link>
        <nav className="nav">
          <NavLink to="/edit">編輯名片</NavLink>
          <NavLink to="/account">我的帳號</NavLink>
          {user && (
            <button className="nav-btn" onClick={signOut} title={user.email ?? user.displayName ?? ''}>
              登出
            </button>
          )}
        </nav>
      </header>

      {update && (
        <button className="update-banner" onClick={() => location.reload()}>
          🎉 有新版本 v{update.version}，點這裡更新
        </button>
      )}
      {useEmulator && <div className="notice notice-info">目前連線到本機 Firebase Emulator（測試資料）</div>}
      {problems.length > 0 && (
        <div className="notice notice-warn" role="alert">
          <strong>設定尚未完成：</strong>
          <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}

      <main className="content">
        <Outlet />
      </main>

      <footer className="footer">
        <Link to="/privacy">隱私權政策</Link>
        <span className="version">v{APP_VERSION}（{BUILD_ID}）</span>
      </footer>
    </div>
  )
}
