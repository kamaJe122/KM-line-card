// ─────────────────────────────────────────────────────────────
// 圖片：前端壓縮到 800px 以內 → 上傳 Firebase Storage
// LINE Flex Message 只支援 JPEG／PNG，所以不輸出 webp
// ─────────────────────────────────────────────────────────────
import { deleteObject, getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage'
import { UserFacingError } from './errors'
import { storage } from './firebase'

const MAX_SIZE = 800
const MAX_INPUT_BYTES = 20 * 1024 * 1024

/** 壓縮圖片：長邊縮到 800px 以內；PNG 保留透明（Logo 常用），其他轉 JPEG */
export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new UserFacingError('請選擇圖片檔（JPG 或 PNG）')
  if (file.size > MAX_INPUT_BYTES) throw new UserFacingError('圖片太大了（超過 20MB），請換一張')

  let bitmap: ImageBitmap
  try {
    // from-image：套用 iPhone 照片的 EXIF 旋轉方向
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new UserFacingError('無法讀取這張圖片（可能是 HEIC 格式），請改用 JPG 或 PNG')
  }

  const scale = Math.min(1, MAX_SIZE / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new UserFacingError('瀏覽器不支援圖片處理，請換一個瀏覽器')

  const keepPng = file.type === 'image/png'
  if (!keepPng) {
    ctx.fillStyle = '#ffffff' // JPEG 沒有透明，先鋪白底
    ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()

  const type = keepPng ? 'image/png' : 'image/jpeg'
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
  if (!blob) throw new UserFacingError('圖片壓縮失敗，請換一張')
  return blob
}

export type ImageKind = 'avatar' | 'logo'

/**
 * 上傳圖片，回傳公開下載網址（https）
 * 檔名加時間戳，避免 LINE 快取到舊圖。
 * 注意：這裡「不」刪舊圖——還沒按儲存前，公開名片仍在用舊圖；
 * 舊圖會在儲存成功後由 cleanupUnusedImages 清掉。
 */
export async function uploadCardImage(uid: string, kind: ImageKind, file: File): Promise<string> {
  const blob = await compressImage(file)
  const ext = blob.type === 'image/png' ? 'png' : 'jpg'
  const fileRef = ref(storage, `cards/${uid}/${kind}-${Date.now()}.${ext}`)
  await uploadBytes(fileRef, blob, { contentType: blob.type, cacheControl: 'public, max-age=31536000' })
  return getDownloadURL(fileRef)
}

/** 儲存成功後：刪掉自己資料夾裡、名片已經沒在用的圖片（失敗不影響主流程） */
export async function cleanupUnusedImages(uid: string, keepUrls: string[]) {
  try {
    const keep = new Set(
      keepUrls.filter(Boolean).map((u) => {
        try {
          return ref(storage, u).fullPath
        } catch {
          return ''
        }
      }),
    )
    const all = await listAll(ref(storage, `cards/${uid}`))
    await Promise.all(all.items.filter((item) => !keep.has(item.fullPath)).map((item) => deleteObject(item)))
  } catch (e) {
    console.warn('清理舊圖片失敗（不影響名片）', e)
  }
}
