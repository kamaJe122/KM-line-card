// ─────────────────────────────────────────────────────────────
// Cloud Functions 進入點
//   第 4 階段：lineLogin（驗證 LINE ID token → 發 Firebase Custom Token）
//   第 5 階段：linkAccount / unlinkAccount / deleteMyData
// ─────────────────────────────────────────────────────────────
import { initializeApp } from 'firebase-admin/app'
import { setGlobalOptions } from 'firebase-functions/v2'
import { onCall } from 'firebase-functions/v2/https'

initializeApp()

// 台灣使用者 → 部署在彰化機房（asia-east1）延遲最低
setGlobalOptions({ region: 'asia-east1', maxInstances: 10 })

/** 健康檢查：確認前端能連到 Functions（Emulator 或正式環境） */
export const ping = onCall(() => ({ ok: true, time: new Date().toISOString() }))
