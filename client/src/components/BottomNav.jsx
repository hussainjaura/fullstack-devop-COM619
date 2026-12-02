import { NavLink } from 'react-router-dom'

// bar at the bottom of the figma phone screen;
// it is hidden on bigger screens in index.css so the header links are used there instead;
// favourites goes to the profile page for now because that is where the favourites list is;
function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Phone navigation">
      <NavLink to="/" end>Browse</NavLink>
      <NavLink to="/profile" end>Favourites</NavLink>
      <NavLink to="/recipes/new">Create</NavLink>
      <NavLink to="/profile" end>Profile</NavLink>
    </nav>
  )
}

export default BottomNav
