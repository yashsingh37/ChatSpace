import { useEffect, useState } from "react";
import { Download, FileText, FileArchive, File, Play, LoaderCircle } from "lucide-react";
import { getMedia } from "./api";

export function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export function FileIcon({ name, size = 24 }) {
  if (/\.(pdf|docx?|xlsx?|pptx?|csv|txt)$/i.test(name)) return <FileText size={size} />;
  if (/\.(zip|rar|7z|tar|gz)$/i.test(name)) return <FileArchive size={size} />;
  return <File size={size} />;
}

function DownloadFile({ message, token }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const attachment = message.attachment;
  const extension = attachment.fileName.includes(".")
    ? attachment.fileName.split(".").at(-1).toUpperCase().slice(0, 8)
    : "FILE";

  async function download() {
    setLoading(true);
    setError("");
    try {
      const blob = await getMedia(message._id, token);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setError("Download failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return <div className="attachment">
    <div className="file-card">
      <div className="file-icon"><FileIcon name={attachment.fileName} /></div>
      <div className="file-info">
        <strong title={attachment.fileName}>{attachment.fileName}</strong>
        <small>{extension} · {formatFileSize(attachment.size)}</small>
      </div>
      <button type="button" className="icon-button download-button" title="Download file" aria-label={"Download " + attachment.fileName} onClick={download} disabled={loading}>
        {loading ? <LoaderCircle size={19} className="spin" /> : <Download size={19} />}
      </button>
    </div>
    {error && <small className="error" role="alert">{error}</small>}
  </div>;
}

function MediaPreview({ message, token }) {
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
    {!requested ? (
      <button type="button" className="file-card video-load" onClick={() => setRequested(true)}>
        <span className="file-icon"><Play size={23} /></span>
        <span className="file-info"><strong>Play video</strong><small>{formatFileSize(message.attachment.size)}</small></span>
      </button>
    ) : error ? <button type="button" className="secondary" onClick={() => setAttempt((n) => n + 1)}>Retry media</button> :
      !url ? <span className="media-loading"><LoaderCircle size={16} className="spin" /> Loading attachment…</span> :
      message.attachment.kind === "image" ?
        <img className="media-image" src={url} alt={message.attachment.fileName} loading="lazy" /> :
        <video className="media-video" src={url} controls playsInline preload="metadata" />}
    {url && <a className="media-download" href={url} download={message.attachment.fileName}><Download size={13} /> Download</a>}
  </div>;
}

export default function Attachment({ message, token }) {
  return message.attachment.kind === "file" ? <DownloadFile message={message} token={token} /> : <MediaPreview message={message} token={token} />;
}
