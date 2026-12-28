// ─────────────────────────────────────────────────────────────
// 帳號核心邏輯測試（跑在 Auth + Firestore Emulator 上）
// 執行：在專案根目錄 npm test
// ─────────────────────────────────────────────────────────────
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { beforeEach, describe, expect, it } from 'vitest'
import { AccountError, deleteUserData, linkLine, resolveLineUser, syncProviders, unlinkLine } from '../src/core.js'

const PROJECT = 'demo-line-card'
initializeApp({ projectId: PROJECT })
const db = getFirestore()
const auth = getAuth()

async function clearAll() {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' })
}

/** 建立一個「用 Google 登入」的使用者 */
async function googleUser(uid: string, googleId: string) {
  await auth.importUsers([{ uid, displayName: 'G 使用者', providerData: [{ uid: googleId, providerId: 'google.com', email: `${googleId}@gmail.com` }] }])
}

const fakeBucket = () => {
  const calls: string[] = []
  return { calls, deleteFiles: async ({ prefix }: { prefix: string }) => void calls.push(prefix) }
}

beforeEach(clearAll)

describe('LINE 登入：resolveLineUser', () => {
  it('第一次登入：建立隨機 uid（不含 LINE userId），寫入 accounts 與 users', async () => {
    const r = await resolveLineUser(db, auth, { sub: 'U1234567890abcdef', name: '小明', picture: 'https://p.example/a.jpg' })
    expect(r.created).toBe(true)
    expect(r.uid).not.toContain('U1234567890abcdef')
    expect(r.uid).toMatch(/^[A-Za-z0-9]{20}$/)
    expect((await db.doc('accounts/line:U1234567890abcdef').get()).get('uid')).toBe(r.uid)
    expect((await db.doc(`users/${r.uid}`).get()).get('providers')).toEqual(['line'])
    expect((await auth.getUser(r.uid)).displayName).toBe('小明')
  })

  it('第二次登入：拿到同一個 uid', async () => {
    const a = await resolveLineUser(db, auth, { sub: 'Uaaa' })
    const b = await resolveLineUser(db, auth, { sub: 'Uaaa' })
    expect(b.uid).toBe(a.uid)
    expect(b.created).toBe(false)
  })

  it('同時登入兩次（併發）也只會有一個帳號', async () => {
    const [a, b] = await Promise.all([resolveLineUser(db, auth, { sub: 'Urace' }), resolveLineUser(db, auth, { sub: 'Urace' })])
    expect(a.uid).toBe(b.uid)
  })
})

describe('帳號合併', () => {
  it('Google 使用者綁定 LINE 後，用 LINE 登入會進到同一個帳號', async () => {
    await googleUser('googleUid0000000001', 'g-111')
    const providers = await linkLine(db, auth, 'googleUid0000000001', { sub: 'Ulink' })
    expect(providers).toEqual(['google', 'line'])
    const r = await resolveLineUser(db, auth, { sub: 'Ulink' })
    expect(r.uid).toBe('googleUid0000000001')
    expect((await db.doc('accounts/google:g-111').get()).get('uid')).toBe('googleUid0000000001')
  })

  it('LINE 原本有個「沒有名片」的空帳號 → 綁定時搬過來，空帳號刪掉', async () => {
    const lineOnly = await resolveLineUser(db, auth, { sub: 'Uempty' })
    await googleUser('googleUid0000000002', 'g-222')
    await linkLine(db, auth, 'googleUid0000000002', { sub: 'Uempty' })
    expect((await db.doc('accounts/line:Uempty').get()).get('uid')).toBe('googleUid0000000002')
    await expect(auth.getUser(lineOnly.uid)).rejects.toThrow()
  })

  it('LINE 已經有自己的名片 → 拒絕綁定（不會弄丟別人的名片）', async () => {
    const lineOnly = await resolveLineUser(db, auth, { sub: 'Uhascard' })
    await db.doc('cards/AbCd2345').set({ ownerUid: lineOnly.uid, name: 'x' })
    await googleUser('googleUid0000000003', 'g-333')
    await expect(linkLine(db, auth, 'googleUid0000000003', { sub: 'Uhascard' })).rejects.toBeInstanceOf(AccountError)
    expect((await db.doc('accounts/line:Uhascard').get()).get('uid')).toBe(lineOnly.uid)
  })

  it('只有 LINE 時不能解除 LINE（至少保留一種）', async () => {
    const r = await resolveLineUser(db, auth, { sub: 'Uonly' })
    await expect(unlinkLine(db, auth, r.uid)).rejects.toThrow('至少要保留一種登入方式')
  })

  it('有 Google 時可以解除 LINE', async () => {
    await googleUser('googleUid0000000004', 'g-444')
    await linkLine(db, auth, 'googleUid0000000004', { sub: 'Ubye' })
    expect(await unlinkLine(db, auth, 'googleUid0000000004')).toEqual(['google'])
    expect((await db.doc('accounts/line:Ubye').get()).exists).toBe(false)
  })

  it('syncProviders：Google 解除後會移除 accounts/google 對應', async () => {
    await googleUser('googleUid0000000005', 'g-555')
    await syncProviders(db, auth, 'googleUid0000000005')
    expect((await db.doc('accounts/google:g-555').get()).exists).toBe(true)
    await auth.updateUser('googleUid0000000005', { providersToUnlink: ['google.com'] })
    expect(await syncProviders(db, auth, 'googleUid0000000005')).toEqual([])
    expect((await db.doc('accounts/google:g-555').get()).exists).toBe(false)
  })
})

describe('刪除我的所有資料', () => {
  it('名片、對應表、users、圖片、Auth 帳號全部刪除；別人的資料不受影響', async () => {
    const me = await resolveLineUser(db, auth, { sub: 'Ume' })
    const other = await resolveLineUser(db, auth, { sub: 'Uother' })
    await db.doc('cards/MyCard01').set({ ownerUid: me.uid, name: '我' })
    await db.doc('cards/OtCard01').set({ ownerUid: other.uid, name: '別人' })
    await db.doc(`mapsUse/${me.uid}`).set({ day: '2026-01-01', n: 1 })
    const bucket = fakeBucket()

    const r = await deleteUserData(db, auth, bucket, me.uid)
    expect(r.cards).toBe(1)
    expect((await db.doc('cards/MyCard01').get()).exists).toBe(false)
    expect((await db.doc('accounts/line:Ume').get()).exists).toBe(false)
    expect((await db.doc(`users/${me.uid}`).get()).exists).toBe(false)
    expect((await db.doc(`mapsUse/${me.uid}`).get()).exists).toBe(false)
    expect(bucket.calls).toEqual([`cards/${me.uid}/`])
    await expect(auth.getUser(me.uid)).rejects.toThrow()
    // 別人的
    expect((await db.doc('cards/OtCard01').get()).exists).toBe(true)
    expect((await db.doc('accounts/line:Uother').get()).exists).toBe(true)
  })
})
