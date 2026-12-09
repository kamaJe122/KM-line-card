// ─────────────────────────────────────────────────────────────
// 登入狀態（React Context）
//   - Google 登入：signInWithPopup，視窗被擋時改用 signInWithRedirect
//   - LINE 登入：liff.getIDToken() → Cloud Function lineLogin 驗證 → signInWithCustomToken
//     （外部瀏覽器會先跳到 LINE 登入頁，回來後自動完成，靠 sessionStorage 記住「登入到一半」）
// ─────────────────────────────────────────────────────────────
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithCustomToken,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toChineseError } from './errors'
import { auth, db, functions } from './firebase'
import { LIFF_ID, initLiff, liffIdToken, liffIsLoggedIn, liffLogin, liffLogout, liffReady } from './liff'

interface AuthState {
  /** undefined = 還在確認登入狀態；null = 未登入 */
  user: User | null | undefined
  /** 登入相關的中文錯誤訊息 */
  error: string
  busy: boolean
  signInWithGoogle: () => Promise<void>
  signInWithLine: () => Promise<void>
  signOut: () => Promise<void>
  clearError: () => void
}

const AuthContext = createContext<AuthState | null>(null)

/** 外部瀏覽器跳去 LINE 登入前做記號，回來時自動接著完成 */
export const LINE_PENDING_KEY = 'km-line-card:line-pending'

/** 第一次用 Google 登入時建立 users/{uid}（LINE 使用者由 Cloud Function 建立） */
async function ensureUserDoc(user: User) {
  const ref = doc(db, 'users', user.uid)
  const snap = await getDoc(ref)
  if (!snap.exists()) {
    await setDoc(ref, {
      displayName: (user.displayName ?? '').slice(0, 60),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  }
}

/** 請 Cloud Function 同步 users.providers 與 accounts/google:*（失敗不影響使用） */
export async function syncProvidersQuietly() {
  try {
    await httpsCallable(functions, 'syncProviders')()
  } catch (e) {
    console.warn('同步登入方式失敗（不影響使用）', e)
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  /** 拿 LINE ID token 換 Firebase 登入 */
  const completeLineLogin = useCallback(async () => {
    const idToken = liffIdToken()
    if (!idToken) {
      // LIFF 登入了但拿不到 ID token：通常是 LIFF App 沒勾 openid scope
      liffLogout()
      setError('拿不到 LINE 登入資訊。請確認 LIFF App 有勾選 openid，然後再登入一次。')
      return
    }
    setBusy(true)
    try {
      const { data } = await httpsCallable<{ idToken: string }, { token: string }>(functions, 'lineLogin')({ idToken })
      await signInWithCustomToken(auth, data.token)
    } catch (e) {
      const msg = toChineseError(e, 'LINE 登入失敗，請再試一次。')
      // ID token 過期：登出 LIFF，下次按按鈕會重新取得
      if (msg.includes('過期')) liffLogout()
      setError(msg)
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    // 從 signInWithRedirect 跳回來時，把錯誤顯示出來
    getRedirectResult(auth).catch((e) => setError(toChineseError(e, 'Google 登入失敗，請再試一次。')))

    // 從 LINE 登入頁跳回來：自動完成 Firebase 登入
    if (sessionStorage.getItem(LINE_PENDING_KEY) === 'login') {
      void initLiff().then(() => {
        if (liffIsLoggedIn()) {
          sessionStorage.removeItem(LINE_PENDING_KEY)
          void completeLineLogin()
        }
      })
    }

    return onAuthStateChanged(auth, (u) => {
      setUser(u)
      if (u) {
        ensureUserDoc(u)
          .then(syncProvidersQuietly)
          .catch((e) => setError(toChineseError(e, '建立使用者資料失敗，請重新整理再試一次。')))
      }
    })
  }, [completeLineLogin])

  const signInWithGoogle = useCallback(async () => {
    setError('')
    setBusy(true)
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    try {
      await signInWithPopup(auth, provider)
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        // 彈出視窗被擋 → 改用整頁跳轉
        await signInWithRedirect(auth, provider)
        return
      }
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError(toChineseError(e, 'Google 登入失敗，請再試一次。'))
      }
    } finally {
      setBusy(false)
    }
  }, [])

  const signInWithLine = useCallback(async () => {
    setError('')
    if (!LIFF_ID) {
      setError('網站尚未設定 LINE 登入（缺少 LIFF ID），請先用 Google 登入。')
      return
    }
    await initLiff()
    if (!liffReady()) {
      setError('LINE 功能初始化失敗，請重新整理再試一次。')
      return
    }
    if (!liffIsLoggedIn()) {
      // 外部瀏覽器：先跳去 LINE 登入，回來後自動接著做
      sessionStorage.setItem(LINE_PENDING_KEY, 'login')
      liffLogin()
      return
    }
    await completeLineLogin()
  }, [completeLineLogin])

  const signOut = useCallback(async () => {
    try {
      await fbSignOut(auth)
      liffLogout()
    } catch (e) {
      setError(toChineseError(e, '登出失敗，請再試一次。'))
    }
  }, [])

  const value = useMemo<AuthState>(
    () => ({ user, error, busy, signInWithGoogle, signInWithLine, signOut, clearError: () => setError('') }),
    [user, error, busy, signInWithGoogle, signInWithLine, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 必須放在 <AuthProvider> 裡面')
  return ctx
}
