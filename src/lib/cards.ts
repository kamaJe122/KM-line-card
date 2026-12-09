// ─────────────────────────────────────────────────────────────
// Firestore：名片讀寫
// ─────────────────────────────────────────────────────────────
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import type { CardContent, CardDoc } from '../types/card'
import { EMPTY_CARD } from '../types/card'
import { generateCardId } from './cardId'
import { db } from './firebase'

export interface StoredCard {
  id: string
  content: CardContent
}

/** 從 Firestore 文件取出使用者可編輯的欄位（不認得的欄位丟掉，缺的補預設值） */
export function pickContent(data: Partial<CardDoc>): CardContent {
  const c = { ...EMPTY_CARD }
  for (const key of Object.keys(EMPTY_CARD) as (keyof CardContent)[]) {
    if (data[key] !== undefined) (c as Record<string, unknown>)[key] = data[key]
  }
  c.buttons = Array.isArray(data.buttons) ? data.buttons.map((b) => ({ label: b.label ?? '', url: b.url ?? '' })) : []
  return c
}

/** 找出這個使用者的名片（目前一人一張） */
export async function getMyCard(uid: string): Promise<StoredCard | null> {
  const q = query(collection(db, 'cards'), where('ownerUid', '==', uid), limit(1))
  const snap = await getDocs(q)
  if (snap.empty) return null
  const d = snap.docs[0]
  return { id: d.id, content: pickContent(d.data() as CardDoc) }
}

/** 公開讀取一張名片 */
export async function getCard(cardId: string): Promise<StoredCard | null> {
  const snap = await getDoc(doc(db, 'cards', cardId))
  if (!snap.exists()) return null
  return { id: snap.id, content: pickContent(snap.data() as CardDoc) }
}

/** 公開讀取一張名片（含 ownerUid，用來判斷是不是本人） */
export async function getCardWithOwner(cardId: string): Promise<(StoredCard & { ownerUid: string }) | null> {
  const snap = await getDoc(doc(db, 'cards', cardId))
  if (!snap.exists()) return null
  const data = snap.data() as CardDoc
  return { id: snap.id, content: pickContent(data), ownerUid: data.ownerUid }
}

/**
 * 儲存名片：沒有 cardId 就新建（產生 8 碼短碼），有就更新
 * content 必須先經過 normalizeCard + validateCard
 */
export async function saveCard(uid: string, cardId: string | null, content: CardContent): Promise<string> {
  if (cardId) {
    // 更新時不能動 ownerUid、createdAt（規則也會擋）
    await updateDoc(doc(db, 'cards', cardId), { ...content, updatedAt: serverTimestamp() })
    return cardId
  }
  const id = generateCardId()
  await setDoc(doc(db, 'cards', id), {
    ...content,
    ownerUid: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return id
}
