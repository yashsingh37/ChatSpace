import { useState } from "react";
import { Camera, LockKeyhole, LogOut, Settings } from "lucide-react";
import { api } from "./api";
import Avatar from "./Avatar";
import Modal from "./Modal";

export default function Profile({ user, token, connected, onLogout, onUserUpdate }) {
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function claimUsername(e) {
    e.preventDefault();
    if (user.username) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const updated = await api("/users/me/username", {
        method: "PATCH", body: JSON.stringify({ username }),
      }, token);
      onUserUpdate(updated);
      setMessage("Username set successfully");
    } catch (error) {
      setError(error.message);
      if (error.status === 409) {
        try { onUserUpdate(await api("/auth/me", {}, token)); } catch {}
      }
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
      <div className="profile-avatar-wrap">
        <Avatar user={user} />
        <span className={"status-dot " + (connected ? "live" : "")} aria-hidden="true" />
      </div>
      <div className="identity">
        <strong>{user.name}</strong>
        <small>{user.username ? "@" + user.username : "Choose a username"}</small>
      </div>
      <button type="button" className="icon-button" onClick={() => { setOpen(true); setError(""); setMessage(""); }} title="Profile settings" aria-label="Profile settings"><Settings size={19} /></button>
      <button type="button" className="icon-button" onClick={onLogout} title="Log out" aria-label="Log out"><LogOut size={19} /></button>
    </div>
    {open && <Modal title="Your profile" onClose={() => setOpen(false)}>
      <div className="profile-settings">
        <div className="profile-editor-avatar">
          <Avatar user={user} size="large-avatar" />
          <div className="identity"><strong>{user.name}</strong><small>{user.email}</small></div>
        </div>
        <label className="upload-label">
          <Camera size={17} /> Change profile picture
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={updateAvatar} disabled={loading} />
        </label>
        {user.username ? <div className="locked-field">
          <label>Username</label>
          <div className="locked-value"><span>@{user.username}</span><LockKeyhole size={17} /></div>
          <small>Your username is permanent after registration.</small>
        </div> : <form className="stacked-form" onSubmit={claimUsername}>
          <label>Choose your permanent username<input value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={24} pattern="[a-zA-Z0-9_]{3,24}" required /></label>
          <small>This can only be set once.</small>
          <button disabled={loading}>Claim username</button>
        </form>}
        {loading && <small>Updating…</small>}
        {message && <small className="online" role="status">{message}</small>}
        {error && <small className="error" role="alert">{error}</small>}
      </div>
    </Modal>}
  </>;
}
