// ─────────────────────────────────────────────────────────────
// 公開名片頁（不用登入）
//   網址：https://liff.line.me/{LIFF_ID}?card={cardId}
//        或 https://km-line-card.web.app/?card={cardId}（外部瀏覽器降級成一般網頁）
//   按鈕：轉傳這張名片（shareTargetPicker）、存成聯絡人（.vcf）、複製連結
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import CardPreview from '../components/CardPreview'
import { useAuth } from '../lib/auth'
import { getCardWithOwner, type StoredCard } from '../lib/cards'
import { copyText } from '../lib/clipboard'
import { toChineseError } from '../lib/errors'
import { buildCardFlex } from '../lib/flex'
import { cardShareUrl, cardShareUrlSync, isInLine, openExternal, shareFlex, useLiff } from '../lib/liff'
import { downloadVCard } from '../lib/vcard'

type Toast = { kind: 'ok' | 'error' | 'info'; text: string } | null

export default function CardViewPage({ cardId }: { cardId: string }) {
  const { user } = useAuth()
  const liffState = useLiff()
  const [card, setCard] = useState<(StoredCard & { ownerUid: string }) | null | undefined>(undefined)
  const [loadError, setLoadError] = useState('')
  const [toast, setToast] = useState<Toast>(null)
  const [busy, setBusy] = useState(false)
  const [shareUrl, setShareUrl] = useState(() => cardShareUrlSync(cardId))
  const [showJson, setShowJson] = useState(false)
  const validId = /^[A-Za-z0-9]{8}$/.test(cardId)

  useEffect(() => {
    if (!validId) return
    getCardWithOwner(cardId)
      .then(setCard)
      .catch((e) => setLoadError(toChineseError(e, '讀取名片失敗，請重新整理再試一次。')))
  }, [cardId, validId])

  // 分頁標題改成「某某 的電子名片」，加到書籤或分頁很多時才認得出來
  useEffect(() => {
    if (!card) return
    const prev = document.title
    document.title = `${card.content.name} 的電子名片`
    return () => { document.title = prev }
  }, [card])

  // LIFF 好了之後換成官方的永久連結（liff.permanentLink）
  useEffect(() => {
    if (liffState.status === 'ready') void cardShareUrl(cardId).then(setShareUrl)
  }, [cardId, liffState.status])

  const flex = useMemo(() => (card ? buildCardFlex(card.content, shareUrl) : null), [card, shareUrl])

  // 從 LINE 轉到外部瀏覽器下載聯絡人：網址帶 &action=vcf 會自動下載
  useEffect(() => {
    if (!card) return
    const params = new URLSearchParams(location.search)
    if (params.get('action') === 'vcf' && !isInLine()) downloadVCard(card.content, shareUrl, cardId)
  }, [card, shareUrl, cardId])

  async function handleShare() {
    if (!flex) return
    setBusy(true)
    setToast(null)
    try {
      const r = await shareFlex(flex)
      if (r === 'sent') setToast({ kind: 'ok', text: '已轉傳！' })
      else if (r === 'cancelled') setToast({ kind: 'info', text: '已取消轉傳。' })
      else if (r === 'unsupported') await handleCopy('這裡無法直接轉傳（需要在 LINE 裡開啟），已幫你複製連結，可以貼到聊天室。')
    } catch (e) {
      setToast({ kind: 'error', text: toChineseError(e, '轉傳失敗，請再試一次，或改用「複製連結」。') })
    } finally {
      setBusy(false)
    }
  }

  function handleSaveContact() {
    if (!card) return
    if (isInLine()) {
      // LINE 內建瀏覽器不能下載檔案 → 交給外部瀏覽器
      setToast({ kind: 'info', text: '正在用外部瀏覽器開啟，開啟後會自動下載聯絡人檔案。' })
      openExternal(`${location.origin}/?card=${cardId}&action=vcf`)
      return
    }
    downloadVCard(card.content, shareUrl, cardId)
    setToast({ kind: 'ok', text: '已下載聯絡人檔案（.vcf），打開它就能加入通訊錄。' })
  }

  async function handleCopy(prefix?: string) {
    const ok = await copyText(shareUrl)
    setToast(ok ? { kind: prefix ? 'info' : 'ok', text: prefix ?? '已複製連結！' } : { kind: 'error', text: `無法自動複製，請手動複製：${shareUrl}` })
  }

  async function handleCopyJson() {
    const ok = await copyText(JSON.stringify(flex, null, 2))
    setToast(ok ? { kind: 'ok', text: '已複製 Flex JSON，可以貼到 LINE Flex Message Simulator 檢查。' } : { kind: 'error', text: '複製失敗。' })
  }

  if (loadError) return <div className="alert alert-error" role="alert">{loadError}</div>
  if (validId && card === undefined) return <div className="panel muted">載入名片中…</div>
  if (!validId || !card)
    return (
      <section className="panel">
        <h1>找不到這張名片</h1>
        <p className="muted">網址可能打錯了，或這張名片已經被刪除。</p>
        <Link to="/edit" className="btn">製作我自己的名片</Link>
      </section>
    )

  const isOwner = user?.uid === card.ownerUid

  return (
    <div className="card-view">
      <CardPreview card={card.content} interactive />

      <div className="share-actions">
        <button className="btn btn-primary" onClick={handleShare} disabled={busy}>
          <span aria-hidden>💬</span> {busy ? '處理中…' : '轉傳這張名片'}
        </button>
        <div className="share-row">
          <button className="btn" onClick={handleSaveContact}><span aria-hidden>👤</span> 存成聯絡人</button>
          <button className="btn" onClick={() => handleCopy()}><span aria-hidden>🔗</span> 複製連結</button>
        </div>
        {toast && <div className={`alert alert-${toast.kind === 'ok' ? 'ok' : toast.kind === 'error' ? 'error' : 'info'}`} role="status">{toast.text}</div>}
        {liffState.status === 'error' && <div className="alert alert-warn">{liffState.error}</div>}
      </div>

      <div className="card-view-links">
        {isOwner ? <Link to="/edit" className="btn btn-small">✏️ 編輯我的名片</Link> : <Link to="/edit" className="btn btn-small">製作我自己的名片</Link>}
        <button className="btn btn-small btn-ghost" onClick={() => setShowJson((v) => !v)}>{showJson ? '隱藏' : '顯示'} Flex JSON</button>
      </div>

      {showJson && (
        <div className="panel flex-json">
          <p className="muted">
            這是轉傳到 LINE 時實際送出的 Flex Message。可以貼到{' '}
            <a href="https://developers.line.biz/flex-simulator/" target="_blank" rel="noreferrer">Flex Message Simulator（模擬器）</a> 檢查。
          </p>
          <button className="btn btn-small" onClick={handleCopyJson}>複製 JSON</button>
          <pre>{JSON.stringify(flex, null, 2)}</pre>
        </div>
      )}
    </div>
  )
}
