import { useEffect, useState } from 'react'
import { idbGet, idbSet } from './db'
import { useStore } from './store'

const MAX_SIDE = 1600

/** Shrinks a photo to max 1600 px on the long side, JPEG ~80 %, and returns base64. */
export async function resizePhoto(file: File): Promise<{ base64: string; mime: string; previewUrl: string }> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = url
    })
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
    return { base64: dataUrl.split(',')[1], mime: 'image/jpeg', previewUrl: dataUrl }
  } finally {
    URL.revokeObjectURL(url)
  }
}

const memory = new Map<string, string>()
const inflight = new Map<string, Promise<string>>()

/** Returns a displayable URL for a Drive photo, cached on the phone after the first load. */
export function usePhoto(photoId: string): string {
  const { api } = useStore()
  const [src, setSrc] = useState(() => memory.get(photoId) || '')
  useEffect(() => {
    if (!photoId || memory.has(photoId)) { setSrc(memory.get(photoId) || ''); return }
    let alive = true
    let p = inflight.get(photoId)
    if (!p) {
      p = (async () => {
        const cached = await idbGet<string>('photos', photoId)
        if (cached) return cached
        const res = await api.photo(photoId)
        const dataUrl = `data:${res.mime};base64,${res.base64}`
        await idbSet('photos', photoId, dataUrl)
        return dataUrl
      })()
      inflight.set(photoId, p)
    }
    p.then((u) => { memory.set(photoId, u); if (alive) setSrc(u) })
      .catch(() => inflight.delete(photoId))
    return () => { alive = false }
  }, [photoId, api])
  return src
}

/** Put a just-uploaded photo straight into the cache so it shows without downloading. */
export function cachePhoto(photoId: string, dataUrl: string) {
  memory.set(photoId, dataUrl)
  idbSet('photos', photoId, dataUrl)
}
