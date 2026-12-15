// round avatar used in the header, profile and comments:
// shows the profile picture if there is one, otherwise the first letter of the name like before:
export default function Avatar({ name, url, className = '' }) {
  return (
    <span className={`avatar ${className}`} aria-hidden="true">
      {url ? <img src={url} alt="" /> : name.charAt(0).toUpperCase()}
    </span>
  )
}
