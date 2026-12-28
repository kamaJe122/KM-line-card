// Flex Message、vCard、欄位驗證的單元測試（不需要 Emulator）
import { describe, expect, it } from 'vitest'
import { buildCardFlex, telUri } from '../src/lib/flex'
import { isFoundLink, mapsUrl, pickMapsLink } from '../src/lib/maps'
import { normalizeCard, normalizeUrl, validateCard } from '../src/lib/validate'
import { buildVCard } from '../src/lib/vcard'
import { EMPTY_CARD, type CardContent } from '../src/types/card'

const card: CardContent = {
  ...EMPTY_CARD,
  name: '王小明',
  title: '業務經理',
  company: '小明科技',
  bio: '幫你把名片變簡單',
  phone: '0912-345-678',
  email: 'ming@example.com',
  website: 'https://example.com',
  address: '台北市信義區',
  avatarUrl: 'https://firebasestorage.googleapis.com/a.jpg',
  logoUrl: 'http://not-https.example/logo.png',
  buttons: [
    { label: '預約諮詢', url: 'https://example.com/book' },
    { label: '打給我', url: 'tel:0912 345 678' },
  ],
}
const URL_ = 'https://liff.line.me/1234-abcd?card=AbCd2345'

/** 走訪整個 Flex 結構，收集所有某種 key 的值 */
function collect(obj: unknown, key: string, out: string[] = []): string[] {
  if (Array.isArray(obj)) obj.forEach((o) => collect(o, key, out))
  else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (k === key && typeof v === 'string') out.push(v)
      collect(v, key, out)
    }
  }
  return out
}

describe('Flex Message', () => {
  for (const template of ['minimal', 'darkGold'] as const) {
    describe(template, () => {
      const msg = buildCardFlex({ ...card, template }, URL_)

      it('altText 是「{姓名} 的電子名片」', () => {
        expect(msg.type).toBe('flex')
        expect(msg.altText).toBe('王小明 的電子名片')
      })

      it('所有圖片網址都是 https（http 的 Logo 會被略過）', () => {
        const urls = collect(msg, 'url')
        expect(urls.length).toBeGreaterThan(0)
        urls.forEach((u) => expect(u).toMatch(/^https:\/\//))
        expect(urls).not.toContain(card.logoUrl)
      })

      it('所有按鈕連結都是 https 或 tel（LINE 規定）', () => {
        collect(msg, 'uri').forEach((u) => expect(u).toMatch(/^(https:\/\/|tel:)/))
      })

      it('最後一個按鈕是「查看完整名片」，連到永久連結', () => {
        const footer = msg.contents.footer as { contents: { action: { label: string; uri: string } }[] }
        const last = footer.contents.at(-1)!
        expect(last.action).toMatchObject({ label: '查看完整名片', uri: URL_ })
        expect(footer.contents).toHaveLength(3)
      })

      it('電話連結去掉空白與橫線', () => {
        expect(collect(msg, 'uri')).toContain('tel:0912345678')
      })

      it('JSON 大小遠低於 LINE 上限（30KB）', () => {
        expect(JSON.stringify(msg).length).toBeLessThan(30_000)
      })
    })
  }

  it('兩種版型的顏色不同', () => {
    const a = JSON.stringify(buildCardFlex({ ...card, template: 'minimal' }, URL_))
    const b = JSON.stringify(buildCardFlex({ ...card, template: 'darkGold' }, URL_))
    expect(a).not.toBe(b)
    expect(b).toContain('#C9A45C')
  })

  it('沒大頭照時用姓名第一個字', () => {
    const msg = buildCardFlex({ ...card, avatarUrl: '' }, URL_)
    expect(collect(msg, 'text')).toContain('王')
  })

  it('telUri', () => expect(telUri('(02) 2345-6789')).toBe('tel:0223456789'))
})

describe('vCard', () => {
  const v = buildVCard(card, URL_)
  it('格式正確（CRLF、必要欄位）', () => {
    expect(v.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n')).toBe(true)
    expect(v).toContain('FN;CHARSET=UTF-8:王小明')
    expect(v).toContain('TEL;TYPE=CELL:0912345678')
    expect(v).toContain('ORG;CHARSET=UTF-8:小明科技')
    expect(v.trimEnd().endsWith('END:VCARD')).toBe(true)
  })
  it('特殊字元會跳脫', () => {
    expect(buildVCard({ ...card, company: 'A,B;C' })).toContain(String.raw`ORG;CHARSET=UTF-8:A\,B\;C`)
  })
})

describe('欄位整理與驗證', () => {
  it('網址自動補 https', () => {
    expect(normalizeUrl('example.com')).toBe('https://example.com')
    expect(normalizeUrl('0912-345-678')).toBe('tel:0912345678')
  })
  it('按鈕不能用 Email（LINE 不支援 mailto）', () => {
    const c = normalizeCard({ ...card, buttons: [{ label: '寫信', url: 'a@b.com' }] })
    expect(validateCard(c).button0).toContain('不支援 Email')
  })
  it('姓名必填', () => expect(validateCard({ ...EMPTY_CARD }).name).toBe('請填寫姓名'))
  it('合法名片沒有錯誤', () => expect(validateCard(normalizeCard({ ...card, logoUrl: '' }))).toEqual({}))
})

describe('Google 地圖連結', () => {
  const short = 'https://maps.app.goo.gl/AbCdEf123'

  it('有連結：點地址打開那一家；沒有：用地址搜尋', () => {
    expect(collect(buildCardFlex({ ...card, mapUrl: short }, URL_), 'uri')).toContain(short)
    expect(collect(buildCardFlex(card, URL_), 'uri')).toContain(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('台北市信義區')}`)
  })

  it('地圖 App 分享的「店名＋連結」整段貼上也可以', () => {
    expect(pickMapsLink(`鼎泰豐 信義店\n${short}`)).toBe(short)
    expect(pickMapsLink('http://maps.google.com/?cid=1')).toBe('https://maps.google.com/?cid=1')
    expect(pickMapsLink('  ')).toBe('')
  })

  it('只收 Google 地圖的連結', () => {
    const err = (mapUrl: string) => validateCard(normalizeCard({ ...card, mapUrl })).mapUrl
    for (const ok of ['', short, 'https://www.google.com.tw/maps/place/x', 'https://goo.gl/maps/x']) expect(err(ok)).toBeUndefined()
    for (const bad of ['https://example.com/maps', 'https://google.com.evil.example/x', '台北市', 'javascript:alert(1)']) expect(err(bad)).toBeTruthy()
    // 不合格的連結就算混進資料裡，也不會放進名片
    expect(mapsUrl({ address: 'a', mapUrl: 'https://example.com' })).toContain('query=a')
  })

  it('分得出是不是「幫我找」產生的連結', () => {
    expect(isFoundLink('https://www.google.com/maps/search/?api=1&query=a&query_place_id=ChIJ')).toBe(true)
    expect(isFoundLink(short)).toBe(false)
  })
})
