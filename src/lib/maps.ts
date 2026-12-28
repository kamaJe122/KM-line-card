// ─────────────────────────────────────────────────────────────
// 名片上的 Google 地圖連結
//   - 自己貼：從 Google 地圖 App「分享」複製的整段文字也可以
//   - 幫我找：Cloud Function findPlace 找出店家，連結裡有 query_place_id
//   - 都沒有：用地址搜尋（可能會搜到別家）
// ─────────────────────────────────────────────────────────────
import type { CardContent } from '../types/card'

const MAPS_LINK = /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|maps\.google\.[a-z.]+\/|(www\.)?google\.[a-z.]+\/maps)/i

export const isMapsLink = (url: string): boolean => MAPS_LINK.test(url)

/** 從貼上的文字取出連結；地圖 App 分享的文字是「店名＋換行＋連結」 */
export function pickMapsLink(raw: string): string {
  const links = raw.match(/https?:\/\/\S+/gi)
  return (links?.find((u) => isMapsLink(u.replace(/^http:/i, 'https:'))) ?? raw).trim().replace(/^http:\/\//i, 'https://')
}

/** 「幫我找」產生的連結：地址改了就不準了 */
export const isFoundLink = (url: string): boolean => url.includes('query_place_id=')

/** 點地址要打開的網址 */
export function mapsUrl(card: Pick<CardContent, 'address' | 'mapUrl'>): string {
  if (isMapsLink(card.mapUrl)) return card.mapUrl
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(card.address)}`
}
