import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import DocumentPreview from '../../components/DocumentPreview'
import { InformationSession, isImageAsset } from '../../lib/informationSessions'
import { authenticatedFetch } from '../../lib/apiClient'
import { useRequireAuth } from '../../lib/auth'

export default function Workshops(){
  const router = useRouter()
  useRequireAuth(router, ['student', 'staff'])
  const [items,setItems] = useState<InformationSession[]>([])
  const [idx,setIdx] = useState(0)
  const [touchStartX, setTouchStartX] = useState<number | null>(null)

  useEffect(()=>{
    authenticatedFetch('/api/workshops')
      .then(r=>r.json())
      .then(setItems)
  },[])

  useEffect(()=>{
    if(items.length<=1) return
    const displayItemsLength = Math.min(items.length, 5)
    if(displayItemsLength<=1) return
    const t = setInterval(()=>{
      setIdx(i=> (i+1) % displayItemsLength)
    },4000)
    return ()=>clearInterval(t)
  },[items])

  const now = new Date().toISOString().slice(0,10)
  const upcoming = items.filter(i=>i.date >= now).sort((a,b)=>a.date.localeCompare(b.date))
  const past = items.filter(i=>i.date < now).sort((a,b)=>b.date.localeCompare(a.date))

  // 最新5個のみをループ表示
  const displayItems = items.slice(0, 5)
  const current = displayItems[idx % Math.max(displayItems.length, 1)]

  return (
    <div className="information-sessions-page">
      <div className="student-top">
        <div className="header">
          <h2>INFORMATION SESSION</h2>
          <Link href="/student" className="button navigation-button">戻る</Link>
        </div>
      </div>

      <div className="container">
        <div className="card">
        {current && (
          <div
            style={{display:'flex',gap:12,alignItems:'center',flexDirection:'column'}}
            onTouchStart={(event) => setTouchStartX(event.touches[0].clientX)}
            onTouchEnd={(event) => {
              if (touchStartX === null) return
              const distance = touchStartX - event.changedTouches[0].clientX
              setTouchStartX(null)
              if (Math.abs(distance) < 50) return
              const displayItemsLength = Math.min(displayItems.length, 5)
              setIdx((currentIdx) => (currentIdx + (distance > 0 ? 1 : displayItemsLength - 1)) % displayItemsLength)
            }}
          >
            <div className="workshop-preview">
              {current.pdfUrl ? (
                isImageAsset(current.pdfUrl) ? (
                  <img src={current.pdfUrl} alt={current.title} style={{width:'100%',height:'100%',objectFit:'contain',background:'#fff'}} />
                ) : (
                  <DocumentPreview src={current.pdfUrl} title={current.title} />
                )
              ) : (
                <div style={{padding:24}}><strong>{current.title}</strong></div>
              )}
            </div>
            <div className="workshop-summary">
              <div className="session-summary">
                <strong className="session-title">{current.title}</strong>
                <span className="session-date">{current.date} 開催</span>
              </div>
              <a className="button btn-blue" href={current.pdfUrl||'#'} target="_blank" rel="noreferrer">資料を開く</a>
            </div>
            <div className="carousel-dots" style={{marginTop:8}}>
              {displayItems.map((it,i)=> (
                <button key={it.id} type="button" className="carousel-dot" aria-label={`${it.title}を表示`} aria-pressed={i===idx} onClick={() => setIdx(i)} />
              ))}
            </div>
          </div>
        )}

        <h3 className="workshop-list-title">開催予定</h3>
        <div className="workshop-list student-workshop-list">
          {upcoming.map(u=> (
            <article className="workshop-item" key={u.id}>
              <div>
                <strong>{u.title}</strong>
                <span>{u.date} 開催</span>
              </div>
              {u.pdfUrl && <a className="button btn-blue" href={u.pdfUrl} target="_blank" rel="noreferrer">資料を開く</a>}
            </article>
          ))}
        </div>

        <h3 className="workshop-list-title">過去開催</h3>
        <div className="workshop-list student-workshop-list">
          {past.map(u=> (
            <article className="workshop-item" key={u.id}>
              <div>
                <strong>{u.title}</strong>
                <span>{u.date} 開催</span>
              </div>
              {u.pdfUrl && <a className="button btn-blue" href={u.pdfUrl} target="_blank" rel="noreferrer">資料を開く</a>}
            </article>
          ))}
        </div>
        </div>
      </div>
    </div>
  )
}
