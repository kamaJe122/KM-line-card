// 顏色小工具

function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** 相對亮度（簡化版 WCAG 公式），0＝黑、1＝白 */
function luminance([r, g, b]: [number, number, number]): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

/** 依主題色算出按鈕上的文字要用黑或白（確保看得清楚） */
export function readableTextColor(hex: string): string {
  const c = rgb(hex)
  if (!c) return '#FFFFFF'
  return luminance(c) > 0.6 ? '#111111' : '#FFFFFF'
}

/**
 * 白底上的「主題色文字」（TEL／MAIL 標籤、第二顆按鈕的字）。
 * 亮黃、粉紅這類淺色直接放白底會看不清楚，所以亮度太高就自動加深，色相不變。
 */
export function readableAccent(hex: string): string {
  const c = rgb(hex)
  if (!c) return hex
  let [r, g, b] = c
  while (luminance([r, g, b]) > 0.5) {
    r = Math.round(r * 0.85); g = Math.round(g * 0.85); b = Math.round(b * 0.85)
  }
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()
}
