// ─────────────────────────────────────────────────────────────
// 向 LINE 驗證 ID token
// POST https://api.line.me/oauth2/v2.1/verify（id_token + client_id）
// 只相信這裡回傳的 sub，絕不相信前端傳來的 userId
// ─────────────────────────────────────────────────────────────
import type { LineProfile } from './core.js'

export class LineVerifyError extends Error {}

export async function verifyLineIdToken(idToken: string, channelId: string): Promise<LineProfile> {
  if (!channelId) throw new LineVerifyError('伺服器尚未設定 LINE_CHANNEL_ID')
  const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id_token: idToken, client_id: channelId }),
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    const desc = String(data.error_description ?? '')
    // 常見：IdToken expired（LIFF 快取的 token 過期）
    if (/expired/i.test(desc)) throw new LineVerifyError('LINE 登入已過期，請重新登入')
    throw new LineVerifyError(`LINE 驗證失敗：${desc || res.status}`)
  }
  if (data.aud !== channelId || typeof data.sub !== 'string') throw new LineVerifyError('LINE 驗證結果不正確')
  return { sub: data.sub, name: data.name as string | undefined, picture: data.picture as string | undefined }
}
