// 「幫我找」的測試：Firestore 用 Emulator，Google 用本機的假伺服器
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { findPlace } from '../src/maps.js'

const PROJECT = 'demo-line-card'
if (!getApps().length) initializeApp({ projectId: PROJECT })
const db = getFirestore()

let server: Server
let url = ''
let answer: { status: number; body: string }
let asked: { key?: string; queries: string[] }[] = []

const ok = (results: unknown[]) => ({ status: 200, body: JSON.stringify({ result: { content: [{ type: 'text', text: JSON.stringify({ results }) }] } }) })
const place = (id: string, confidence: string) => ({ entity: { place: `places/${id}` }, confidence })

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      asked.push({ key: req.headers['x-goog-api-key'] as string, queries: JSON.parse(raw).params.arguments.queries.map((q: { text: string }) => q.text) })
      res.writeHead(answer.status).end(answer.body)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`
})
afterAll(() => void server.close())
beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await db.doc('private/maps').set({ key: ' test-key\n' })
  asked = []
})

const find = (uid = 'me', company = '鼎泰豐', address = '台北市信義路五段45號') => findPlace(db, uid, company, address, url)

describe('幫我找', () => {
  it('店名＋地址找得到：連結對準那一家', async () => {
    answer = ok([place('ChIJshop', 'HIGH'), place('ChIJaddr', 'HIGH')])
    const r = await find()
    expect(asked).toEqual([{ key: 'test-key', queries: ['鼎泰豐 台北市信義路五段45號', '台北市信義路五段45號'] }])
    expect(r.sure).toBe(true)
    expect(r.mapUrl).toContain('query_place_id=ChIJshop')
    expect(new URL(r.mapUrl).searchParams.get('query')).toBe('鼎泰豐 台北市信義路五段45號')
  })

  it('店名不確定、地址很確定：用地址', async () => {
    answer = ok([place('ChIJmaybe', 'MEDIUM'), place('ChIJaddr', 'HIGH')])
    expect((await find()).mapUrl).toContain('query_place_id=ChIJaddr')
  })

  it('只有不確定的：交給使用者確認；都沒有：空字串', async () => {
    answer = ok([{}, place('ChIJmaybe', 'MEDIUM')])
    expect(await find()).toMatchObject({ sure: false, mapUrl: expect.stringContaining('ChIJmaybe') })
    answer = ok([{}, {}])
    expect(await find()).toEqual({ mapUrl: '', sure: false })
    answer = ok([{ entity: { place: 'places/x&y=1' } }])
    expect((await find()).mapUrl).toBe('')
  })

  it('最長的地址，連結也不會超過 1000 字', async () => {
    answer = ok([place('C'.repeat(200), 'HIGH')])
    expect((await find('me', '店'.repeat(60), '路'.repeat(120))).mapUrl.length).toBeLessThan(1000)
  })

  it('沒有金鑰：不問 Google，說明怎麼自己貼', async () => {
    await db.doc('private/maps').delete()
    await expect(find()).rejects.toThrow('還沒開放')
    expect(asked).toEqual([])
  })

  it('Google 拒絕：錯誤訊息不會有金鑰或英文原因', async () => {
    answer = { status: 400, body: JSON.stringify({ error: { message: 'API key not valid' } }) }
    const e = await find().catch((x: Error) => x.message)
    expect(e).toContain('現在查不到')
    expect(e).not.toContain('key')
  })

  it('一個人一天 10 次，全部的人一天 90 次', async () => {
    answer = ok([])
    for (let i = 0; i < 10; i++) await find()
    await expect(find()).rejects.toThrow('10 次')
    expect(asked.length).toBe(10)
    const day = (await db.doc('mapsUse/_all').get()).get('day')
    await db.doc('mapsUse/_all').set({ day, n: 90 })
    await expect(find('other')).rejects.toThrow('用完')
    await db.doc('mapsUse/_all').set({ day: '2020-01-01', n: 90 })
    expect((await find('other')).mapUrl).toBe('')
  })
})
