// ─────────────────────────────────────────────────────────────
// 圖片欄位：選圖 → 壓縮 → 上傳 → 回傳網址
// ─────────────────────────────────────────────────────────────
import { useRef, useState } from 'react'
import { toChineseError } from '../lib/errors'
import { uploadCardImage, type ImageKind } from '../lib/image'

interface Props {
  uid: string
  kind: ImageKind
  label: string
  hint: string
  value: string
  onChange: (url: string) => void
  error?: string
}

export default function ImageField({ uid, kind, label, hint, value, onChange, error }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')

  async function handleFile(file: File | undefined) {
    if (!file) return
    setUploadError('')
    setUploading(true)
    try {
      onChange(await uploadCardImage(uid, kind, file))
    } catch (e) {
      setUploadError(toChineseError(e, '圖片上傳失敗，請再試一次。'))
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = '' // 允許重選同一張
    }
  }

  const shownError = uploadError || error

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="image-field">
        <div className={`image-thumb ${kind === 'avatar' ? 'image-thumb-round' : ''}`}>
          {value ? <img src={value} alt={label} /> : <span className="muted">無</span>}
        </div>
        <div className="image-actions">
          <button type="button" className="btn btn-small" onClick={() => inputRef.current?.click()} disabled={uploading}>
            {uploading ? '上傳中…' : value ? '更換' : '上傳'}
          </button>
          {value && !uploading && (
            <button type="button" className="btn btn-small btn-ghost" onClick={() => onChange('')}>移除</button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/*"
          hidden
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>
      <span className="field-hint">{hint}</span>
      {shownError && <span className="field-error" role="alert">{shownError}</span>}
    </div>
  )
}
