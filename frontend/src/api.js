export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");

export async function api(path, options = {}, token) {
  const multipart = options.body instanceof FormData;
  const response = await fetch(API_URL + "/api" + path, {
    ...options,
    headers: {
      ...(!multipart && options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "Request failed");
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function getMedia(messageId, token, signal) {
  const response = await fetch(API_URL + "/api/messages/" + encodeURIComponent(messageId) + "/media", {
    headers: { Authorization: "Bearer " + token },
    signal,
  });
  if (!response.ok) throw new Error("Media unavailable");
  return response.blob();
}
