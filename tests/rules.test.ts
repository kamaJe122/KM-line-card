// ─────────────────────────────────────────────────────────────
// Firestore / Storage 安全規則測試（跑在 Firebase Emulator 上）
// 執行：npm run test:rules
// ─────────────────────────────────────────────────────────────
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { deleteObject, listAll, ref, uploadBytes } from 'firebase/storage'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const PROJECT_ID = 'demo-line-card'
let env: RulesTestEnvironment

// uid 是 Firebase 隨機產生的（LINE userId 只存在 accounts 對應表，不會出現在 uid 裡）
const ALICE = 'Xq3fK9aLiCeRandomUid01'
const BOB = 'Pm7rT2bObRandomUid0002'

// 合法的名片內容（建立時用）
function validCard(ownerUid: string) {
  return {
    ownerUid,
    name: '王小明',
    title: '業務經理',
    company: '小明科技',
    bio: '幫你把名片變簡單',
    phone: '0912-345-678',
    email: 'ming@example.com',
    website: 'https://example.com',
    address: '台北市信義區',
    avatarUrl: '',
    logoUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/logo.png',
    themeColor: '#06C755',
    template: 'minimal',
    buttons: [{ label: '預約諮詢', url: 'https://example.com/book' }],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  })
})

afterAll(async () => {
  await env?.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
})

/** 用 Admin 權限（跳過規則）先塞一張 Alice 的名片 */
async function seedAliceCard(cardId = 'AbCd2345') {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'cards', cardId), {
      ...validCard(ALICE),
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
    })
  })
  return cardId
}

describe('cards：名片', () => {
  it('任何人（未登入）都可以讀取名片', async () => {
    const id = await seedAliceCard()
    const guest = env.unauthenticatedContext().firestore()
    await assertSucceeds(getDoc(doc(guest, 'cards', id)))
  })

  it('本人可以建立自己的名片', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    await assertSucceeds(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), validCard(ALICE)))
  })

  it('未登入不能建立名片', async () => {
    const guest = env.unauthenticatedContext().firestore()
    await assertFails(setDoc(doc(guest, 'cards', 'Xy7kP9mQ'), validCard(ALICE)))
  })

  it('不能用別人的 ownerUid 建立名片（冒名）', async () => {
    const db = env.authenticatedContext(BOB).firestore()
    await assertFails(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), validCard(ALICE)))
  })

  it('cardId 必須是 8 碼英數（不能用 uid 當 id）', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    await assertFails(setDoc(doc(db, 'cards', ALICE), validCard(ALICE)))
    await assertFails(setDoc(doc(db, 'cards', 'short'), validCard(ALICE)))
  })

  it('不允許白名單以外的欄位', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    await assertFails(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), { ...validCard(ALICE), isAdmin: true }))
  })

  it('圖片／網站網址必須是 https', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    await assertFails(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), { ...validCard(ALICE), avatarUrl: 'http://x.com/a.png' }))
    await assertFails(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), { ...validCard(ALICE), website: 'javascript:alert(1)' }))
    await assertFails(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), { ...validCard(ALICE), mapUrl: 'http://maps.google.com/' }))
    await assertSucceeds(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), { ...validCard(ALICE), mapUrl: 'https://maps.app.goo.gl/x' }))
  })

  it('Emulator 的 http://localhost:9199 圖片網址可以存（只用在本機開發）', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    const url = 'http://127.0.0.1:9199/v0/b/demo/o/cards%2Fa.png?alt=media'
    await assertSucceeds(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), { ...validCard(ALICE), avatarUrl: url }))
    // 其他 http 網址仍然拒絕
    await assertFails(setDoc(doc(db, 'cards', 'Xy7kP9mR'), { ...validCard(ALICE), avatarUrl: 'http://evil.com:9199/a.png' }))
  })

  it('自訂按鈕最多 3 個', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    const b = { label: '按鈕', url: 'https://example.com' }
    await assertSucceeds(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), { ...validCard(ALICE), buttons: [b, b, b] }))
    await assertFails(setDoc(doc(db, 'cards', 'Xy7kP9mR'), { ...validCard(ALICE), buttons: [b, b, b, b] }))
  })

  it('按鈕連結只能是 https 或 tel（LINE 不支援 mailto）', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    await assertSucceeds(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), { ...validCard(ALICE), buttons: [{ label: '打給我', url: 'tel:0912345678' }] }))
    await assertFails(setDoc(doc(db, 'cards', 'Xy7kP9mR'), { ...validCard(ALICE), buttons: [{ label: '寫信', url: 'mailto:a@b.com' }] }))
  })

  it('姓名必填', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    await assertFails(setDoc(doc(db, 'cards', 'Xy7kP9mQ'), { ...validCard(ALICE), name: '' }))
  })

  it('本人可以修改自己的名片', async () => {
    const id = await seedAliceCard()
    const db = env.authenticatedContext(ALICE).firestore()
    await assertSucceeds(updateDoc(doc(db, 'cards', id), { title: '總經理', updatedAt: serverTimestamp() }))
  })

  it('別人不能修改我的名片', async () => {
    const id = await seedAliceCard()
    const db = env.authenticatedContext(BOB).firestore()
    await assertFails(updateDoc(doc(db, 'cards', id), { title: '被改掉了', updatedAt: serverTimestamp() }))
  })

  it('本人也不能把名片轉給別人（改 ownerUid）', async () => {
    const id = await seedAliceCard()
    const db = env.authenticatedContext(ALICE).firestore()
    await assertFails(updateDoc(doc(db, 'cards', id), { ownerUid: BOB, updatedAt: serverTimestamp() }))
  })

  it('本人可以刪除自己的名片，別人不行', async () => {
    const id = await seedAliceCard()
    await assertFails(deleteDoc(doc(env.authenticatedContext(BOB).firestore(), 'cards', id)))
    await assertFails(deleteDoc(doc(env.unauthenticatedContext().firestore(), 'cards', id)))
    await assertSucceeds(deleteDoc(doc(env.authenticatedContext(ALICE).firestore(), 'cards', id)))
  })
})

