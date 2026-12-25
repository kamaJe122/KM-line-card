// ─────────────────────────────────────────────────────────────
// LINE Flex Message 名片產生器
//   - 版型：minimal（簡約白）、darkGold（深色金）
//   - 規則：所有圖片必須 https；按鈕的 uri 只能是 https／tel
//   - 版面與 CardPreview（網頁預覽）一致
// 官方規格：https://developers.line.biz/en/reference/messaging-api/#flex-message
// ─────────────────────────────────────────────────────────────
import type { CardContent } from '../types/card'
import { readableAccent, readableTextColor } from './color'

// ── 精簡版的 Flex 型別（只列出用得到的） ─────────────────
type Action = { type: 'uri'; label: string; uri: string }
type FlexComponent = Record<string, unknown> & { type: string }
export interface FlexBubble {
  type: 'bubble'
  size?: string
  header?: FlexComponent
  body: FlexComponent
  footer?: FlexComponent
  styles?: Record<string, Record<string, unknown>>
}
export interface FlexMessage {
  type: 'flex'
  altText: string
  contents: FlexBubble
}

const GOLD = '#C9A45C'

interface Palette {
  bg: string
  name: string
  sub: string
  text: string
  accent: string
  sep: string
  btnBg: string
  btnText: string
}

function palette(card: CardContent): Palette {
  if (card.template === 'darkGold') {
    return { bg: '#141414', name: GOLD, sub: '#BDBDBD', text: '#F3F3F3', accent: GOLD, sep: '#6B5A35', btnBg: GOLD, btnText: '#111111' }
  }
  return {
    bg: '#FFFFFF',
    name: '#111111',
    sub: '#777777',
    text: '#222222',
    accent: readableAccent(card.themeColor),
    sep: '#E5E5E5',
    btnBg: card.themeColor,
    btnText: readableTextColor(card.themeColor),
  }
}

/** 只接受 https 圖片（Flex 規定），其他回傳空字串 */
const httpsOnly = (url: string) => (url.startsWith('https://') ? url : '')

/**
 * 撥號用的號碼：去掉空白、橫線、括號。
 * 分機（#123、分機 123、轉 123、ext 123）改成「,123」：
 * 逗號是撥號暫停，手機接通後會自動按分機；# 放在網址裡會被當成錨點而整段消失。
 */
