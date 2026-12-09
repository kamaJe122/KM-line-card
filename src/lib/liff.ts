// ─────────────────────────────────────────────────────────────
// LIFF（LINE Front-end Framework）整合
//   - 網站任何地方打開都會 init 一次（LINE 裡、外部瀏覽器都可以）
//   - 沒設定 VITE_LIFF_ID 時自動停用 LINE 功能（網站其他部分照常）
// ─────────────────────────────────────────────────────────────
import liff from '@line/liff'
import { useEffect, useState } from 'react'
import type { FlexMessage } from './flex'
import { isLineUserAgent } from './platform'

export const LIFF_ID = import.meta.env.VITE_LIFF_ID ?? ''

export type LiffStatus = 'disabled' | 'loading' | 'ready' | 'error'

let initPromise: Promise<void> | null = null
let status: LiffStatus = LIFF_ID ? 'loading' : 'disabled'
let initError = ''
const listeners = new Set<() => void>()

function setStatus(s: LiffStatus) {
  status = s
  listeners.forEach((l) => l())
}

/** 初始化 LIFF（只會跑一次） */
export function initLiff(): Promise<void> {
  if (!LIFF_ID) return Promise.resolve()
  if (!initPromise) {
    initPromise = liff
      .init({ liffId: LIFF_ID })
      .then(() => setStatus('ready'))
      .catch((e: unknown) => {
        console.error('LIFF 初始化失敗', e)
        initError = 'LINE 功能初始化失敗，轉傳與 LINE 登入暫時無法使用。'
        setStatus('error')
      })
  }
  return initPromise
}

/** React hook：取得 LIFF 狀態 */
export function useLiff(): { status: LiffStatus; error: string; inClient: boolean } {
  const [, force] = useState(0)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    listeners.add(l)
    void initLiff()
    return () => {
      listeners.delete(l)
    }
  }, [])
  return { status, error: initError, inClient: isInLine() }
}

export const liffReady = () => status === 'ready'

/** 是否在 LINE App 裡（LIFF 瀏覽器或 LINE 內建瀏覽器） */
export function isInLine(): boolean {
  if (isLineUserAgent()) return true
  try {
    return status === 'ready' && liff.isInClient()
  } catch {
    return false
  }
}

/**
 * LIFF 打開時，網址會先變成 /?liff.state=%3Fcard%3Dxxxx，init 完才跳回 /?card=xxxx。
 * 這裡直接從 liff.state 解出 card，避免畫面先閃一下首頁。
 */
export function cardIdFromLocation(search: string): string | null {
  const params = new URLSearchParams(search)
  const direct = params.get('card')
  if (direct) return direct
  const state = params.get('liff.state')
  if (state) {
    const inner = new URLSearchParams(state.includes('?') ? state.slice(state.indexOf('?')) : state)
    return inner.get('card')
  }
  return null
}

/** 名片的永久連結：https://liff.line.me/{LIFF_ID}?card={cardId}（沒有 LIFF 時退回網站網址） */
export async function cardShareUrl(cardId: string): Promise<string> {
  const pageUrl = `${location.origin}/?card=${cardId}`
  if (!LIFF_ID) return pageUrl
  if (liffReady()) {
    try {
      return await liff.permanentLink.createUrlBy(pageUrl)
    } catch {
      /* 退回手動組網址 */
    }
  }
  return `https://liff.line.me/${LIFF_ID}?card=${cardId}`
}

/** 同步版本（Flex 按鈕、vCard 備註用，不需要等 LIFF） */
export function cardShareUrlSync(cardId: string): string {
  return LIFF_ID ? `https://liff.line.me/${LIFF_ID}?card=${cardId}` : `${location.origin}/?card=${cardId}`
}

export type ShareResult = 'sent' | 'cancelled' | 'unsupported' | 'login-redirect'

/**
 * 用 shareTargetPicker 轉傳名片
 * 呼叫前先檢查 liff.isApiAvailable('shareTargetPicker')，不支援回傳 'unsupported'
 */
export async function shareFlex(message: FlexMessage): Promise<ShareResult> {
  if (!liffReady()) return 'unsupported'
  // 外部瀏覽器要先登入 LINE 才能用 shareTargetPicker
  if (!liff.isLoggedIn()) {
    liff.login({ redirectUri: location.href })
    return 'login-redirect'
  }
  if (!liff.isApiAvailable('shareTargetPicker')) return 'unsupported'
  // 型別：我們的 FlexMessage 結構符合 LINE 規格，這裡轉成 SDK 的型別
  const res = await liff.shareTargetPicker([message as unknown as Parameters<typeof liff.shareTargetPicker>[0][number]])
  return res ? 'sent' : 'cancelled'
}

/** 用外部瀏覽器（Safari／Chrome）開啟目前或指定網址 */
export function openExternal(url = location.href) {
  if (liffReady()) {
    liff.openWindow({ url, external: true })
  } else {
    window.open(url, '_blank')
  }
}

// ── LINE 登入用 ───────────────────────────────────────────
export function liffIsLoggedIn(): boolean {
  return liffReady() && liff.isLoggedIn()
}

export function liffLogin(redirectUri = location.href) {
  liff.login({ redirectUri })
}

export function liffLogout() {
  if (liffReady() && liff.isLoggedIn()) liff.logout()
}

/** 取得 LINE ID token（交給 Cloud Function 驗證；絕不直接傳 userId） */
export function liffIdToken(): string | null {
  return liffReady() ? liff.getIDToken() : null
}
