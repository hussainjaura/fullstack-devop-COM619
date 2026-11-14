import { Routes, Route } from 'react-router-dom'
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
          <span>Solent Spoon · Southampton · a COM619 DevOps project</span>
          {/* link to the repo like the figma footer; */}
          <span>
            Licensed under Apache 2.0 ·{' '}
            <a href="https://github.com/hussainjaura/fullstack-devop-COM619" target="_blank" rel="noreferrer">Source on GitHub</a>
          </span>
        </div>
      </footer>
      {/* shows the bottom bar on phones like figma; */}
      <BottomNav />
    </AuthProvider>
  )
}

export default App
