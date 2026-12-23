import { useState } from "react";
import { API_URL } from "./api";

export default function Avatar({ user, size = "" }) {
  const [failed, setFailed] = useState("");
  const src = user?.avatar?.startsWith("/api/users/") ? API_URL + user.avatar : "";
  const initials = String(user?.name || "U").trim().split(/\s+/).slice(0, 2)
    .map((word) => word[0] || "").join("").toUpperCase();
  const className = "avatar " + size;
  return src && failed !== src ? (
    <img className={className} src={src} alt={user?.name || "Profile"} onError={() => setFailed(src)} />
  ) : <div className={className + " avatar-fallback"} aria-label={user?.name || "Profile"}>{initials}</div>;
}
