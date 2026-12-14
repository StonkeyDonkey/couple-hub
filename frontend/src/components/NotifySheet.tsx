import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { sendPush } from '../api'
import { t } from '../strings'
import { nameOf, partnerOf } from '../people'
import Sheet from './Sheet'
import Icon from './Icon'

/** Steps to get push notifications on this phone through the free ntfy app. */
export default function NotifySheet({ onClose }: { onClose: () => void }) {
  const { api, session, names, showToast } = useStore()
  const [topic, setTopic] = useState('')
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const [report, setReport] = useState('')

  useEffect(() => {
    api.notifySettings().then((s) => setTopic(s.topic)).catch(() => setFailed(true))
  }, [api])

  async function copy() {
    try { await navigator.clipboard.writeText(topic); setCopied(true) } catch { /* the code can still be selected by hand */ }
  }

  async function test() {
    try {
      const { push } = await api.testNotify()
      const p = await sendPush(push, 'test', session.token)
      showToast(p.ok ? t.notify.testSent : t.notify.failedCode(p.code))
      setReport(p.ok ? '' : [`HTTP ${p.code}`, p.detail].filter(Boolean).join('\n'))
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      showToast(`${t.notify.failed} (${msg})`)
      setReport(msg)
    }
  }

  return (
    <Sheet title={t.notify.title} onClose={onClose}>
      <p>{t.notify.intro(nameOf(partnerOf(session.user), names))}</p>
      <ol className="steps">
        <li>{t.notify.step1}</li>
        <li>{t.notify.step2}</li>
      </ol>
      <div className="topic-box" aria-live="polite">{failed ? t.notify.failed : topic || t.notify.loading}</div>
      <button className="secondary-button wide" onClick={copy} disabled={!topic}>{copied ? t.notify.copied : t.notify.copy}</button>
      <ol className="steps" start={3}><li>{t.notify.step3}</li></ol>
      <button className="primary-button wide" onClick={test} disabled={!topic}><Icon name="bell" />{t.notify.test}</button>
      {report && <><p className="muted small">{t.notify.report}</p><pre className="topic-box notify-report">{report}</pre></>}
      <p className="muted small">{t.notify.privacy}</p>
      <p className="muted small center">{t.notify.version(__BUILD__)}</p>
    </Sheet>
  )
}
