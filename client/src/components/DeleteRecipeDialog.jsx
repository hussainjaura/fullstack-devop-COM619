import { useEffect, useRef } from 'react'

function DeleteRecipeDialog({ title, busy, error, onCancel, onConfirm }) {
const dialogRef = useRef(null)

useEffect(() => {
    const dialog = dialogRef.current
    const previousFocus = document.activeElement

    dialog.showModal()

    return () => {
        dialog.close()
        previousFocus?.focus()
        }
    }, [])

return (
    <dialog
        ref={dialogRef}
        className="delete-dialog"
        aria-labelledby="delete-dialog-title"
        aria-describedby="delete-dialog-description"
        onCancel={(event) => {
            event.preventDefault()
            if (!busy) onCancel()
    }}
    >
        <h2 id="delete-dialog-title">Delete this recipe?</h2>
        <p id="delete-dialog-description">
        “{title}” will be permanently deleted. This cannot be undone.
    </p>

    {error && <p className="form-error" role="alert">{error}</p>}

    <div className="delete-dialog-actions">
        <button
        type="button"
        className="btn btn-outline"
        autoFocus
        disabled={busy}
        onClick={onCancel}
        >
        Cancel
        </button>
        <button
            type="button"
            className="btn delete-dialog-confirm"
            disabled={busy}
            onClick={onConfirm}
        >
        {busy ? 'Deleting…' : 'Yes, delete'}
        </button>
        </div>
    </dialog>
    )
}

export default DeleteRecipeDialog