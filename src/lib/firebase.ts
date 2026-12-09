// ─────────────────────────────────────────────────────────────
// Firebase 初始化
// VITE_USE_EMULATOR=true 時會連到本機 Emulator，不會碰到正式資料
// ─────────────────────────────────────────────────────────────
import { initializeApp } from 'firebase/app'
import { GoogleAuthProvider, connectAuthEmulator, getAuth, signInWithCredential } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions'
import { connectStorageEmulator, getStorage } from 'firebase/storage'

const env = import.meta.env

export const useEmulator = env.VITE_USE_EMULATOR === 'true'

// Emulator 模式下就算沒填正式設定也能跑（用 demo- 開頭的專案 ID）
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'demo-api-key',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'demo-line-card.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'demo-line-card',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'demo-line-card.appspot.com',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || 'demo-app-id',
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)
export const storage = getStorage(app)
export const functions = getFunctions(app, env.VITE_FUNCTIONS_REGION || 'asia-east1')

if (useEmulator) {
  const host = location.hostname
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true })
  connectFirestoreEmulator(db, host, 8080)
  connectStorageEmulator(storage, host, 9199)
  connectFunctionsEmulator(functions, host, 5001)

  // 只在 Emulator 模式：自動化測試用的 Google 登入（Auth Emulator 接受未簽章的假 ID token）
  // 正式環境（VITE_USE_EMULATOR 不是 true）不會有這個函式
  ;(window as unknown as Record<string, unknown>).__emulatorGoogleSignIn = (sub: string, name: string, email: string) =>
    signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub, name, email, email_verified: true })))
}

/** 設定檢查：正式模式缺少必要設定時，回傳中文錯誤訊息清單 */
export function checkConfig(): string[] {
  const problems: string[] = []
  if (!useEmulator) {
    if (!env.VITE_FIREBASE_API_KEY) problems.push('尚未設定 VITE_FIREBASE_API_KEY（Firebase 網頁 API 金鑰）')
    if (!env.VITE_FIREBASE_PROJECT_ID) problems.push('尚未設定 VITE_FIREBASE_PROJECT_ID（Firebase 專案 ID）')
  }
  if (!env.VITE_LIFF_ID) problems.push('尚未設定 VITE_LIFF_ID（LINE 功能會無法使用）')
  return problems
}
