// 開發中的頁面佔位
export default function Placeholder({ title, stage, children }: { title: string; stage: number; children?: React.ReactNode }) {
  return (
    <section className="panel">
      <h1>{title}</h1>
      <p className="muted">這一頁會在第 {stage} 階段完成。</p>
      {children}
    </section>
  )
}