describe('accounts：登入方式對應表', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'accounts', 'line:Ubob'), { uid: BOB })
    })
  })

  it('本人可以讀自己的對應', async () => {
    const db = env.authenticatedContext(BOB).firestore()
    await assertSucceeds(getDoc(doc(db, 'accounts', 'line:Ubob')))
  })

  it('別人和未登入者讀不到', async () => {
    await assertFails(getDoc(doc(env.authenticatedContext(ALICE).firestore(), 'accounts', 'line:Ubob')))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'accounts', 'line:Ubob')))
  })

  it('用戶端一律不能寫入（只能由 Cloud Function 寫）', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    // 想把 Bob 的 LINE 綁到自己身上 → 拒絕
    await assertFails(setDoc(doc(db, 'accounts', 'line:Ubob'), { uid: ALICE }))
    await assertFails(setDoc(doc(db, 'accounts', 'google:alice'), { uid: ALICE }))
    await assertFails(deleteDoc(doc(env.authenticatedContext(BOB).firestore(), 'accounts', 'line:Ubob')))
  })
})

describe('Google 地圖金鑰與次數', () => {
  it('登入的人也讀不到、寫不了（只有 Cloud Function 可以）', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'private', 'maps'), { key: 'secret' })
      await setDoc(doc(ctx.firestore(), 'mapsUse', ALICE), { day: '2026-01-01', n: 3 })
    })
    const db = env.authenticatedContext(ALICE).firestore()
    await assertFails(getDoc(doc(db, 'private', 'maps')))
    await assertFails(setDoc(doc(db, 'private', 'maps'), { key: 'mine' }))
    await assertFails(getDoc(doc(db, 'mapsUse', ALICE)))
    await assertFails(setDoc(doc(db, 'mapsUse', ALICE), { day: '2026-01-01', n: 0 }))
  })
})

