import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <section className="panel">
      <h1>找不到這個頁面</h1>
      <p className="muted">網址可能打錯了，或這張名片已經被刪除。</p>
      <Link to="/" className="btn">回首頁</Link>
    </section>
  )
}
