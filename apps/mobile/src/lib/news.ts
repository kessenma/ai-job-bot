import { useEffect, useState } from 'react'
import { getWatchNews, type FeedItem } from '../api/companies'

// New openings at watched companies, shared by the Companies tab badge and the Find screen.
let state: { count: number; items: FeedItem[] } = { count: 0, items: [] }
const listeners = new Set<(s: typeof state) => void>()

export async function refreshNews(): Promise<void> {
  try {
    const news = await getWatchNews()
    state = { count: news.count, items: news.items }
    listeners.forEach(l => l(state))
  } catch {
    // Badge only; errors show up on the screens that load data.
  }
}

export function useNews() {
  const [value, setValue] = useState(state)
  useEffect(() => {
    listeners.add(setValue)
    return () => {
      listeners.delete(setValue)
    }
  }, [])
  return value
}