describe('users：使用者資料', () => {
  it('本人可以建立與讀取自己的資料', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    await assertSucceeds(setDoc(doc(db, 'users', ALICE), {
      displayName: 'Alice', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(getDoc(doc(db, 'users', ALICE)))
  })

  it('不能自己寫 providers（由 Cloud Function 維護）', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    await assertFails(setDoc(doc(db, 'users', ALICE), {
      displayName: 'Alice', providers: ['google', 'line'], createdAt: serverTimestamp(),
    }))
  })

  it('別人讀不到我的資料', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', ALICE), { displayName: 'Alice', createdAt: new Date() })
    })
    await assertFails(getDoc(doc(env.authenticatedContext(BOB).firestore(), 'users', ALICE)))
  })

  it('用戶端不能直接刪除 users（要走 Cloud Function 一起清資料）', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', ALICE), { displayName: 'Alice', createdAt: new Date() })
    })
    await assertFails(deleteDoc(doc(env.authenticatedContext(ALICE).firestore(), 'users', ALICE)))
  })
})

describe('Storage：大頭照與 Logo', () => {
  const png = new Uint8Array([137, 80, 78, 71])

  it('本人可以上傳圖片到自己的資料夾', async () => {
    const st = env.authenticatedContext(ALICE).storage()
    await assertSucceeds(uploadBytes(ref(st, `cards/${ALICE}/avatar.png`), png, { contentType: 'image/png' }))
  })

  it('不能上傳到別人的資料夾', async () => {
    const st = env.authenticatedContext(BOB).storage()
    await assertFails(uploadBytes(ref(st, `cards/${ALICE}/avatar.png`), png, { contentType: 'image/png' }))
  })

  it('只收圖片檔', async () => {
    const st = env.authenticatedContext(ALICE).storage()
    await assertFails(uploadBytes(ref(st, `cards/${ALICE}/evil.html`), png, { contentType: 'text/html' }))
  })

  it('任何人都能讀單張圖片，但只有本人能列出資料夾', async () => {
    const st = env.authenticatedContext(ALICE).storage()
    await uploadBytes(ref(st, `cards/${ALICE}/a.png`), png, { contentType: 'image/png' })
    await assertSucceeds(listAll(ref(st, `cards/${ALICE}`)))
    await assertFails(listAll(ref(env.authenticatedContext(BOB).storage(), `cards/${ALICE}`)))
    await assertFails(listAll(ref(env.unauthenticatedContext().storage(), `cards/${ALICE}`)))
  })

  it('別人不能刪我的圖片', async () => {
    const st = env.authenticatedContext(ALICE).storage()
    await uploadBytes(ref(st, `cards/${ALICE}/logo.png`), png, { contentType: 'image/png' })
    await assertFails(deleteObject(ref(env.authenticatedContext(BOB).storage(), `cards/${ALICE}/logo.png`)))
  })
})

describe('KM 領域白板 whiteboards/{uid}', () => {
  const item = `whiteboards/${ALICE}/boards/b1/items/i1`

  it('本人可以新增、讀取、修改、刪除自己的白板內容', async () => {
    const db = env.authenticatedContext(ALICE).firestore()
    await assertSucceeds(setDoc(doc(db, `whiteboards/${ALICE}/boards/b1`), { u: 1, j: '{}' }))
    await assertSucceeds(setDoc(doc(db, item), { u: 1, j: '{}' }))
    await assertSucceeds(getDoc(doc(db, item)))
    await assertSucceeds(updateDoc(doc(db, item), { u: 2 }))
    await assertSucceeds(deleteDoc(doc(db, item)))
  })

  it('別人和未登入的人都不能讀寫', async () => {
    for (const ctx of [env.authenticatedContext(BOB), env.unauthenticatedContext()]) {
      const db = ctx.firestore()
      await assertFails(getDoc(doc(db, item)))
      await assertFails(setDoc(doc(db, item), { u: 1, j: '{}' }))
      await assertFails(deleteDoc(doc(db, item)))
    }
  })
})
