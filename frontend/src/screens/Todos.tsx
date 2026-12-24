import { useRef, useState, type TouchEvent } from 'react'
import { useStore } from '../store'
import { t } from '../strings'
import { formatDay, todayCairo } from '../dates'
import { nameOf } from '../people'
import { newId } from '../api'
import type { Priority, Todo } from '../types'
import Sheet from '../components/Sheet'
import Icon from '../components/Icon'

type View = 'today' | 'upcoming' | 'all'
const PRIORITY_RANK: Record<Priority, number> = { high: 0, normal: 1, low: 2 }

function addDays(ymd: string, n: number) {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

function dueLabel(due: string, today: string) {
  if (!due) return ''
  if (due < today) return `${t.todo.overdue} · ${formatDay(due)}`
  if (due === today) return t.todo.todayLabel
  if (due === addDays(today, 1)) return t.todo.tomorrow
  return formatDay(due)
}

/** Open tasks first by due date (no date last), then by priority. */
function sortOpen(a: Todo, b: Todo) {
  return (a.due || '9999').localeCompare(b.due || '9999') || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.createdAt.localeCompare(b.createdAt)
}

export default function Todos() {
  const { data, session, names, save } = useStore()
  const canEdit = session.user === 'her'
  const today = todayCairo()
  const [view, setView] = useState<View>('today')
  const [list, setList] = useState('')
  const [text, setText] = useState('')
  const [showDone, setShowDone] = useState(false)
  const [editing, setEditing] = useState<Todo | 'new' | null>(null)

  const all = Object.values(data.Todos)
  const lists = Array.from(new Set([...t.todo.defaultLists, ...all.map((x) => x.list).filter(Boolean)]))
  const inList = all.filter((x) => !list || x.list === list)

  const open = inList.filter((x) => !x.done).filter((x) =>
    view === 'today' ? x.due && x.due <= today : view === 'upcoming' ? x.due > today : true).sort(sortOpen)
  // Ticked-off tasks fold away at the bottom (Today: finished today; Upcoming: due later).
  const done = inList.filter((x) => x.done && (
    view === 'today' ? !!x.doneAt && todayCairo(new Date(x.doneAt)) === today
      : view === 'upcoming' ? x.due > today : true))
    .sort((a, b) => b.doneAt.localeCompare(a.doneAt))

  function quickAdd() {
    if (!text.trim()) return
    save('Todos', { id: newId(), text: text.trim(), list, priority: 'normal', due: view === 'today' ? today : '', done: false })
    setText('')
  }

  const empty = view === 'today' ? t.todo.emptyToday : view === 'upcoming' ? t.todo.emptyUpcoming : t.todo.emptyAll

  return (
    <div className="todos">
      <h1>{canEdit ? t.todo.title : t.todo.herTitle(nameOf('her', names))}</h1>
      {!canEdit && <p className="muted small">{t.todo.readOnly}</p>}

      <div className="seg" role="tablist">
        {(['today', 'upcoming', 'all'] as View[]).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'seg-btn active' : 'seg-btn'} onClick={() => setView(v)}>
            {t.todo[v]}
          </button>
        ))}
      </div>

      <div className="chips">
        <button className={!list ? 'chip active' : 'chip'} onClick={() => setList('')}>{t.todo.allLists}</button>
        {lists.map((l) => <button key={l} className={list === l ? 'chip active' : 'chip'} onClick={() => setList(l)}>{l}</button>)}
      </div>

      {canEdit && (
        <div className="row add-row">
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t.todo.add}
            maxLength={500} onKeyDown={(e) => e.key === 'Enter' && quickAdd()} enterKeyHint="done" />
          <button className="icon-button more" onClick={() => setEditing('new')} aria-label={t.todo.more}>⋯</button>
          <button className="primary-button" onClick={quickAdd} disabled={!text.trim()}>{t.todo.addButton}</button>
        </div>
      )}

      {open.length === 0 ? <p className="muted center empty">{empty}</p> : (
        <ul className="task-list">
          {open.map((x) => <TaskRow key={x.id} task={x} today={today} canEdit={canEdit} onEdit={() => setEditing(x)} />)}
        </ul>
      )}
      {canEdit && open.length > 0 && <p className="muted small center">{t.todo.swipeHint}</p>}

      {done.length > 0 && (
        <>
          <button className="fold" onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
            {showDone ? '▾' : '▸'} {t.todo.completed(done.length)}
          </button>
          {showDone && (
            <ul className="task-list done">
              {done.map((x) => <TaskRow key={x.id} task={x} today={today} canEdit={canEdit} onEdit={() => setEditing(x)} />)}
            </ul>
          )}
        </>
      )}

      {editing && canEdit && (
        <TaskEditor task={editing === 'new' ? null : editing} initialText={editing === 'new' ? text : ''} lists={lists}
          defaultList={list} defaultDue={view === 'today' ? today : ''}
          onClose={(added) => { if (added) setText(''); setEditing(null) }} />
      )}
    </div>
  )
}

