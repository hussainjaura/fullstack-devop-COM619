import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.js'
import { api } from '../lib/api.js'
import Avatar from './Avatar.jsx'

// shows 2 days ago style this way it looks proffesional:
function timeAgo(iso) {
  const mins = Math.floor((Date.now() - new Date(iso)) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  return days === 1 ? '1 day ago' : `${days} days ago`
}

// comments section at the bottom of the recipe page:
// guests can read them but have to log in to post one:
function Comments({ recipeId, onCountChange }) {
  // comments come from the api now instead of localStorage so everyone sees the same ones:
  const { user } = useAuth()
  const [comments, setComments] = useState([])
  const [loadError, setLoadError] = useState(null)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  // which comment is being edited and what is typed in its box:
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  // which comment is asking are you sure before it gets deleted:
  const [confirmId, setConfirmId] = useState(null)
  // stops double clicks sending the same thing twice:
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [loadedKey, setLoadedKey] = useState(null)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const requestKey = `${page}-${version}`
  const loading = loadedKey !== requestKey
  const currentLoadError = loadError?.key === requestKey ? loadError.message : null

  useEffect(() => {
    const controller = new AbortController()
    api(`/recipes/${recipeId}/comments${page === 1 ? '' : `?page=${page}`}`, { signal: controller.signal }).then(
      result => {
        if (controller.signal.aborted) return
        const count = result.pagination.total
        const pages = result.pagination.totalPages
        if (page > Math.max(1, pages)) { setPage(Math.max(1, pages)); return }
        setComments(result.data)
        setTotal(count)
        setTotalPages(pages)
        onCountChange?.(count)
        setLoadedKey(requestKey)
      },
      failure => { if (!controller.signal.aborted) setLoadError({ key: requestKey, message: failure.message }) },
    )
    return () => controller.abort()
  }, [recipeId, onCountChange, page, requestKey])

  // every button below goes through this so the busy and error stuff is in one place:
  async function send(action) {
    if (pending.current || loading) return
    pending.current = true
    setBusy(true)
    setError(null)
    try {
      await action()
      setVersion(v => v + 1)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
      pending.current = false
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    // empty comments are ignored:
    if (!text.trim()) return
    send(async () => {
      await api(`/recipes/${recipeId}/comments`, { method: 'POST', body: { body: text.trim() } })
      setText('')
      // Other people may have posted since this page loaded. Read the current
      // total before selecting the last page, where the new comment belongs.
      // If that read fails, the normal refresh below exposes a retryable error.
      const latest = await api(`/recipes/${recipeId}/comments`).catch(() => null)
      setPage(Math.max(1, latest?.pagination.totalPages ?? page))
    })
  }

  function startEdit(comment) {
    setConfirmId(null)
    setEditingId(comment.id)
    setEditText(comment.body)
  }

  function saveEdit(id) {
    if (!editText.trim()) return
    send(async () => {
      await api(`/recipes/${recipeId}/comments/${id}`, { method: 'PATCH', body: { body: editText.trim() } })
      setEditingId(null)
    })
  }

  function remove(id) {
    send(async () => {
      await api(`/recipes/${recipeId}/comments/${id}`, { method: 'DELETE' })
      setConfirmId(null)
    })
  }

  return (
    <section className="comments" id="comments">
      {/* no number until the first page has loaded, it said (0) for a second on every recipe before: */}
      <h2>Comments{loadedKey !== null && ` (${total})`}</h2>

      {user ? (
        <form className="comment-form" onSubmit={handleSubmit}>
          <Avatar name={user.name} url={user.avatarUrl} />
          <textarea
            rows="3"
            placeholder="Share a tip or ask a question"
            aria-label="Write a comment"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={busy || loading}>Post comment</button>
        </form>
      ) : (
        // from tells the login page to send you back to this recipe instead of your profile:
        <p className="meta"><Link to="/login" state={{ from: `/recipes/${recipeId}` }} className="back-link">Log in</Link> to leave a comment.</p>
      )}

      {error && <p role="alert" className="form-error">{error}</p>}
      {loading && !currentLoadError && <p role="status">Loading comments…</p>}
      {currentLoadError && <p role="alert">Comments could not be loaded right now. <button type="button" onClick={() => setVersion(v => v + 1)}>Retry comments</button></p>}

      <ul className="comment-list">
        {comments.map((c) => {
          // your own comments get a green border and the edit and delete buttons:
          const mine = Boolean(user && c.author.id === user.id)
          const edited = c.updatedAt && c.updatedAt !== c.createdAt
          return (
            <li key={c.id} className={`card comment ${mine ? 'mine' : ''}`}>
              <Avatar name={c.author.name} url={c.author.avatarUrl} />
              <div className="comment-body">
                <div className="comment-top">
                  <p className="meta">
                    <strong>{c.author.name}</strong> · {timeAgo(c.createdAt)}{edited && ' · edited'}{mine && ' · your comment'}
                  </p>
                  {/* small chips on the right like the figma design comment I made earlier, delete asks first: */}
                  {mine && editingId !== c.id && (
                    <div className="comment-actions">
                      {confirmId === c.id ? (
                        <>
                          <span className="confirm-text">Delete this comment?</span>
                          <button type="button" className="chip-btn" onClick={() => setConfirmId(null)}>Cancel</button>
                          <button type="button" className="chip-btn danger" disabled={busy || loading} onClick={() => remove(c.id)}>Yes, delete</button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="chip-btn" disabled={busy || loading} onClick={() => startEdit(c)}>Edit</button>
                          <button type="button" className="chip-btn danger" disabled={busy || loading} onClick={() => setConfirmId(c.id)}>Delete</button>
                        </>
                      )}
                    </div>
                  )}
                </div>
                {editingId === c.id ? (
                  <form className="comment-edit" onSubmit={(e) => { e.preventDefault(); saveEdit(c.id) }}>
                    <textarea
                      rows="3"
                      aria-label="Edit your comment"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                    />
                    <div className="comment-edit-actions">
                      <button type="button" className="btn btn-outline btn-small" onClick={() => setEditingId(null)}>Cancel</button>
                      <button type="submit" className="btn btn-primary btn-small" disabled={busy || loading || !editText.trim()}>Save</button>
                    </div>
                  </form>
                ) : (
                  <p>{c.body}</p>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {totalPages > 1 && <nav aria-label="Comment pages" className="pagination">
        <button type="button" disabled={busy || loading || page <= 1} onClick={() => { setEditingId(null); setConfirmId(null); setPage(p => p - 1) }}>Previous comments</button>
        <span>Page {page} of {totalPages}</span>
        <button type="button" disabled={busy || loading || page >= totalPages} onClick={() => { setEditingId(null); setConfirmId(null); setPage(p => p + 1) }}>Next comments</button>
      </nav>}
    </section>
  )
}

export default function RecipeComments(props) {
  return <Comments key={props.recipeId} {...props} />
}
