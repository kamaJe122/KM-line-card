import { Route, Routes, useLocation } from 'react-router-dom'
import { cardIdFromLocation } from './lib/liff'
import Layout from './components/Layout'
import AccountPage from './pages/AccountPage'
import CardViewPage from './pages/CardViewPage'
import EditPage from './pages/EditPage'
import HomePage from './pages/HomePage'
import NotFoundPage from './pages/NotFoundPage'
import PrivacyPage from './pages/PrivacyPage'

// 首頁：網址帶 ?card=xxxx 時顯示公開名片，否則顯示介紹頁
// （LIFF 分享連結是 https://liff.line.me/{LIFF_ID}?card={cardId}，會打開網站根目錄）
function RootRoute() {
  const { search } = useLocation()
  const cardId = cardIdFromLocation(search)
  return cardId ? <CardViewPage cardId={cardId} /> : <HomePage />
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<RootRoute />} />
        <Route path="edit" element={<EditPage />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
