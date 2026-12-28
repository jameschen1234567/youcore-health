// 線上預約（自己選時段）還沒對客人開放時看到的畫面
import { MessageButton } from './MessageButton'

export default function BookingClosed() {
  return (
    <main className="page">
      <h1>預約</h1>
      <section className="card">
        <p>線上預約準備中。想預約直接傳 LINE 給我們，我們幫你安排時間。</p>
        <MessageButton text="我想預約" label="傳 LINE 預約" />
      </section>
    </main>
  )
}
