// ─────────────────────────────────────────────────────────────
// 名片即時預覽（HTML 版，模擬 LINE Flex Message bubble 的樣子）
// 第 3 階段的 Flex JSON 產生器會照這裡的版面產生
// ─────────────────────────────────────────────────────────────
import type { CardContent } from '../types/card'
import { readableAccent, readableTextColor } from '../lib/color'
import { normalizeUrl } from '../lib/validate'

interface Row {
  tag: string
  text: string
}

function contactRows(c: CardContent): Row[] {
  const rows: Row[] = []
  if (c.phone) rows.push({ tag: 'TEL', text: c.phone })
  if (c.email) rows.push({ tag: 'MAIL', text: c.email })
  if (c.website) rows.push({ tag: 'WEB', text: c.website.replace(/^https?:\/\//, '').replace(/\/$/, '') })
  if (c.address) rows.push({ tag: 'ADDR', text: c.address })
  return rows
}

/** interactive = false 時（編輯頁預覽）按鈕不會真的跳轉 */
export default function CardPreview({ card, interactive = false }: { card: CardContent; interactive?: boolean }) {
  const dark = card.template === 'darkGold'
  const accent = dark ? '#C9A45C' : readableAccent(card.themeColor)
  const rows = contactRows(card)
  const buttons = card.buttons.filter((b) => b.label)
  const subtitle = [card.title, card.company].filter(Boolean).join('｜')

  return (
    <div className={`bubble ${dark ? 'bubble-dark' : 'bubble-light'}`} style={{ ['--accent' as string]: accent }}>
      {!dark && <div className="bubble-band" style={{ background: card.themeColor }} />}

      <div className="bubble-body">
        <div className="bubble-head">
          {card.avatarUrl ? (
            <img className="bubble-avatar" src={card.avatarUrl} alt="" />
          ) : (
            <div className="bubble-avatar bubble-avatar-empty">{card.name.slice(0, 1) || '?'}</div>
          )}
          {card.logoUrl && <img className="bubble-logo" src={card.logoUrl} alt="" />}
        </div>

        <div className="bubble-name">{card.name || '你的姓名'}</div>
        {subtitle && <div className="bubble-sub">{subtitle}</div>}
        {card.bio && <div className="bubble-bio">{card.bio}</div>}

        {rows.length > 0 && (
          <>
            <div className="bubble-sep" />
            <div className="bubble-rows">
              {rows.map((r) => (
                <div className="bubble-row" key={r.tag}>
                  <span className="bubble-tag">{r.tag}</span>
                  <span className="bubble-text">{r.text}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {buttons.length > 0 && (
        <div className="bubble-footer">
          {buttons.map((b, i) => (
            <a
              key={i}
              className={`bubble-btn ${i === 0 ? 'bubble-btn-primary' : ''}`}
              style={i === 0 && !dark ? { background: card.themeColor, color: readableTextColor(card.themeColor) } : undefined}
              href={b.url ? normalizeUrl(b.url) : undefined}
              target="_blank"
              rel="noreferrer"
              onClick={interactive ? undefined : (e) => e.preventDefault()}
            >
              {b.label}
            </a>
          ))}
        </div>
      )}
    </div>
  )
}
