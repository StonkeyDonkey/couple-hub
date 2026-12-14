import { useState } from 'react'
import { MOODS, type MoodName } from '../types'
import { t } from '../strings'
import MoodFace from './MoodFace'

export default function MoodPicker({ current, onPick }: { current?: MoodName; onPick: (mood: MoodName, note: string) => void }) {
  const [picked, setPicked] = useState<MoodName | undefined>(current)
  const [note, setNote] = useState('')
  return (
    <div className="mood-picker">
      <div className="mood-grid">
        {MOODS.map((m) => (
          <button key={m} className={m === picked ? 'mood-choice picked' : 'mood-choice'} onClick={() => setPicked(m)}>
            <MoodFace mood={m} size={34} />
            <span className="mood-name">{t.moods[m]}</span>
          </button>
        ))}
      </div>
      {picked && (
        <div className="row">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.moodNote} maxLength={300} />
          <button className="primary-button" onClick={() => onPick(picked, note)}>{t.save}</button>
        </div>
      )}
    </div>
  )
}