function TaskRow({ task, today, canEdit, onEdit }: { task: Todo; today: string; canEdit: boolean; onEdit: () => void }) {
  const { save } = useStore()
  const [dx, setDx] = useState(0)
  const start = useRef<{ x: number; y: number; swiping: boolean } | null>(null)

  function toggle() {
    if (!canEdit) return
    save('Todos', { id: task.id, done: !task.done, doneAt: task.done ? '' : new Date().toISOString() })
  }

  function onTouchStart(e: TouchEvent) {
    if (!canEdit) return
    start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, swiping: false }
  }
  function onTouchMove(e: TouchEvent) {
    const s = start.current
    if (!s) return
    const x = e.touches[0].clientX - s.x
    const y = e.touches[0].clientY - s.y
    if (!s.swiping && Math.abs(x) > 10 && Math.abs(x) > Math.abs(y)) s.swiping = true
    if (s.swiping) setDx(Math.max(0, Math.min(x, 140)))
  }
  function onTouchEnd() {
    if (dx > 80) toggle()
    setDx(0)
    start.current = null
  }

  const label = dueLabel(task.due, today)
  return (
    <li className="task-wrap">
      <div className="task-swipe-bg" style={{ opacity: Math.min(dx / 80, 1) }} aria-hidden>✓</div>
      <div className={`task prio-${task.priority}${task.done ? ' is-done' : ''}`} style={{ transform: `translateX(${dx}px)`, transition: dx ? 'none' : undefined }}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        <button className={task.done ? 'check checked' : 'check'} onClick={toggle} disabled={!canEdit}
          aria-label={task.done ? t.todo.markUndone : t.todo.markDone}>{task.done ? '✓' : ''}</button>
        <button className="task-body" onClick={canEdit ? onEdit : undefined} disabled={!canEdit}>
          <span className="task-text">{task.text}</span>
          <span className="task-meta">
            {task.priority === 'high' && <span className="prio-flag with-icon"><Icon name="flag" size={13} />{t.todo.priorities.high}</span>}
            {label && <span className={`with-icon${!task.done && task.due < today ? ' overdue' : ''}`}><Icon name="calendar" size={13} />{label}</span>}
            {task.list && <span className="with-icon"><Icon name="tag" size={13} />{task.list}</span>}
          </span>
        </button>
      </div>
    </li>
  )
}

function TaskEditor({ task, initialText, lists, defaultList, defaultDue, onClose }: {
  task: Todo | null; initialText: string; lists: string[]; defaultList: string; defaultDue: string; onClose: (added?: boolean) => void
}) {
  const { save, remove } = useStore()
  const [text, setText] = useState(task?.text ?? initialText)
  const [due, setDue] = useState(task?.due ?? defaultDue)
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'normal')
  const [list, setList] = useState(task?.list ?? defaultList)
  const [customList, setCustomList] = useState('')
  const [addingList, setAddingList] = useState(false)

  function submit() {
    if (!text.trim()) return
    const finalList = addingList ? customList.trim() : list
    save('Todos', { id: task?.id ?? newId(), text: text.trim(), due, priority, list: finalList, ...(task ? {} : { done: false }) })
    onClose(!task)
  }

  return (
    <Sheet title={task ? t.todo.edit : t.todo.addButton} onClose={() => onClose()}>
      <textarea className="input textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder={t.todo.add} rows={2} maxLength={500} autoFocus={!task} />
      <label className="label">{t.todo.due}
        <div className="row tight">
          <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          {due && <button className="link-button" onClick={() => setDue('')}>{t.todo.noDue}</button>}
        </div>
      </label>
      <div className="label">{t.todo.priority}</div>
      <div className="seg">
        {(['low', 'normal', 'high'] as Priority[]).map((p) => (
          <button key={p} className={priority === p ? 'seg-btn active' : 'seg-btn'} onClick={() => setPriority(p)}>{t.todo.priorities[p]}</button>
        ))}
      </div>
      <div className="label">{t.todo.list}</div>
      <div className="chips">
        {lists.map((l) => <button key={l} className={!addingList && list === l ? 'chip active' : 'chip'} onClick={() => { setAddingList(false); setList(list === l ? '' : l) }}>{l}</button>)}
        <button className={addingList ? 'chip active' : 'chip'} onClick={() => setAddingList(true)}><Icon name="plus" size={18} />{t.todo.newList}</button>
      </div>
      {addingList && <input className="input" value={customList} onChange={(e) => setCustomList(e.target.value)} placeholder={t.todo.newList} maxLength={40} autoFocus />}
      <button className="primary-button wide" onClick={submit} disabled={!text.trim()}>{t.save}</button>
      {task && (
        <div className="center">
          <button className="danger-button" onClick={() => { if (confirm(t.todo.deleteConfirm)) { remove('Todos', task.id); onClose() } }}>{t.delete}</button>
        </div>
      )}
    </Sheet>
  )
}
