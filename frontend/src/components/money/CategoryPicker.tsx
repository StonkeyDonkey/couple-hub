import type { Category } from '../../types'

export default function CategoryPicker({ categories, value, onChange }: { categories: Category[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="cat-grid">
      {categories.filter((c) => !c.archived || c.id === value).map((c) => (
        <button key={c.id} className={c.id === value ? 'cat-choice picked' : 'cat-choice'} style={{ ['--cat' as string]: c.color }} onClick={() => onChange(c.id)}>
          <span className="cat-emoji" aria-hidden>{c.emoji}</span>
          <span className="cat-name">{c.name}</span>
        </button>
      ))}
    </div>
  )
}
