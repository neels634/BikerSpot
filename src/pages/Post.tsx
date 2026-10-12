// A single post with its replies open, for links from notifications.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { Empty } from '../components/ui'
import * as api from '../community/api'
import { useCommunity } from '../community/store'
import { PostCard } from '../community/ui'
import type { Post } from '../community/types'

export default function PostPage() {
  const { id = '' } = useParams()
  const [post, setPost] = useState<Post | null | undefined>(undefined)
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    setPost(undefined)
    setErr('')
    // Cached like any feed post, so likes and reply counts (and whether you liked it) work here too.
    api.fetchPost(id).then(async (p) => {
      if (p) await useCommunity.getState().remember([p])
      if (live) setPost(p)
    }, (e: Error) => live && setErr(e.message))
    return () => { live = false }
  }, [id])
  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/community" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-mute hover:text-ink"><ArrowLeft size={15} /> Community</Link>
      {err ? <Empty title="Couldn’t load this post" hint={err} />
        : post === undefined ? <div className="card grid place-items-center py-14" role="status" aria-label="Loading"><Loader2 size={24} className="animate-spin text-accent" /></div>
        : post === null ? <Empty title="Post not found" hint="It may have been deleted, or it’s in a private community you’re not a member of." />
        : <PostCard post={post} defaultOpen />}
    </div>
  )
}
