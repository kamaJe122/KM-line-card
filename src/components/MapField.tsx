// ─────────────────────────────────────────────────────────────
// 地址下面的「對準店家」：貼 Google 地圖連結，或按「幫我找」
// ─────────────────────────────────────────────────────────────
import { httpsCallable } from 'firebase/functions'
import { useState } from 'react'
import { toChineseError } from '../lib/errors'
import { functions } from '../lib/firebase'
import { isMapsLink, mapsUrl, pickMapsLink } from '../lib/maps'
import type { CardContent } from '../types/card'

const PASTE = '在 Google 地圖打開店家 → 分享 → 複製連結，再貼到這裡。'

interface Props {
  card: CardContent
  error?: string
  onChange: (mapUrl: string) => void
  onFound: (address: string, mapUrl: string) => void
}

export default function MapField({ card, error, onChange, onFound }: Props) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const address = card.address.trim()
  const linked = isMapsLink(card.mapUrl)

  async function find() {
    setBusy(true)
    setNote(null)
    try {
      const { data } = await httpsCallable<{ company: string; address: string }, { mapUrl: string; sure: boolean }>(functions, 'findPlace')({
        company: card.company.trim(),
        address,
      })
      if (data.mapUrl) onFound(address, data.mapUrl)
      setNote(
        data.mapUrl
          ? { ok: true, text: data.sure ? '找到了，打開確認一下是不是這裡。' : '找到一個可能的地點，請打開確認是不是這裡。' }
          : { ok: false, text: `Google 地圖找不到。${PASTE}` },
      )
    } catch (e) {
      setNote({ ok: false, text: toChineseError(e, `現在不能自動找。${PASTE}`) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="field">
      <label className="field-label" htmlFor="f-map">Google 地圖連結（選填）</label>
      <input
        id="f-map"
        value={card.mapUrl}
        inputMode="url"
        placeholder="貼上店家的連結，點地址就打開那一家"
        aria-invalid={!!error}
        onChange={(e) => {
          setNote(null)
          onChange(pickMapsLink(e.target.value))
        }}
      />
      {error && <span className="field-error" role="alert">{error}</span>}
      <div className="map-actions">
        <button type="button" className="btn btn-small" onClick={find} disabled={busy || !address}>{busy ? '正在找…' : '🔍 幫我找'}</button>
        {(address || linked) && (
          <a className="btn btn-small" href={mapsUrl(card)} target="_blank" rel="noreferrer">📍 打開看看</a>
        )}
      </div>
      {note && <span className={note.ok ? 'field-ok' : 'muted'} role="status">{note.text}</span>}
    </div>
  )
}
