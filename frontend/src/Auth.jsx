import { useState } from "react";
import { api } from "./api";
import { MessageCircleMore } from "lucide-react";

export default function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (register) {
        await api("/auth/register", { method: "POST", body: JSON.stringify({ name, username, email, password }) });
      }
      const data = await api("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      onLogin(data.token, data.user);
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <div className="brand"><span className="brand-mark"><MessageCircleMore size={24} strokeWidth={2.4} /></span><strong>ChatSpace</strong></div>
        <div className="auth-title"><h1>{register ? "Create your account" : "Welcome back"}</h1><p>{register ? "Join ChatSpace to start messaging." : "Sign in to your conversations."}</p></div>
        {register && <>
          <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></label>
          <label>Username<input placeholder="e.g. yash123" value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={24} pattern="[a-zA-Z0-9_]{3,24}" required /><small>Choose carefully — your username cannot be changed.</small></label>
        </>}
        <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete={register ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} minLength={register ? 6 : undefined} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={loading}>{loading ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
        <button type="button" className="secondary" onClick={() => { setRegister(!register); setError(""); }}>
          {register ? "Already have an account?" : "Create an account"}
        </button>
      </form>
    </div>
  );
}
