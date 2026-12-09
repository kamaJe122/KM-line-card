import Placeholder from '../components/Placeholder'

export default function CardViewPage({ cardId }: { cardId: string }) {
  return (
    <Placeholder title="名片" stage={3}>
      <p className="muted">名片代碼：{cardId}</p>
    </Placeholder>
  )
}
