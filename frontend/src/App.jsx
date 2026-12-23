import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import Auth from "./Auth";
import Chat from "./Chat";

export default function App() {
  const [token, setToken] = useState(sessionStorage.getItem("token") || "");
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");

  const logout = useCallback(() => {
    sessionStorage.removeItem("token");
    setToken("");
    setUser(null);
    setError("");
  }, []);

  function login(nextToken, nextUser) {
    sessionStorage.setItem("token", nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setError("");
  }

  const updateUser = useCallback((updated) => setUser((previous) => ({ ...previous, ...updated })), []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    api("/auth/me", { signal: controller.signal }, token).then((data) => {
      if (!controller.signal.aborted) setUser(data.user || data);
    }).catch((error) => {
      if (controller.signal.aborted) return;
      if (error.status === 401 || error.status === 404) logout();
      else setError(error.message);
    });
    return () => controller.abort();
  }, [token, logout]);

  if (!token) return <Auth onLogin={login} />;
  if (!user) return <div className="auth-page"><div className="auth-card">
    <h2>ChatSpace</h2><p>{error || "Loading your profile…"}</p>
    {error && <button onClick={logout}>Back to sign in</button>}
  </div></div>;
  return <Chat token={token} user={user} onLogout={logout} onUserUpdate={updateUser} />;
}
