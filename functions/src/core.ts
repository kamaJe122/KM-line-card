// ─────────────────────────────────────────────────────────────
// 帳號核心邏輯（不碰 HTTP／LINE API，方便在 Emulator 上測試）
//
//   accounts/{provider:id} → { uid }     登入方式 → Firebase 使用者
//   users/{uid}.providers                 例如 ['google', 'line']
//
// uid 一律隨機產生，LINE userId 只存在 accounts 的 key 裡（不公開）
// ─────────────────────────────────────────────────────────────
import type { Auth } from 'firebase-admin/auth'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'

/** LINE 驗證後拿到的資料（只信任 LINE 驗證回傳的 sub） */
export interface LineProfile {
  sub: string
  name?: string
  picture?: string
}

/** 給前端看的中文錯誤 */
export class AccountError extends Error {
  constructor(
    public code: 'already-exists' | 'failed-precondition' | 'not-found' | 'invalid-argument',
    message: string,
  ) {
    super(message)
  }
}

export const lineKey = (sub: string) => `line:${sub}`
export const googleKey = (googleUid: string) => `google:${googleUid}`

/**
 * LINE 登入：找出（或建立）對應的 Firebase 使用者，回傳 uid
 *   - accounts/line:{sub} 已存在 → 用原本的 uid（包含已綁定 Google 的帳號）
 *   - 不存在 → 產生隨機 uid，同時寫入 accounts 與 users
 */
export async function resolveLineUser(db: Firestore, auth: Auth, profile: LineProfile): Promise<{ uid: string; created: boolean }> {
  const accountRef = db.collection('accounts').doc(lineKey(profile.sub))
  const newUid = db.collection('_').doc().id // Firestore 的 20 碼隨機 ID

  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(accountRef)
    if (snap.exists) return { uid: snap.get('uid') as string, created: false }
    tx.set(accountRef, { uid: newUid, provider: 'line', createdAt: FieldValue.serverTimestamp() })
    tx.set(db.collection('users').doc(newUid), {
      displayName: (profile.name ?? '').slice(0, 60),
      providers: ['line'],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    })
    return { uid: newUid, created: true }
  })

  if (result.created) {
    try {
      await auth.createUser({
        uid: result.uid,
        displayName: profile.name?.slice(0, 60) || undefined,
        photoURL: profile.picture?.startsWith('https://') ? profile.picture : undefined,
      })
    } catch (e) {
      if ((e as { code?: string }).code !== 'auth/uid-already-exists') throw e
    }
  }
  return result
}

/** 這個使用者有沒有名片 */
async function hasCard(db: Firestore, uid: string): Promise<boolean> {
  const q = await db.collection('cards').where('ownerUid', '==', uid).limit(1).get()
  return !q.empty
}

/**
 * 重新整理 users/{uid}.providers 與 accounts/google:*
 *   - google：以 Firebase Auth 的 providerData 為準
 *   - line：以 accounts 表為準
 */
export async function syncProviders(db: Firestore, auth: Auth, uid: string): Promise<string[]> {
  const user = await auth.getUser(uid)
  const googleIds = user.providerData.filter((p) => p.providerId === 'google.com').map((p) => p.uid)
  const mine = await db.collection('accounts').where('uid', '==', uid).get()

  const batch = db.batch()
  // 新增目前有的 Google 對應
  for (const gid of googleIds) {
    batch.set(db.collection('accounts').doc(googleKey(gid)), { uid, provider: 'google', createdAt: FieldValue.serverTimestamp() }, { merge: true })
  }
  // 移除已解除綁定的 Google 對應
  for (const d of mine.docs) {
    if (d.id.startsWith('google:') && !googleIds.includes(d.id.slice('google:'.length))) batch.delete(d.ref)
  }
  const hasLine = mine.docs.some((d) => d.id.startsWith('line:'))
  const providers = [...(googleIds.length ? ['google'] : []), ...(hasLine ? ['line'] : [])]
  batch.set(
    db.collection('users').doc(uid),
    { providers, displayName: user.displayName ?? '', updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  )
  await batch.commit()
  return providers
}

/**
 * 把 LINE 綁到目前登入的使用者上
 *   - 已綁在自己身上 → 沒事
 *   - 綁在別的帳號上：那個帳號沒有名片 → 搬過來（刪掉那個空帳號）；有名片 → 拒絕
 */
export async function linkLine(db: Firestore, auth: Auth, uid: string, profile: LineProfile): Promise<string[]> {
  const ref = db.collection('accounts').doc(lineKey(profile.sub))
  const snap = await ref.get()
  if (snap.exists) {
    const otherUid = snap.get('uid') as string
    if (otherUid !== uid) {
      if (await hasCard(db, otherUid)) {
        throw new AccountError(
          'already-exists',
          '這個 LINE 帳號已經有自己的名片了。請先用 LINE 登入，在「我的帳號」刪除那張名片的資料，再回來綁定。',
        )
      }
      // 那邊是空帳號：刪掉後把 LINE 搬過來
      await deleteUserData(db, auth, null, otherUid)
    }
  }
  await ref.set({ uid, provider: 'line', createdAt: FieldValue.serverTimestamp() })
  return syncProviders(db, auth, uid)
}

/** 解除 LINE 綁定（至少要留一種登入方式） */
export async function unlinkLine(db: Firestore, auth: Auth, uid: string): Promise<string[]> {
  const user = await auth.getUser(uid)
  const hasGoogle = user.providerData.some((p) => p.providerId === 'google.com')
  if (!hasGoogle) throw new AccountError('failed-precondition', '至少要保留一種登入方式。請先綁定 Google，才能解除 LINE。')
  const mine = await db.collection('accounts').where('uid', '==', uid).get()
  const batch = db.batch()
  mine.docs.filter((d) => d.id.startsWith('line:')).forEach((d) => batch.delete(d.ref))
  await batch.commit()
  return syncProviders(db, auth, uid)
}

/** 最小化的 Storage bucket 介面（方便測試時替換） */
export interface BucketLike {
  deleteFiles(opts: { prefix: string }): Promise<unknown>
}

/**
 * 刪除使用者的所有資料（個資法：使用者可要求刪除）
 *   cards（名片）→ Storage 圖片 → accounts 對應 → users → Firebase Auth 帳號
 */
export async function deleteUserData(db: Firestore, auth: Auth, bucket: BucketLike | null, uid: string): Promise<{ cards: number }> {
  const cards = await db.collection('cards').where('ownerUid', '==', uid).get()
  const accounts = await db.collection('accounts').where('uid', '==', uid).get()
  const batch = db.batch()
  cards.docs.forEach((d) => batch.delete(d.ref))
  accounts.docs.forEach((d) => batch.delete(d.ref))
  batch.delete(db.collection('users').doc(uid))
  batch.delete(db.collection('mapsUse').doc(uid))
  await batch.commit()

  if (bucket) await bucket.deleteFiles({ prefix: `cards/${uid}/` })

  try {
    await auth.deleteUser(uid)
  } catch (e) {
    if ((e as { code?: string }).code !== 'auth/user-not-found') throw e
  }
  return { cards: cards.size }
}
