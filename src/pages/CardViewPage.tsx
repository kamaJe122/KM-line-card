// ─────────────────────────────────────────────────────────────
// 公開名片頁（?card=xxxx，不用登入）
// 第 3 階段會加上：Flex Message 預覽、轉傳、存成聯絡人、複製連結
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CardPreview from '../components/CardPreview'
import { getCard, type StoredCard } from '../lib/cards'
import { toChineseError } from '../lib/errors'

export default function CardViewPage({ cardId }: { cardId: string }) {
  const [card, setCard] = useState<StoredCard | null | undefined>(undefined)
  const [error, setError] = useState('')

  const validId = /^[A-Za-z0-9]{8}$/.test(cardId)

  useEffect(() => {
    if (!validId) return
    getCard(cardId)
      .then(setCard)
      .catch((e) => setError(toChineseError(e, '讀取名片失敗，請重新整理再試一次。')))
  }, [cardId, validId])

  if (error) return <div className="alert alert-error" role="alert">{error}</div>
  if (validId && card === undefined) return <div className="panel muted">載入名片中…</div>
  if (!validId || !card)
    return (
      <section className="panel">
        <h1>找不到這張名片</h1>
        <p className="muted">網址可能打錯了，或這張名片已經被刪除。</p>
        <Link to="/edit" className="btn">製作我自己的名片</Link>
      </section>
    )

  return (
    <div className="card-view">
      <CardPreview card={card.content} interactive />
    </div>
  )
}
