// TODO: hook up to the auth endpoint
function Signup() {
  return (
    <section className="form-page">
      <h1>Sign up</h1>
      <form>
        <label>Username <input type="text" name="username" /></label>
        <label>Email <input type="email" name="email" /></label>
        <label>Password <input type="password" name="password" /></label>
        <button type="submit" className="btn">Create account</button>
      </form>
    </section>
  )
}

export default Signup
