import type { User } from './api'

export type Base = { id: string; createdAt: string; updatedAt: string; deleted: boolean }

export type Comment = { id: string; user: User; text: string; at: string }
export type Reactions = Partial<Record<User, string>>

export type Note = Base & {
  author: User
  type: 'note' | 'memory'
  text: string
  sticker: string
  photoId: string
  memoryDate: string
  pinned: boolean
  reactions: Reactions
  replies: Comment[]
}

export const MOODS = ['happy', 'loved', 'excited', 'tired', 'stressed', 'sad', 'sick'] as const
export type MoodName = (typeof MOODS)[number]

export type Mood = Base & { user: User; date: string; mood: MoodName; note: string }

/** How many arrows someone shot on a day (tap Cupid on Home). One row per person per day. */
export type Arrow = Base & { user: User; date: string; count: number }

export type DateRow = Base & { title: string; date: string; emoji: string; repeatsYearly: boolean; kind: string }

export type DateKind = 'anniversary' | 'countdown' | 'birthday'
/** Open-when letter. For the reader, body is '' until the letter has been opened. */
export type Letter = Base & { author: User; title: string; unlockType: 'date' | 'anytime'; unlockDate: string; body: string; openedAt: string }

export type Priority = 'low' | 'normal' | 'high'

export type Todo = Base & { text: string; list: string; due: string; priority: Priority; done: boolean; doneAt: string }

export type Category = Base & { name: string; emoji: string; color: string; sortOrder: number; system: boolean; archived: boolean }
export type Budget = Base & { month: string; categoryId: string; limit: number }
export type Income = Base & { month: string; amount: number; source: string; note: string; transactionId: string }
export type Transaction = Base & {
  dedupeKey: string; source: string; kind: string; direction: 'in' | 'out'; amount: number; date: string; time: string
  merchant: string; counterparty: string; counterpartyDisplay: string; categoryId: string; note: string
  cardLast4: string; reference: string; balanceAfter: number | null; hiddenFee: number | null
  maybeCash: boolean; needsReview: boolean; parentId: string; reactions: Reactions; comments: Comment[]; raw: string
}

export type Rule = Base & { field: 'merchant' | 'counterparty'; pattern: string; categoryId: string; createdBy: string }
export type BalanceCheck = Base & { date: string; actualBalance: number; lastKnownBalance: number | null; difference: number }
export type Unparsed = Base & { receivedAt: string; raw: string; resolved: boolean }

export type Shelf = 'reading' | 'want' | 'finished'
export type Book = Base & {
  title: string; author: string; coverUrl: string; totalPages: number | null; currentPage: number; shelf: Shelf
  startedAt: string; finishedAt: string; rating: number | null; reflection: string; reactions: Reactions; comments: Comment[]
}
export type ReadingSession = Base & { bookId: string; date: string; minutes: number; fromPage: number | null; toPage: number | null; note: string }
export type BookNote = Base & { bookId: string; page: number | null; kind: 'quote' | 'note'; text: string }
export type ShowStatus = 'watching' | 'paused' | 'finished' | 'dropped' | 'want' // 'want' is for movies only
export type Show = Base & { tvmazeId: number | null; title: string; posterUrl: string; status: ShowStatus; rating: number | null; kind?: '' | 'movie' }
export type Episode = Base & { showId: string; season: number; number: number; title: string; airdate: string; watchedAt: string }
export type Reflection = Base & {
  showId: string; scope: 'episode' | 'season' | 'show'; season: number | null; number: number | null
  text: string; rating: number | null; emoji: string; reactions: Reactions; comments: Comment[]
}

export type Tables = {
  Notes: Note; Moods: Mood; Arrows: Arrow; Dates: DateRow; Letters: Letter; Todos: Todo
  Categories: Category; Budgets: Budget; Income: Income; Transactions: Transaction
  Rules: Rule; BalanceChecks: BalanceCheck; Unparsed: Unparsed
  Books: Book; ReadingSessions: ReadingSession; BookNotes: BookNote; Shows: Show; Episodes: Episode; Reflections: Reflection
}
export type TableName = keyof Tables

export const REACTIONS = ['❤️', '🥹', '😂', '🥰']
