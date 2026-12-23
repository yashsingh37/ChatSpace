import { useState } from "react";
import { api } from "./api";
import Avatar from "./Avatar";

export default function Profile({ user, token, connected, onLogout, onUserUpdate }) {
  const [username, setUsername] = useState(user.username || "");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function updateUsername(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const updated = await api("/users/me/username", {
        method: "PATCH", body: JSON.stringify({ username }),
      }, token);
      onUserUpdate(updated);
      setUsername(updated.username);
      setMessage("Username updated");
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateAvatar(e) {
    const input = e.target;
    const file = input.files[0];
    if (!file) return;
    setError("");
    setMessage("");
    if (file.size > 3 * 1024 * 1024) {
      setError("Profile picture must be under 3 MB");
      input.value = "";
      return;
    }
    setLoading(true);
    try {
      const data = new FormData();
      data.append("avatar", file);
      const updated = await api("/users/me/avatar", { method: "PATCH", body: data }, token);
      onUserUpdate(updated);
      setMessage("Profile picture updated");
    } catch (error) {
      setError(error.message);
    } finally {
      input.value = "";
      setLoading(false);
    }
  }

  return <>
    <div className="profile">
      <Avatar user={user} />
      <div className="identity">
        <strong>{user.name}</strong>
        <small>{user.username ? "@" + user.username : "Choose a username"}</small>
        <small className={connected ? "online" : ""}>{connected ? "Connected" : "Disconnected"}</small>
      </div>
      <button type="button" className="secondary compact" onClick={onLogout}>Log out</button>
    </div>
    <details className="profile-settings">
      <summary>Edit profile</summary>
      <form onSubmit={updateUsername}>
        <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={24} pattern="[a-zA-Z0-9_]{3,24}" required /></label>
        <button disabled={loading}>Save username</button>
      </form>
      <label className="upload-label">
        Change profile picture
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={updateAvatar} disabled={loading} />
      </label>
      {loading && <small>Updating…</small>}
      {message && <small className="online">{message}</small>}
      {error && <small className="error">{error}</small>}
    </details>
  </>;
}
