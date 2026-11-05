import { Routes, Route } from 'react-router-dom'
import Header from './components/Header.jsx'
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
          <span>Licensed under Apache 2.0</span>
        </div>
      </footer>
    </AuthProvider>
  )
}

export default App
