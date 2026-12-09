// ─────────────────────────────────────────────────────────────
// 程式內更新：定期檢查 /version.json，有新版本就提示使用者重新整理
// （網站版的「檢查更新 → 下載 → 安裝」＝ 偵測到新版 → 一鍵重新載入）
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'

export const APP_VERSION = __APP_VERSION__
export const BUILD_ID = __BUILD_ID__

const CHECK_INTERVAL = 5 * 60 * 1000 // 每 5 分鐘

export interface RemoteVersion {
  version: string
  buildId: string
  builtAt: string
}

/** 抓線上最新版本資訊；失敗回傳 null（離線等） */
export async function fetchRemoteVersion(): Promise<RemoteVersion | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    return (await res.json()) as RemoteVersion
  } catch {
    return null
  }
}

/** 回傳線上的新版本（沒有新版時為 null） */
export function useUpdateAvailable(): RemoteVersion | null {
  const [update, setUpdate] = useState<RemoteVersion | null>(null)

  useEffect(() => {
    if (import.meta.env.DEV) return // 開發模式有熱更新，不用檢查

    async function check() {
      const remote = await fetchRemoteVersion()
      if (remote && remote.buildId !== BUILD_ID) setUpdate(remote)
    }
    // 從背景切回來時（例如從 LINE 聊天室回到網頁）也檢查一次
    const onVisible = () => document.visibilityState === 'visible' && void check()

    void check()
    const timer = setInterval(check, CHECK_INTERVAL)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return update
}
