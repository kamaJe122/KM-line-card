// ─────────────────────────────────────────────────────────────
// 名片欄位整理與驗證（規則與 firestore.rules 一致，先在前端擋下並給中文提示）
// ─────────────────────────────────────────────────────────────
import type { CardButton, CardContent } from '../types/card'
import { MAX_BUTTONS } from '../types/card'
import { isMapsLink, pickMapsLink } from './maps'

export const LIMITS = {
  name: 40,
  title: 40,
  company: 60,
  bio: 120,
  phone: 30,
  email: 120,
  address: 120,
  url: 1000,
  buttonLabel: 20,
} as const

export type CardErrors = Partial<Record<keyof CardContent | `button${number}`, string>>

/** 使用者常常只打 example.com，自動補上 https:// */
export function normalizeUrl(raw: string): string {
  const v = raw.trim()
  if (!v) return ''
  if (/^(https?:|tel:|mailto:)/i.test(v)) return v
  if (/^[\d\s+\-()#]+$/.test(v) && v.replace(/\D/g, '').length >= 6) return `tel:${v.replace(/[\s\-()]/g, '')}`
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return `mailto:${v}`
  return `https://${v}`
}

/** 圖片網址：正式環境必須是 https；Emulator 的網址是 http://localhost，額外放行 */
export function isAllowedImageUrl(url: string): boolean {
  if (!url) return true
  if (url.startsWith('https://')) return true
  return import.meta.env.VITE_USE_EMULATOR === 'true' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)
}

/** 儲存前整理：去頭尾空白、補網址前綴、去掉空白按鈕 */
export function normalizeCard(c: CardContent): CardContent {
  const buttons: CardButton[] = c.buttons
    .map((b) => ({ label: b.label.trim(), url: normalizeUrl(b.url) }))
    .filter((b) => b.label || b.url)
    .slice(0, MAX_BUTTONS)
  return {
    ...c,
    name: c.name.trim(),
    title: c.title.trim(),
    company: c.company.trim(),
    bio: c.bio.trim(),
    phone: c.phone.trim(),
    email: c.email.trim(),
    website: c.website.trim() ? normalizeUrl(c.website).replace(/^http:\/\//i, 'https://') : '',
    address: c.address.trim(),
    mapUrl: pickMapsLink(c.mapUrl),
    themeColor: c.themeColor.toUpperCase(),
    buttons,
  }
}

/** 回傳每個欄位的中文錯誤；空物件代表全部合格 */
export function validateCard(c: CardContent): CardErrors {
  const e: CardErrors = {}
  const tooLong = (label: string, max: number) => `${label}最多 ${max} 個字`

  if (!c.name) e.name = '請填寫姓名'
  else if (c.name.length > LIMITS.name) e.name = tooLong('姓名', LIMITS.name)
  if (c.title.length > LIMITS.title) e.title = tooLong('職稱', LIMITS.title)
  if (c.company.length > LIMITS.company) e.company = tooLong('公司', LIMITS.company)
  if (c.bio.length > LIMITS.bio) e.bio = tooLong('一句話介紹', LIMITS.bio)
  if (c.phone.length > LIMITS.phone) e.phone = tooLong('電話', LIMITS.phone)
  else if (c.phone && !/^[\d\s+\-()#,ext.]+$/i.test(c.phone)) e.phone = '電話只能包含數字、空白、+、-、( )、#'
  if (c.email.length > LIMITS.email) e.email = tooLong('Email', LIMITS.email)
  else if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) e.email = 'Email 格式不正確'
  if (c.address.length > LIMITS.address) e.address = tooLong('地址', LIMITS.address)
  if (c.mapUrl && !isMapsLink(c.mapUrl)) e.mapUrl = '這不是 Google 地圖的連結'
  else if (c.mapUrl.length > LIMITS.url) e.mapUrl = '連結太長了，請用 Google 地圖「分享」裡的短連結'
  if (c.website && !/^https:\/\/[^\s]+\.[^\s]+/.test(c.website)) e.website = '網站網址格式不正確'
  if (!isAllowedImageUrl(c.avatarUrl)) e.avatarUrl = '大頭照網址必須是 https'
  if (!isAllowedImageUrl(c.logoUrl)) e.logoUrl = 'Logo 網址必須是 https'
  if (!/^#[0-9A-F]{6}$/i.test(c.themeColor)) e.themeColor = '主題色格式不正確'

  c.buttons.forEach((b, i) => {
    const key = `button${i}` as const
    if (!b.label) e[key] = `第 ${i + 1} 個按鈕要填文字`
    else if (b.label.length > LIMITS.buttonLabel) e[key] = `按鈕文字最多 ${LIMITS.buttonLabel} 個字`
    else if (!b.url) e[key] = `第 ${i + 1} 個按鈕要填連結`
    else if (b.url.startsWith('mailto:')) e[key] = `第 ${i + 1} 個按鈕：LINE 的按鈕不支援 Email 連結，請改填網址或電話`
    else if (!/^(https:\/\/|tel:).+/.test(b.url)) e[key] = `第 ${i + 1} 個按鈕的連結要是 https:// 開頭（或電話號碼）`
    else if (b.url.length > LIMITS.url) e[key] = '連結太長了'
  })
  return e
}
