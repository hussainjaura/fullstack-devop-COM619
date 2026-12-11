import { Routes, Route, Link } from 'react-router-dom'
import Header from './components/Header.jsx'
import BottomNav from './components/BottomNav.jsx'
import Home from './pages/Home.jsx'
import RecipeDetail from './pages/RecipeDetail.jsx'
import Login from './pages/Login.jsx'
import Signup from './pages/Signup.jsx'
import Profile from './pages/Profile.jsx'
import CreateRecipe from './pages/CreateRecipe.jsx'
import AuthProvider from './components/AuthProvider.jsx'

function App() {
  return (
    <AuthProvider>
      <Header />
      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/recipes/new" element={<CreateRecipe />} />
          {/* edit uses the create page too, the key makes it start fresh when you go between them: */}
          <Route path="/recipes/:id/edit" element={<CreateRecipe key="edit" />} />
          <Route path="/recipes/:id" element={<RecipeDetail />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
      {/* footer from the bottom of the figma home page: */}
      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <Link to="/" className="footer-logo">
              <img src="/logo.svg" alt="" width="28" height="28" />
              solent spoon
            </Link>
            <span>Solent Spoon · Southampton · a COM619 DevOps project</span>
          </div>
          <nav className="footer-links" aria-label="Footer">
            <Link to="/">Browse recipes</Link>
            <Link to="/recipes/new">Share a recipe</Link>
            {/* kept the repo link from my old footer; */}
            <a href="https://github.com/hussainjaura/fullstack-devop-COM619" target="_blank" rel="noreferrer">Source on GitHub</a>
          </nav>
          <span className="footer-licence">Licensed under Apache 2.0 · deployed with CI/CD</span>
        </div>
      </footer>
      {/* shows the bottom bar on phones like figma; */}
      <BottomNav />
    </AuthProvider>
  )
}

export default App