export function dialable(phone: string): string {
  const m = /^(.*?)\s*(?:#|分機|轉|ext\.?|x)\s*(\d+)\s*$/i.exec(phone)
  const main = (m ? m[1] : phone).replace(/[^\d+]/g, '')
  return m ? `${main},${m[2]}` : main
}

/** 是不是手機號碼（台灣 09 開頭或 +886 9） */
export function isMobile(phone: string): boolean {
  const d = phone.replace(/[^\d+]/g, '')
  return /^(09|\+?8869)/.test(d)
}

/** tel: 連結 */
export function telUri(phone: string): string {
  return `tel:${dialable(phone)}`
}

/** 按鈕 uri：Flex 只支援 https、tel；不合格就回傳 null（該按鈕不放） */
function safeUri(url: string): string | null {
  if (url.startsWith('https://')) return url
  if (url.startsWith('tel:')) return telUri(url.slice(4))
  return null
}

/** Flex 的 action label 上限 40 字 */
const label = (s: string) => s.slice(0, 40)

function contactRow(tag: string, value: string, p: Palette, uri?: string): FlexComponent {
  const row: FlexComponent = {
    type: 'box',
    layout: 'baseline',
    spacing: 'md',
    contents: [
      { type: 'text', text: tag, size: 'xxs', weight: 'bold', color: p.accent, flex: 0, offsetBottom: '1px' },
      { type: 'text', text: value, size: 'sm', color: p.text, wrap: true, flex: 1 },
    ],
  }
  if (uri) row.action = { type: 'uri', label: label(tag), uri } satisfies Action
  return row
}

/**
 * 產生名片的 Flex Message
 * @param card    名片內容（已經過 normalizeCard）
 * @param cardUrl 名片公開網址（liff.line.me 永久連結），放在最後一個按鈕
 */
export function buildCardFlex(card: CardContent, cardUrl: string): FlexMessage {
  const p = palette(card)
  const dark = card.template === 'darkGold'
  const avatar = httpsOnly(card.avatarUrl)
  const logo = httpsOnly(card.logoUrl)
  const subtitle = [card.title, card.company].filter(Boolean).join('｜')

  // ── 頭像 + Logo ───────────────────────────────────────
  const headRow: FlexComponent[] = []
  if (avatar) {
    headRow.push({
      type: 'box',
      layout: 'vertical',
      width: '72px',
      height: '72px',
      cornerRadius: '36px',
      flex: 0,
      ...(dark ? { borderWidth: '2px', borderColor: GOLD } : {}),
      contents: [{ type: 'image', url: avatar, size: 'full', aspectMode: 'cover', aspectRatio: '1:1' }],
    })
  } else {
    // 沒大頭照：用姓名第一個字當頭像
    headRow.push({
      type: 'box',
      layout: 'vertical',
      width: '72px',
      height: '72px',
      cornerRadius: '36px',
      flex: 0,
      backgroundColor: p.accent,
      justifyContent: 'center',
      contents: [{ type: 'text', text: card.name.slice(0, 1) || '?', size: 'xxl', weight: 'bold', color: dark ? '#111111' : readableTextColor(p.accent), align: 'center' }],
    })
  }
  headRow.push({ type: 'filler' })
  if (logo) {
    headRow.push({ type: 'image', url: logo, size: '64px', aspectMode: 'fit', aspectRatio: '8:5', flex: 0, align: 'end', gravity: 'top' })
  }

  // ── 本文 ───────────────────────────────────────────────
  const body: FlexComponent[] = [
    { type: 'box', layout: 'horizontal', contents: headRow },
    { type: 'text', text: card.name || ' ', size: 'xl', weight: 'bold', color: p.name, wrap: true, margin: 'lg' },
  ]
  if (subtitle) body.push({ type: 'text', text: subtitle, size: 'sm', color: p.sub, wrap: true, margin: 'xs' })
  if (card.bio) body.push({ type: 'text', text: card.bio, size: 'sm', color: p.text, wrap: true, margin: 'md' })

  const rows: FlexComponent[] = []
  if (card.phone) rows.push(contactRow('TEL', card.phone, p, telUri(card.phone)))
  if (card.email) rows.push(contactRow('MAIL', card.email, p)) // LINE 不支援 mailto，只顯示文字
  if (card.website) rows.push(contactRow('WEB', card.website.replace(/^https?:\/\//, '').replace(/\/$/, ''), p, safeUri(card.website) ?? undefined))
  if (card.address) {
    rows.push(contactRow('ADDR', card.address, p, `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(card.address)}`))
  }
  if (rows.length) {
    body.push({ type: 'separator', margin: 'lg', color: p.sep })
    body.push({ type: 'box', layout: 'vertical', spacing: 'sm', margin: 'lg', contents: rows })
  }

  // ── 按鈕：自訂按鈕（最多 3 個）＋「查看完整名片」 ───────
  const buttons: FlexComponent[] = []
  card.buttons.forEach((b, i) => {
    const uri = safeUri(b.url)
    if (!b.label || !uri) return
    const primary = i === 0
    buttons.push({
      type: 'button',
      action: { type: 'uri', label: label(b.label), uri } satisfies Action,
      style: primary ? 'primary' : 'secondary',
      color: primary ? p.btnBg : dark ? '#2A2A2A' : '#F2F2F2',
      height: 'sm',
    })
  })
  buttons.push({
    type: 'button',
    action: { type: 'uri', label: '查看完整名片', uri: cardUrl } satisfies Action,
    style: 'link',
    color: p.accent,
    height: 'sm',
  })

  const bubble: FlexBubble = {
    type: 'bubble',
    size: 'mega',
    body: { type: 'box', layout: 'vertical', paddingAll: '20px', contents: body },
    footer: { type: 'box', layout: 'vertical', spacing: 'sm', paddingTop: '0px', paddingAll: '20px', contents: buttons },
    styles: { body: { backgroundColor: p.bg }, footer: { backgroundColor: p.bg } },
  }
  if (!dark) {
    // 簡約白：頂部一條主題色色帶
    bubble.header = { type: 'box', layout: 'vertical', height: '6px', paddingAll: '0px', backgroundColor: card.themeColor, contents: [{ type: 'filler' }] }
  }

  return {
    type: 'flex',
    altText: `${card.name || '我'} 的電子名片`.slice(0, 400),
    contents: bubble,
  }
}
