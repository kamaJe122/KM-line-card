// ─────────────────────────────────────────────────────────────
// Cloud Functions 進入點（全部是 onCall：HTTPS + 自動帶 Firebase 登入資訊）
//
//   lineLogin       LINE ID token → 驗證 → Custom Token（不需登入）
//   linkLine        把 LINE 綁到目前帳號
//   unlinkLine      解除 LINE
//   syncProviders   重新整理已綁定的登入方式（Google 綁定／解除後呼叫）
//   deleteMyData    刪除我的名片與所有資料
//   findPlace       用公司名稱＋地址找出 Google 地圖上的店家
// ─────────────────────────────────────────────────────────────
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { setGlobalOptions } from 'firebase-functions/v2'
import { defineString } from 'firebase-functions/params'
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https'
import { AccountError, deleteUserData, linkLine as linkLineCore, resolveLineUser, syncProviders as syncCore, unlinkLine as unlinkCore } from './core.js'
import { LineVerifyError, verifyLineIdToken } from './line.js'
import { findPlace as findPlaceCore } from './maps.js'

initializeApp()
setGlobalOptions({ region: 'asia-east1', maxInstances: 10 })

/** LINE Login 頻道的 Channel ID（部署時從 functions/.env 讀取） */
const LINE_CHANNEL_ID = defineString('LINE_CHANNEL_ID', { default: '' })

const db = () => getFirestore()

function requireUid(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError('unauthenticated', '請先登入。')
  return req.auth.uid
}

function readIdToken(req: CallableRequest): string {
  const t = (req.data as { idToken?: unknown } | undefined)?.idToken
  if (typeof t !== 'string' || t.length < 20 || t.length > 4096) throw new HttpsError('invalid-argument', '缺少 LINE 登入資訊，請重新登入。')
  return t
}

/** 把內部錯誤轉成前端看得懂的中文 HttpsError */
function toHttpsError(e: unknown): HttpsError {
  if (e instanceof HttpsError) return e
  if (e instanceof AccountError) return new HttpsError(e.code, e.message)
  if (e instanceof LineVerifyError) return new HttpsError('unauthenticated', e.message)
  console.error(e)
  return new HttpsError('internal', '伺服器發生錯誤，請稍後再試。')
}

async function verify(req: CallableRequest) {
  return verifyLineIdToken(readIdToken(req), LINE_CHANNEL_ID.value())
}

export const lineLogin = onCall(async (req) => {
  try {
    const profile = await verify(req)
    const { uid } = await resolveLineUser(db(), getAuth(), profile)
    const token = await getAuth().createCustomToken(uid)
    return { token }
  } catch (e) {
    throw toHttpsError(e)
  }
})

export const linkLine = onCall(async (req) => {
  try {
    const uid = requireUid(req)
    const profile = await verify(req)
    return { providers: await linkLineCore(db(), getAuth(), uid, profile) }
  } catch (e) {
    throw toHttpsError(e)
  }
})

export const unlinkLine = onCall(async (req) => {
  try {
    return { providers: await unlinkCore(db(), getAuth(), requireUid(req)) }
  } catch (e) {
    throw toHttpsError(e)
  }
})

export const syncProviders = onCall(async (req) => {
  try {
    return { providers: await syncCore(db(), getAuth(), requireUid(req)) }
  } catch (e) {
    throw toHttpsError(e)
  }
})

export const deleteMyData = onCall(async (req) => {
  try {
    const uid = requireUid(req)
    if ((req.data as { confirm?: unknown } | undefined)?.confirm !== '刪除') {
      throw new HttpsError('failed-precondition', '請輸入「刪除」確認。')
    }
    return await deleteUserData(db(), getAuth(), getStorage().bucket(), uid)
  } catch (e) {
    throw toHttpsError(e)
  }
})

export const findPlace = onCall(async (req) => {
  try {
    const uid = requireUid(req)
    const text = (name: string, max: number) => {
      const v = (req.data as Record<string, unknown> | undefined)?.[name]
      return typeof v === 'string' ? v.trim().slice(0, max) : ''
    }
    return await findPlaceCore(db(), uid, text('company', 60), text('address', 120))
  } catch (e) {
    throw toHttpsError(e)
  }
})
