import { Link } from 'react-router-dom'

export default function HomePage() {
  return (
    <section className="hero">
      <p className="eyebrow">LINE Flex Message 電子名片</p>
      <h1>一張名片，<br />在 LINE 裡轉傳給任何人</h1>
      <p className="muted">用 Google 或 LINE 帳號登入，填好資料就能產生名片。資料存在雲端，換手機也找得回來。</p>
      <Link to="/edit" className="btn btn-primary">開始製作我的名片</Link>
    </section>
  )
}
