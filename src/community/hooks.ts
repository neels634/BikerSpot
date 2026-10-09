import { useCallback, useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import * as api from './api'
import { useCommunity } from './store'
import type { FeedTab, Post } from './types'

export interface FeedQuery { communityId?: string; authorId?: string; tab?: FeedTab; search?: string; limit?: number }

/**
 * A paginated feed. Reloads when the query changes or after the rider posts/deletes; posts are read
 * from the shared cache so likes and reply counts stay in sync across feeds.
 */
export function useFeed(query: FeedQuery, enabled = true) {
  const version = useCommunity((s) => s.feedVersion)
  const cache = useCommunity((s) => s.posts)
  const remember = useCommunity((s) => s.remember)
  const [ids, setIds] = useState<string[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const key = JSON.stringify(query)
  const seq = useRef(0)
  const limit = query.limit ?? api.PAGE

  const load = useCallback(async () => {
    if (!enabled) return
    const mine = ++seq.current
    setStatus('loading')
    try {
      const posts = await api.fetchPosts(JSON.parse(key) as FeedQuery)
      if (mine !== seq.current) return
      await remember(posts)
      setIds(posts.map((p) => p.id))
      setHasMore(posts.length === limit)
      setStatus('ready')
    } catch (e) {
      if (mine !== seq.current) return
      setError(e instanceof Error ? e.message : 'Couldn’t load posts.')
      setStatus('error')
    }
  }, [key, enabled, limit, remember])

  useEffect(() => {
    void load()
  }, [load, version])

  const loadMore = async () => {
    const last = ids.length ? cache[ids[ids.length - 1]] : undefined
    if (!last || loadingMore) return
    setLoadingMore(true)
    try {
      const posts = await api.fetchPosts({ ...(JSON.parse(key) as FeedQuery), before: last.createdAt })
      await remember(posts)
      setIds((prev) => [...prev, ...posts.map((p) => p.id).filter((id) => !prev.includes(id))])
      setHasMore(posts.length === limit)
    } catch (e) {
      useStore.getState().say(e instanceof Error ? e.message : 'Couldn’t load more posts.')
    } finally {
      setLoadingMore(false)
    }
  }

  const posts = ids.map((id) => cache[id]).filter((p): p is Post => !!p)
  return { posts, status, error, hasMore, loadingMore, loadMore, reload: load }
}
