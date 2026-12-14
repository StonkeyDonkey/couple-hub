import { useState } from 'react'
import { useStore } from '../../store'
import { useMoney } from '../../useMoney'
import { todayCairo } from '../../dates'
import { newId } from '../../api'
import { t } from '../../strings'
import type { Category } from '../../types'
import Sheet from '../Sheet'
import Icon from '../Icon'

const COLORS = ['#ffadad', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#a0c4ff', '#bdb2ff', '#ffc6ff', '#ffb3c8', '#b5ead7', '#e2e2e2']

export default function CategoriesSheet({ onClose }: { onClose: () => void }) {
  const { categories } = useMoney(todayCairo().slice(0, 7))
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  if (editing) return <CategoryForm category={editing === 'new' ? null : editing} nextOrder={categories.filter((c) => !c.system).length + 1} onDone={() => setEditing(null)} />
  return (
    <Sheet title={t.money.categories} onClose={onClose}>
      <ul className="plain-list">
        {categories.map((c) => (
          <li key={c.id}>
            <button className={c.archived ? 'list-line as-button archived' : 'list-line as-button'} onClick={() => setEditing(c)}>
              <span className="cat-dot" style={{ background: c.color }} aria-hidden>{c.emoji}</span>
              <span className="grow">{c.name}{c.archived ? ` · ${t.money.archived}` : ''}</span>
              <span aria-hidden>›</span>
            </button>
          </li>
        ))}
      </ul>
      <button className="primary-button wide" onClick={() => setEditing('new')}><Icon name="plus" size={18} />{t.money.newCategory}</button>
    </Sheet>
  )
}

function CategoryForm({ category, nextOrder, onDone }: { category: Category | null; nextOrder: number; onDone: () => void }) {
  const { save } = useStore()
  const [name, setName] = useState(category?.name ?? '')
  const [emoji, setEmoji] = useState(category?.emoji ?? '✨')
  const [color, setColor] = useState(category?.color ?? COLORS[0])
  const system = !!category?.system

  function submit(extra: Partial<Category> = {}) {
    if (!name.trim()) return
    save('Categories', { id: category?.id ?? newId(), name: name.trim(), emoji, color, sortOrder: category?.sortOrder ?? nextOrder, ...extra })
    onDone()
  }

  return (
    <Sheet title={category ? category.name : t.money.newCategory} onClose={onDone}>
      {system && <p className="muted small">{t.money.systemCategory}</p>}
      <label className="label">{t.money.name}
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} disabled={system} autoFocus={!category} />
      </label>
      <label className="label">{t.money.emoji}
        <input className="input emoji-input" value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={8} />
      </label>
      <div className="color-row">
        {COLORS.map((c) => <button key={c} className={c === color ? 'color-dot picked' : 'color-dot'} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />)}
      </div>
      <button className="primary-button wide" onClick={() => submit()}>{t.save}</button>
      {category && !system && (
        <div className="center">
          <button className="link-button" onClick={() => submit({ archived: !category.archived })}>
            {category.archived ? t.money.unarchive : t.money.archive}
          </button>
        </div>
      )}
    </Sheet>
  )
}
