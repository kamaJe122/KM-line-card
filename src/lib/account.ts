// ─────────────────────────────────────────────────────────────
// 我的帳號：綁定／解除登入方式、匯出、刪除所有資料
// ─────────────────────────────────────────────────────────────
import { GoogleAuthProvider, linkWithPopup, signOut, unlink, type User } from 'firebase/auth'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { LINE_PENDING_KEY, syncProvidersQuietly } from './auth'
import { getMyCard, type StoredCard } from './cards'
import { clearDraft } from './draft'
import { UserFacingError } from './errors'
import { auth, db, functions } from './firebase'
import { initLiff, liffIdToken, liffIsLoggedIn, liffLogin, liffLogout, liffReady } from './liff'

export interface AccountInfo {
  google: { linked: boolean; email: string }
  line: { linked: boolean }
  card: StoredCard | null
}

export async function loadAccountInfo(user: User): Promise<AccountInfo> {
  const g = user.providerData.find((p) => p.providerId === 'google.com')
  // accounts 規則：只能讀自己的對應，所以用 uid 查詢
  const mine = await getDocs(query(collection(db, 'accounts'), where('uid', '==', user.uid)))
  const card = await getMyCard(user.uid)
  return {
    google: { linked: !!g, email: g?.email ?? '' },
    line: { linked: mine.docs.some((d) => d.id.startsWith('line:')) },
    card,
  }
}

// ── Google ───────────────────────────────────────────────
export async function linkGoogle(user: User) {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  await linkWithPopup(user, provider)
  await syncProvidersQuietly()
}

export async function unlinkGoogle(user: User, lineLinked: boolean) {
  if (!lineLinked) throw new UserFacingError('至少要保留一種登入方式。請先綁定 LINE，才能解除 Google。')
  await unlink(user, 'google.com')
  await syncProvidersQuietly()
}

// ── LINE ─────────────────────────────────────────────────
/** 開始綁定 LINE：外部瀏覽器要先跳去 LINE 登入，回來後由 completeLinkLine 接著做 */
export async function startLinkLine(): Promise<'redirect' | 'done'> {
  await initLiff()
  if (!liffReady()) throw new UserFacingError('LINE 功能尚未設定或初始化失敗，暫時無法綁定。')
  if (!liffIsLoggedIn()) {
    sessionStorage.setItem(LINE_PENDING_KEY, 'link')
    liffLogin()
    return 'redirect'
  }
  await completeLinkLine()
  return 'done'
}

export async function completeLinkLine() {
  const idToken = liffIdToken()
  if (!idToken) {
    liffLogout()
    throw new UserFacingError('拿不到 LINE 登入資訊，請再試一次。')
  }
  await httpsCallable(functions, 'linkLine')({ idToken })
}

/** 從 LINE 登入頁跳回來時，自動接著完成綁定 */
export async function resumePendingLinkLine(): Promise<boolean> {
  if (sessionStorage.getItem(LINE_PENDING_KEY) !== 'link') return false
  await initLiff()
  if (!liffIsLoggedIn()) return false
  sessionStorage.removeItem(LINE_PENDING_KEY)
  await completeLinkLine()
  return true
}

export async function unlinkLine() {
  await httpsCallable(functions, 'unlinkLine')()
  liffLogout()
}

// ── 資料 ─────────────────────────────────────────────────
/** 匯出我的資料（JSON） */
export function exportMyData(user: User, info: AccountInfo) {
  const data = {
    exportedAt: new Date().toISOString(),
    account: {
      uid: user.uid,
      displayName: user.displayName,
      google: info.google,
      line: info.line,
    },
    card: info.card ? { cardId: info.card.id, ...info.card.content } : null,
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'km-line-card-我的資料.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** 刪除我的名片與所有資料（Cloud Function 處理），完成後登出 */
export async function deleteEverything(user: User) {
  await httpsCallable(functions, 'deleteMyData')({ confirm: '刪除' })
  clearDraft(user.uid)
  liffLogout()
  await signOut(auth)
}
