import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.js'
import { getComments, addComment, deleteComment } from '../data/comments.js'

// shows 2 days ago style times like the figma comments:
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
  // logged in user comes from the api session now:
  // the comments themselves are still in localStorage until there is a comments endpoint:
  const { user } = useAuth()
  const [comments, setComments] = useState(() => getComments(recipeId))
  const [text, setText] = useState('')

  // saves the new list and tells the recipe page the new count:
  function update(list) {
    setComments(list)
    onCountChange?.(list.length)
  }

  function handleSubmit(e) {
    e.preventDefault()
    // empty comments are ignored;
    if (!text.trim()) return
    update(addComment(recipeId, user.name, text.trim()))
    setText('')
  }

  return (
    <section className="comments" id="comments">
      <h2>Comments ({comments.length})</h2>

      {user ? (
        <form className="comment-form" onSubmit={handleSubmit}>
          <span className="avatar">{user.name.charAt(0).toUpperCase()}</span>
          <textarea
            rows="3"
            placeholder="Share a tip or ask a question"
            aria-label="Write a comment"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">Post comment</button>
        </form>
      ) : (
        <p className="meta"><Link to="/login" className="back-link">Log in</Link> to leave a comment.</p>
      )}

      <ul className="comment-list">
        {comments.map((c) => {
          // your own comments get a green border and a delete button:
          const mine = user && c.author === user.name
          return (
            <li key={c.id} className={`card comment ${mine ? 'mine' : ''}`}>
              <span className="avatar">{c.author.charAt(0).toUpperCase()}</span>
              <div>
                <p className="meta">
                  <strong>{c.author}</strong> · {timeAgo(c.postedAt)}{mine && ' · your comment'}
                </p>
                <p>{c.text}</p>
              </div>
              {mine && (
                <button
                  type="button"
                  className="btn btn-danger btn-small"
                  onClick={() => update(deleteComment(recipeId, c.id))}
                >
                  Delete
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default Comments
