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

export type DateRow = Base & { title: string; date: string; emoji: string; repeatsYearly: boolean; kind: string }

export type Priority = 'low' | 'normal' | 'high'

export type Todo = Base & { text: string; list: string; due: string; priority: Priority; done: boolean; doneAt: string }

export type Tables = { Notes: Note; Moods: Mood; Dates: DateRow; Todos: Todo }
export type TableName = keyof Tables

export const REACTIONS = ['❤️', '🥹', '😂', '🥰']
