// ─────────────────────────────────────────────────────────────
// 草稿：自動存在 localStorage，重新整理不會不見
// 依 uid 分開存，同一台裝置換帳號不會互相蓋掉
// ─────────────────────────────────────────────────────────────
import type { CardContent } from '../types/card'
import { pickContent } from './cards'

const key = (uid: string) => `km-line-card:draft:${uid}`

export function loadDraft(uid: string): CardContent | null {
  try {
    const raw = localStorage.getItem(key(uid))
    if (!raw) return null
    return pickContent(JSON.parse(raw))
  } catch {
    return null // 草稿壞掉就當作沒有
  }
}

export function saveDraft(uid: string, content: CardContent): boolean {
  try {
    localStorage.setItem(key(uid), JSON.stringify(content))
    return true
  } catch {
    return false // 無痕模式或空間不足
  }
}

export function clearDraft(uid: string) {
  try {
    localStorage.removeItem(key(uid))
  } catch {
    /* 忽略 */
  }
}
