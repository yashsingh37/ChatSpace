import { useEffect, useState } from "react";
import { getMedia } from "./api";

export default function Attachment({ message, token }) {
  const [requested, setRequested] = useState(message.attachment.kind === "image");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!requested) return;
    const controller = new AbortController();
    let localUrl = "";
    setUrl("");
    setError("");
    getMedia(message._id, token, controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      localUrl = URL.createObjectURL(blob);
      setUrl(localUrl);
    }).catch((error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => {
      controller.abort();
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [message._id, requested, token, attempt]);

  return <div className="attachment">
    {!requested ? <button type="button" className="secondary" onClick={() => setRequested(true)}>
      Load video · {(message.attachment.size / 1024 / 1024).toFixed(1)} MB
    </button> : error ? <button type="button" className="secondary" onClick={() => setAttempt((n) => n + 1)}>Retry media</button> :
      !url ? <small>Loading media…</small> :
      message.attachment.kind === "image" ?
        <img className="media-image" src={url} alt={message.attachment.fileName} loading="lazy" /> :
        <video className="media-video" src={url} controls playsInline preload="metadata" />}
    {url && <a className="media-download" href={url} download={message.attachment.fileName}>Download</a>}
  </div>;
}
