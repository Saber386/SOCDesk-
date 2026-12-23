import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth.jsx";

export default function AuthPage({ mode }) {
  const isRegister = mode === "register";
  const { authenticate } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const body = Object.fromEntries(new FormData(event.currentTarget));
      await authenticate(`/auth/${mode}`, body);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="card auth" onSubmit={handleSubmit}>
      <h1>SOCDesk</h1>
      <p className="muted">{isRegister ? "Create an account" : "Sign in to continue"}</p>

      {isRegister && (
        <label>
          Name
          <input name="name" required minLength={2} maxLength={80} autoComplete="name" />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          required
          minLength={isRegister ? 10 : undefined}
          maxLength={128}
          autoComplete={isRegister ? "new-password" : "current-password"}
        />
      </label>

      {error && <p className="error" role="alert">{error}</p>}

      <button disabled={busy}>{isRegister ? "Create account" : "Sign in"}</button>
      <p className="muted">
        {isRegister ? (
          <>Have an account? <Link to="/login">Sign in</Link></>
        ) : (
          <>New here? <Link to="/register">Create an account</Link></>
        )}
      </p>
    </form>
  );
}
