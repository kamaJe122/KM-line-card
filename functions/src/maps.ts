// ─────────────────────────────────────────────────────────────
// 用 Google 官方的地圖 MCP 伺服器找出「就是這一家」的地點
//
//   private/maps      → { key }      Google 地圖金鑰，管理員在 Firebase 主控台填
//   mapsUse/{uid|_all} → { day, n }  今天查了幾次（刪除帳號時一起刪）
//
// 只回傳地圖連結（內含 Google 准許長期保存的 Place ID），不保存其他地圖資料
// ─────────────────────────────────────────────────────────────
import type { Firestore } from 'firebase-admin/firestore'
import { AccountError } from './core.js'

const ENDPOINT = 'https://mapstools.googleapis.com/mcp'
const PER_USER = 10
/** 免費金鑰一天 100 次，留一點空間 */
const PER_DAY = 90
const PASTE = '可以先從 Google 地圖複製店家的連結貼上。'

export interface FoundPlace {
  /** 空字串 = 找不到 */
  mapUrl: string
  /** Google 很確定是這裡 */
  sure: boolean
}

/** Google 的次數在太平洋時間的半夜歸零 */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date())

async function countUse(db: Firestore, uid: string): Promise<void> {
  const mine = db.collection('mapsUse').doc(uid)
  const all = db.collection('mapsUse').doc('_all')
  const day = today()
  await db.runTransaction(async (tx) => {
    const [m, a] = await tx.getAll(mine, all)
    const count = (s: typeof m) => (s.get('day') === day ? (s.get('n') as number) : 0)
    if (count(m) >= PER_USER) throw new AccountError('failed-precondition', `一天最多幫你找 ${PER_USER} 次，明天會恢復。${PASTE}`)
    if (count(a) >= PER_DAY) throw new AccountError('failed-precondition', `今天的次數用完了，明天會恢復。${PASTE}`)
    tx.set(mine, { day, n: count(m) + 1 })
    tx.set(all, { day, n: count(a) + 1 })
  })
}

/** 只要是 Google 回傳的 place id 就只會有這些字 */
const placeId = (r: unknown): string => {
  const place = (r as { entity?: { place?: unknown } } | undefined)?.entity?.place
  return (typeof place === 'string' && /^places\/([\w-]{5,300})$/.exec(place)?.[1]) || ''
}

/** 先找「店名＋地址」，找不到再找地址本身 */
export async function findPlace(db: Firestore, uid: string, company: string, address: string, endpoint = ENDPOINT): Promise<FoundPlace> {
  if (!address) throw new AccountError('invalid-argument', '請先填地址。')
  const key = ((await db.collection('private').doc('maps').get()).get('key') as string | undefined)?.trim()
  if (!key) throw new AccountError('failed-precondition', `「幫我找」還沒開放。${PASTE}`)
  await countUse(db, uid)

  const texts = [...(company ? [`${company} ${address}`] : []), address]
  let status = 0
  let results: unknown[] = []
  let said = ''
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'X-Goog-Api-Key': key },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'resolve_names', arguments: { queries: texts.map((text) => ({ text })), regionCode: 'TW' } },
      }),
      signal: AbortSignal.timeout(10_000),
    })
    status = res.status
    const raw = (await res.text()).trim()
    // 也可能包成 event stream
    const body = JSON.parse(raw.startsWith('{') ? raw : raw.slice(raw.indexOf('data:') + 5))
    const text: string = body.result?.content?.[0]?.text ?? ''
    if (body.error || body.result?.isError) said = body.error?.message ?? text
    else results = (body.result.structuredContent ?? JSON.parse(text)).results ?? []
  } catch (e) {
    said = String(e)
  }
  if (said) {
    // 原因（不含金鑰）留給管理員看，使用者只需要知道怎麼繼續
    console.error('Google 地圖查詢失敗', status, said.slice(0, 300))
    throw new AccountError('failed-precondition', `Google 地圖現在查不到。${PASTE}`)
  }

  const found = texts.map((text, i) => ({ text, id: placeId(results[i]), sure: (results[i] as { confidence?: string })?.confidence === 'HIGH' })).filter((r) => r.id)
  const best = found.find((r) => r.sure) ?? found[0]
  if (!best) return { mapUrl: '', sure: false }
  // 中文一個字會變成 9 個字元，太長會超過網址上限；有 place id 時文字只是備用
  const query = encodeURIComponent(best.text.slice(0, 60))
  return { mapUrl: `https://www.google.com/maps/search/?api=1&query=${query}&query_place_id=${best.id}`, sure: best.sure }
}
