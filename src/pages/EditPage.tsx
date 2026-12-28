// ─────────────────────────────────────────────────────────────
// 名片編輯頁 /edit（需登入）
//   載入順序：localStorage 草稿 → Firestore 已存的名片 → 用 Google 資料預填
//   每次修改都自動存草稿；按「儲存」才寫入 Firestore
// ─────────────────────────────────────────────────────────────
import type { User } from 'firebase/auth'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CardPreview from '../components/CardPreview'
import ImageField from '../components/ImageField'
import MapField from '../components/MapField'
import LoginPanel from '../components/LoginPanel'
import { useAuth } from '../lib/auth'
import { getMyCard, saveCard } from '../lib/cards'
import { clearDraft, loadDraft, saveDraft } from '../lib/draft'
import { toChineseError } from '../lib/errors'
import { cleanupUnusedImages } from '../lib/image'
import { isFoundLink } from '../lib/maps'
import { LIMITS, normalizeCard, validateCard, type CardErrors } from '../lib/validate'
import { EMPTY_CARD, MAX_BUTTONS, TEMPLATE_LABELS, type CardContent, type CardTemplate } from '../types/card'

export default function EditPage() {
  const { user } = useAuth()
  if (user === undefined) return <div className="panel muted">確認登入狀態中…</div>
  if (user === null) return <LoginPanel />
  // key：換帳號時整個編輯器重來，避免顯示到上一個人的資料
  return <Editor key={user.uid} user={user} />
}

const THEME_PRESETS = ['#06C755', '#1E88E5', '#E53935', '#F4511E', '#8E24AA', '#00897B', '#37474F', '#C9A45C']

type Status = { kind: 'idle' } | { kind: 'error'; text: string } | { kind: 'ok'; text: string }

