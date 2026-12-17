import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { connectPush, pushState, turnOnPush } from '../push'
import { t } from '../strings'
import { nameOf, partnerOf } from '../people'
import Sheet from './Sheet'
import Icon from './Icon'

/** Turns notifications on for this phone, and sends a test. */
export default function NotifySheet({ onClose }: { onClose: () => void }) {
  const { api, session, names, showToast } = useStore()
  const partner = nameOf(partnerOf(session.user), names)
  const [state, setState] = useState(pushState)
  const [partnerOn, setPartnerOn] = useState<boolean>()
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState('')

  useEffect(() => {
    api.notifySettings().then((s) => setPartnerOn(s.partnerOn)).catch(() => {})
  }, [api])

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setReport('')
    try { await work() } catch (e) {
      showToast(t.notify.failed)
      setReport(e instanceof Error ? `${e.name}: ${e.message}` : String(e))
    }
    setBusy(false)
  }

  const turnOn = () => run(async () => { setState(await turnOnPush(api)) })
  const test = () => run(async () => {
    await connectPush(api)
    const r = await api.testNotify()
    if (!r.sent) throw new Error(t.notify.failedCode(r.code))
    showToast(t.notify.testSent)
  })

  return (
    <Sheet title={t.notify.title} onClose={onClose}>
      <p>{t.notify.intro(partner)}</p>
      {state === 'unsupported' && <p className="topic-box">{t.notify.unsupported}</p>}
      {state === 'blocked' && <p className="topic-box">{t.notify.blocked}</p>}
      {state === 'off' && <button className="primary-button wide" onClick={turnOn} disabled={busy}><Icon name="bell" />{t.notify.turnOn}</button>}
      {state === 'on' && <>
        <p className="strong with-icon"><Icon name="check" />{t.notify.isOn}</p>
        <button className="secondary-button wide" onClick={test} disabled={busy}><Icon name="bell" />{t.notify.test}</button>
      </>}
      {report && <><p className="muted small">{t.notify.report}</p><pre className="topic-box notify-report">{report}</pre></>}
      {partnerOn === false && <p className="muted small">{t.notify.partnerOff(partner)}</p>}
      <p className="muted small">{t.notify.privacy}</p>
      <p className="muted small center">{t.notify.version(__BUILD__)}</p>
    </Sheet>
  )
}
