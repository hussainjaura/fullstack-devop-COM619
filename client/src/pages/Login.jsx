
// this needs adding to the auth endpoint when the backend team has done thier job:
function Login() {
  return (
    <section className="form-page">
      <h1>Log in</h1>
      <form>
        <label>Email <input type="email" name="email" /></label>
        <label>Password <input type="password" name="password" /></label>
        <button type="submit" className="btn">Log in</button>
      </form>
    </section>
  )
}

export default Login
