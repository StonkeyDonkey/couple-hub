import { useRef, useState } from 'react'
import { useStore } from '../store'
import { cachePhoto, resizePhoto } from '../photos'
import { todayCairo } from '../dates'
import { newId } from '../api'
import { t } from '../strings'
import Sheet from './Sheet'

const STICKERS = ['', '💗', '🌸', '🥰', '😘', '🌙', '☀️', '🍫', '🎉', '🤍', '🧸', '✨']

export default function Composer({ type, onClose }: { type: 'note' | 'memory'; onClose: () => void }) {
  const { save, api, showToast } = useStore()
  const [text, setText] = useState('')
  const [sticker, setSticker] = useState('')
  const [memoryDate, setMemoryDate] = useState(todayCairo())
  const [photo, setPhoto] = useState<{ base64: string; mime: string; previewUrl: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  async function pickPhoto(file: File | undefined) {
    if (!file) return
    try { setPhoto(await resizePhoto(file)) } catch { showToast(t.errors.photo) }
  }

  async function post() {
    setBusy(true)
    try {
      if (type === 'note') {
        // Shows on the board straight away; saving happens in the background.
        save('Notes', { id: newId(), type: 'note', text: text.trim(), sticker })
        onClose()
        return
      }
      if (!photo) return
      const { photoId } = await api.uploadPhoto(photo.base64, photo.mime)
      cachePhoto(photoId, photo.previewUrl)
      await save('Notes', { id: newId(), type: 'memory', text: text.trim(), photoId, memoryDate })
      onClose()
    } catch {
      showToast(t.errors.save)
    } finally {
      setBusy(false)
    }
  }

  const canPost = type === 'note' ? text.trim().length > 0 : !!photo

  return (
    <Sheet title={type === 'note' ? `💌 ${t.us.newNote}` : `📸 ${t.us.newMemory}`} onClose={onClose}>
      {type === 'memory' && (
        <>
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => pickPhoto(e.target.files?.[0])} />
          {photo
            ? <img className="note-photo preview" src={photo.previewUrl} alt="" onClick={() => fileInput.current?.click()} />
            : <button className="photo-drop" onClick={() => fileInput.current?.click()}>📷 {t.us.choosePhoto}</button>}
          <label className="label">{t.us.memoryDate}
            <input className="input" type="date" value={memoryDate} max={todayCairo()} onChange={(e) => setMemoryDate(e.target.value)} />
          </label>
        </>
      )}
      <textarea className="input textarea" value={text} onChange={(e) => setText(e.target.value)}
        placeholder={type === 'note' ? t.us.writeNote : t.us.caption} maxLength={2000} rows={type === 'note' ? 5 : 2} autoFocus={type === 'note'} />
      {type === 'note' && (
        <div className="sticker-row" role="group" aria-label={t.us.sticker}>
          {STICKERS.map((s) => (
            <button key={s || 'none'} className={s === sticker ? 'sticker-choice picked' : 'sticker-choice'} onClick={() => setSticker(s)}>
              {s || <span className="small">{t.us.noSticker}</span>}
            </button>
          ))}
        </div>
      )}
      <button className="primary-button wide" onClick={post} disabled={!canPost || busy}>{busy ? t.us.posting : t.us.post}</button>
    </Sheet>
  )
}
