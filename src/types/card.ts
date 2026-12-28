// ─────────────────────────────────────────────────────────────
// 名片資料型別（與 firestore.rules 的白名單欄位保持一致）
// ─────────────────────────────────────────────────────────────

/** Flex Message 版型 */
export type CardTemplate = 'minimal' | 'darkGold'

export const TEMPLATE_LABELS: Record<CardTemplate, string> = {
  minimal: '簡約白',
  darkGold: '深色金',
}

/** 自訂按鈕（最多 3 個） */
export interface CardButton {
  label: string
  /** https://、tel:、mailto: 開頭 */
  url: string
}

/** 使用者可編輯的名片內容（也是 localStorage 草稿的格式） */
export interface CardContent {
  name: string
  title: string
  company: string
  bio: string
  phone: string
  email: string
  website: string
  address: string
  /** 店家的 Google 地圖連結；空的 = 用地址搜尋 */
  mapUrl: string
  avatarUrl: string
  logoUrl: string
  themeColor: string
  template: CardTemplate
  buttons: CardButton[]
}

/** Firestore cards/{cardId} 文件 */
export interface CardDoc extends CardContent {
  ownerUid: string
  createdAt: unknown // Firestore Timestamp
  updatedAt: unknown
}

/** Firestore users/{uid} 文件 */
export interface UserDoc {
  displayName: string
  /** 例如 ['google', 'line']，由 Cloud Function 維護 */
  providers?: string[]
  createdAt: unknown
  updatedAt?: unknown
}

export const MAX_BUTTONS = 3

export const EMPTY_CARD: CardContent = {
  name: '',
  title: '',
  company: '',
  bio: '',
  phone: '',
  email: '',
  website: '',
  address: '',
  mapUrl: '',
  avatarUrl: '',
  logoUrl: '',
  themeColor: '#06C755',
  template: 'minimal',
  buttons: [],
}
