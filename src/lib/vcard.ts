// ─────────────────────────────────────────────────────────────
// 存成聯絡人：產生 vCard 3.0（.vcf），iPhone／Android 都能匯入
// ─────────────────────────────────────────────────────────────
import type { CardContent } from '../types/card'
import { dialable, isMobile } from './flex'

/** vCard 特殊字元跳脫（\ , ; 換行） */
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')

export function buildVCard(card: CardContent, cardUrl?: string): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N;CHARSET=UTF-8:${esc(card.name)};;;;`, `FN;CHARSET=UTF-8:${esc(card.name)}`]
  if (card.company) lines.push(`ORG;CHARSET=UTF-8:${esc(card.company)}`)
  if (card.title) lines.push(`TITLE;CHARSET=UTF-8:${esc(card.title)}`)
  if (card.phone) lines.push(`TEL;TYPE=${isMobile(card.phone) ? 'CELL' : 'WORK,VOICE'}:${dialable(card.phone)}`)
  if (card.email) lines.push(`EMAIL;TYPE=INTERNET:${card.email}`)
  if (card.website) lines.push(`URL:${card.website}`)
  if (card.address) lines.push(`ADR;CHARSET=UTF-8;TYPE=WORK:;;${esc(card.address)};;;;`)
  if (card.avatarUrl.startsWith('https://')) lines.push(`PHOTO;VALUE=URI:${card.avatarUrl}`)
  const note = [card.bio, cardUrl ? `電子名片：${cardUrl}` : ''].filter(Boolean).join('\n')
  if (note) lines.push(`NOTE;CHARSET=UTF-8:${esc(note)}`)
  lines.push('END:VCARD')
  // vCard 規定用 CRLF 換行
  return lines.join('\r\n') + '\r\n'
}

/**
 * 觸發下載 .vcf
 * 檔名用英數（contact-xxxx.vcf）：部分瀏覽器遇到中文檔名會變成「download」且沒有副檔名，
 * 手機就認不出是聯絡人檔案。姓名在檔案內容裡，匯入後顯示正常。
 */
export function downloadVCard(card: CardContent, cardUrl?: string, cardId = 'card') {
  const blob = new Blob([buildVCard(card, cardUrl)], { type: 'text/vcard;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `contact-${cardId}.vcf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