function Editor({ user }: { user: User }) {
  const uid = user.uid
  const [cardId, setCardId] = useState<string | null>(null)
  const [saved, setSaved] = useState<CardContent | null>(null) // Firestore 上的版本
  const [content, setContent] = useState<CardContent>(EMPTY_CARD)
  const [loaded, setLoaded] = useState(false)
  const [fromDraft, setFromDraft] = useState(false)
  const [errors, setErrors] = useState<CardErrors>({})
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [saving, setSaving] = useState(false)
  const [draftWarn, setDraftWarn] = useState('')
  const formRef = useRef<HTMLFormElement>(null)

  /** 新名片：用 Google 帳號資料預填 */
  const prefill = useMemo<CardContent>(
    () => ({
      ...EMPTY_CARD,
      name: (user.displayName ?? '').slice(0, LIMITS.name),
      email: user.email ?? '',
      avatarUrl: user.photoURL?.startsWith('https://') ? user.photoURL : '',
    }),
    [user],
  )

  // ── 初次載入 ───────────────────────────────────────────
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const draft = loadDraft(uid)
      try {
        const stored = await getMyCard(uid)
        if (cancelled) return
        setCardId(stored?.id ?? null)
        setSaved(stored?.content ?? null)
        if (draft) {
          setContent(draft)
          setFromDraft(true)
        } else {
          setContent(stored?.content ?? prefill)
        }
      } catch (e) {
        if (cancelled) return
        // 讀不到雲端也讓使用者用草稿繼續編輯
        if (draft) setContent(draft)
        setStatus({ kind: 'error', text: toChineseError(e, '讀取名片失敗，請重新整理再試一次。') })
      } finally {
        if (!cancelled) setLoaded(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [uid, prefill])

  const dirty = useMemo(() => JSON.stringify(content) !== JSON.stringify(saved ?? prefill), [content, saved, prefill])

  // ── 自動存草稿（停止輸入 300ms 後） ─────────────────────
  useEffect(() => {
    if (!loaded) return
    const t = setTimeout(() => {
      if (dirty) {
        setDraftWarn(saveDraft(uid, content) ? '' : '瀏覽器無法儲存草稿（可能是無痕模式），重新整理前請記得按「儲存」。')
      } else {
        clearDraft(uid)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [content, dirty, loaded, uid])

  // ── 欄位更新小工具 ─────────────────────────────────────
  function set<K extends keyof CardContent>(key: K, value: CardContent[K]) {
    setContent((c) => ({ ...c, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
    if (status.kind === 'ok') setStatus({ kind: 'idle' })
  }

  /** 地址改了，之前幫忙找到的地點就不準了 */
  function setAddress(v: string) {
    set('address', v)
    if (isFoundLink(content.mapUrl)) set('mapUrl', '')
  }

  /** 找的時候地址又被改掉，就不要用舊地址的結果 */
  function setFoundMap(address: string, mapUrl: string) {
    setContent((c) => (c.address.trim() === address ? { ...c, mapUrl } : c))
    setErrors((e) => ({ ...e, mapUrl: undefined }))
  }

  function setButton(i: number, field: 'label' | 'url', value: string) {
    setContent((c) => ({ ...c, buttons: c.buttons.map((b, j) => (j === i ? { ...b, [field]: value } : b)) }))
    setErrors((e) => ({ ...e, [`button${i}`]: undefined }))
  }

  function addButton() {
    if (content.buttons.length >= MAX_BUTTONS) return
    set('buttons', [...content.buttons, { label: '', url: '' }])
  }

  function removeButton(i: number) {
    set('buttons', content.buttons.filter((_, j) => j !== i))
    setErrors({})
  }

  // ── 清除草稿：回到雲端已儲存的版本 ─────────────────────
  function handleClearDraft() {
    if (!confirm('確定要清除草稿嗎？未儲存的修改會消失，回到上次儲存的版本。')) return
    clearDraft(uid)
    setContent(saved ?? prefill)
    setErrors({})
    setFromDraft(false)
    setStatus({ kind: 'ok', text: '已清除草稿。' })
  }

  // ── 儲存到 Firestore ──────────────────────────────────
  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const normalized = normalizeCard(content)
    const errs = validateCard(normalized)
    setContent(normalized)
    setErrors(errs)
    if (Object.keys(errs).length > 0) {
      setStatus({ kind: 'error', text: `有 ${Object.keys(errs).length} 個欄位需要修正，請看紅字說明。` })
      // 捲到第一個錯誤欄位
      requestAnimationFrame(() => formRef.current?.querySelector('.field-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return
    }
    setSaving(true)
    setStatus({ kind: 'idle' })
    try {
      const id = await saveCard(uid, cardId, normalized)
      setCardId(id)
      setSaved(normalized)
      setFromDraft(false)
      clearDraft(uid)
      setStatus({ kind: 'ok', text: '已儲存！' })
      void cleanupUnusedImages(uid, [normalized.avatarUrl, normalized.logoUrl])
    } catch (err) {
      setStatus({ kind: 'error', text: toChineseError(err, '儲存失敗，草稿還在，請稍後再試一次。') })
    } finally {
      setSaving(false)
    }
  }

  if (!loaded) return <div className="panel muted">載入名片中…</div>

  return (
    <div className="editor">
      <form ref={formRef} className="editor-form" onSubmit={handleSave} noValidate>
        <div className="editor-head">
          <h1>{cardId ? '編輯名片' : '建立名片'}</h1>
          {cardId && <Link className="btn btn-small" to={`/?card=${cardId}`}>查看名片</Link>}
        </div>

        {fromDraft && dirty && <div className="alert alert-info">已載入上次未儲存的草稿。</div>}
        {draftWarn && <div className="alert alert-warn">{draftWarn}</div>}

        <fieldset className="panel">
          <legend>基本資料</legend>
          <TextField label="姓名" required value={content.name} max={LIMITS.name} error={errors.name} onChange={(v) => set('name', v)} autoComplete="name" />
          <TextField label="職稱" value={content.title} max={LIMITS.title} error={errors.title} onChange={(v) => set('title', v)} autoComplete="organization-title" />
          <TextField label="公司" value={content.company} max={LIMITS.company} error={errors.company} onChange={(v) => set('company', v)} autoComplete="organization" />
          <TextField label="一句話介紹" value={content.bio} max={LIMITS.bio} error={errors.bio} onChange={(v) => set('bio', v)} multiline placeholder="例如：幫中小企業把行銷做簡單" />
        </fieldset>

        <fieldset className="panel">
          <legend>聯絡方式</legend>
          <TextField label="電話" type="tel" value={content.phone} max={LIMITS.phone} error={errors.phone} onChange={(v) => set('phone', v)} autoComplete="tel" placeholder="0912-345-678" />
          <TextField label="Email" type="email" value={content.email} max={LIMITS.email} error={errors.email} onChange={(v) => set('email', v)} autoComplete="email" />
          <TextField label="網站" type="url" value={content.website} max={LIMITS.url} error={errors.website} onChange={(v) => set('website', v)} placeholder="example.com" autoComplete="url" />
          <TextField label="地址" value={content.address} max={LIMITS.address} error={errors.address} onChange={setAddress} autoComplete="street-address" />
          <MapField card={content} error={errors.mapUrl} onChange={(v) => set('mapUrl', v)} onFound={setFoundMap} />
        </fieldset>

        <fieldset className="panel">
          <legend>圖片</legend>
          <div className="image-grid">
            <ImageField uid={uid} kind="avatar" label="大頭照" hint="建議正方形，會自動壓縮" value={content.avatarUrl} error={errors.avatarUrl} onChange={(v) => set('avatarUrl', v)} />
            <ImageField uid={uid} kind="logo" label="Logo" hint="透明背景請用 PNG" value={content.logoUrl} error={errors.logoUrl} onChange={(v) => set('logoUrl', v)} />
          </div>
        </fieldset>

        <fieldset className="panel">
          <legend>外觀</legend>
          <div className="field">
            <span className="field-label">版型</span>
            <div className="segmented" role="radiogroup" aria-label="版型">
              {(Object.keys(TEMPLATE_LABELS) as CardTemplate[]).map((t) => (
                <button type="button" key={t} role="radio" aria-checked={content.template === t} className={content.template === t ? 'on' : ''} onClick={() => set('template', t)}>
                  {TEMPLATE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">主題色{content.template === 'darkGold' && <span className="muted">（深色金版型只用在按鈕）</span>}</span>
            <div className="swatches">
              {THEME_PRESETS.map((c) => (
                <button type="button" key={c} className={`swatch ${content.themeColor.toUpperCase() === c ? 'on' : ''}`} style={{ background: c }} aria-label={`主題色 ${c}`} onClick={() => set('themeColor', c)} />
              ))}
              <label className="swatch swatch-custom" aria-label="自訂顏色">
                <input type="color" value={content.themeColor} onChange={(e) => set('themeColor', e.target.value.toUpperCase())} />
              </label>
            </div>
            {errors.themeColor && <span className="field-error">{errors.themeColor}</span>}
          </div>
        </fieldset>

        <fieldset className="panel">
          <legend>自訂按鈕（最多 {MAX_BUTTONS} 個）</legend>
          {content.buttons.length === 0 && <p className="muted">例如「預約諮詢」「看作品集」「加入官方帳號」。</p>}
          {content.buttons.map((b, i) => (
            <div className="button-row" key={i}>
              <div className="button-row-inputs">
                <input aria-label={`按鈕 ${i + 1} 文字`} placeholder="按鈕文字" value={b.label} maxLength={LIMITS.buttonLabel} onChange={(e) => setButton(i, 'label', e.target.value)} />
                <input aria-label={`按鈕 ${i + 1} 連結`} placeholder="https://… 或電話號碼" value={b.url} inputMode="url" onChange={(e) => setButton(i, 'url', e.target.value)} />
              </div>
              <button type="button" className="btn btn-small btn-ghost" onClick={() => removeButton(i)} aria-label={`刪除按鈕 ${i + 1}`}>刪除</button>
              {errors[`button${i}`] && <span className="field-error">{errors[`button${i}`]}</span>}
            </div>
          ))}
          {content.buttons.length < MAX_BUTTONS && (
            <button type="button" className="btn btn-small" onClick={addButton}>＋ 新增按鈕</button>
          )}
        </fieldset>

        {/* 底部固定的動作列（手機上永遠按得到「儲存」） */}
        <div className="action-bar">
          {status.kind === 'error' && <div className="alert alert-error" role="alert">{status.text}</div>}
          {status.kind === 'ok' && (
            <div className="alert alert-ok" role="status">
              {status.text} {cardId && <Link to={`/?card=${cardId}`}>查看名片 →</Link>}
            </div>
          )}
          <div className="action-buttons">
            <button type="button" className="btn btn-ghost" onClick={handleClearDraft} disabled={!dirty || saving}>清除草稿</button>
            <button type="submit" className="btn btn-primary" disabled={saving || (!dirty && !!saved)}>
              {saving ? '儲存中…' : dirty || !saved ? '儲存' : '已儲存 ✓'}
            </button>
          </div>
        </div>
      </form>

      <aside className="editor-preview" aria-label="名片預覽">
        <div className="preview-label">即時預覽</div>
        <CardPreview card={content} />
      </aside>
    </div>
  )
}

// ── 文字欄位 ─────────────────────────────────────────────
interface TextFieldProps {
  label: string
  value: string
  onChange: (v: string) => void
  max: number
  error?: string
  required?: boolean
  multiline?: boolean
  type?: string
  placeholder?: string
  autoComplete?: string
}

function TextField({ label, value, onChange, max, error, required, multiline, type = 'text', placeholder, autoComplete }: TextFieldProps) {
  const id = `f-${label}`
  const common = {
    id,
    value,
    placeholder,
    autoComplete,
    'aria-invalid': !!error,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
  }
  const showCount = value.length > max * 0.8
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        {required && <span className="req">*</span>}
        {showCount && <span className={`count ${value.length > max ? 'over' : ''}`}>{value.length}/{max}</span>}
      </label>
      {multiline ? <textarea rows={2} {...common} /> : <input type={type} {...common} />}
      {error && <span className="field-error" role="alert">{error}</span>}
    </div>
  )
}
