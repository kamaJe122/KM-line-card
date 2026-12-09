// ─────────────────────────────────────────────────────────────
// 登入狀態（React Context）
//   - Google 登入：signInWithPopup，視窗被擋時改用 signInWithRedirect
//   - 第 4 階段會加上 LINE 登入（Custom Token）
// ─────────────────────────────────────────────────────────────
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toChineseError } from './errors'
import { auth, db } from './firebase'

interface AuthState {
  /** undefined = 還在確認登入狀態；null = 未登入 */
  user: User | null | undefined
  /** 登入相關的中文錯誤訊息 */
  error: string
  busy: boolean
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  clearError: () => void
}

const AuthContext = createContext<AuthState | null>(null)

/** 第一次登入時建立 users/{uid}（providers 由 Cloud Function 維護，這裡不寫） */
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    // 從 signInWithRedirect 跳回來時，把錯誤顯示出來
    getRedirectResult(auth).catch((e) => setError(toChineseError(e, 'Google 登入失敗，請再試一次。')))

    return onAuthStateChanged(auth, (u) => {
      setUser(u)
      if (u) {
        ensureUserDoc(u).catch((e) => setError(toChineseError(e, '建立使用者資料失敗，請重新整理再試一次。')))
      }
    })
  }, [])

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

  const signOut = useCallback(async () => {
    try {
      await fbSignOut(auth)
    } catch (e) {
      setError(toChineseError(e, '登出失敗，請再試一次。'))
    }
  }, [])

  const value = useMemo<AuthState>(
    () => ({ user, error, busy, signInWithGoogle, signOut, clearError: () => setError('') }),
    [user, error, busy, signInWithGoogle, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 必須放在 <AuthProvider> 裡面')
  return ctx
}
