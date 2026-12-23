import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { api, API_URL } from "./api";
import Avatar from "./Avatar";
import Profile from "./Profile";
import Attachment from "./Attachment";
import { id, mergeMessages, addReceipt, preview } from "./messages";

export default function Chat({ token, user, onLogout, onUserUpdate }) {
  const userId = id(user);
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState({});
  const [pagination, setPagination] = useState({});
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState([]);
  const [groupName, setGroupName] = useState("");
  const [members, setMembers] = useState([]);
  const [presence, setPresence] = useState({});
  const [typing, setTyping] = useState({});
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [editing, setEditing] = useState(null);
  const [pending, setPending] = useState(null);
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [loadingOlder, setLoadingOlder] = useState(false);

  const socketRef = useRef(null);
  const activeRef = useRef("");
  const membersRef = useRef([]);
  const messagesRef = useRef({});
  const receiptRef = useRef(new Map());
  const typingTimers = useRef(new Map());
  const lastTyping = useRef(0);
  const bottomRef = useRef(null);
  const fileRef = useRef(null);
  const listRef = useRef(null);
  const requestSequence = useRef(0);
  const busyRef = useRef(false);
  const pendingRef = useRef(null);

  const active = conversations.find((item) => id(item) === activeId);
  const currentMessages = messages[activeId] || [];
  const other = active?.participants.find((participant) => id(participant) !== userId);
  const otherPresence = presence[id(other)];
  const lastMessageId = currentMessages.at(-1)?._id;

  function title(conversation) {
    if (!conversation) return "";
    if (conversation.isGroup) return conversation.groupName;
    return conversation.participants.find((participant) => id(participant) !== userId)?.name || "Private chat";
  }

  function setPendingMessage(value) {
    pendingRef.current = value;
    setPending(value);
  }

  function showError(error) {
    if (error.status === 401) onLogout();
    else setError(error.message || "Something went wrong");
  }

  function store(conversationId, incoming) {
    const enriched = incoming.map((message) => {
      const receipts = receiptRef.current.get(id(message)) || [];
      return receipts.reduce(addReceipt, message);
    });
    setMessages((previous) => ({
      ...previous,
      [conversationId]: mergeMessages(previous[conversationId] || [], enriched),
    }));
  }

  function mark(list) {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    for (const message of list) {
      if (id(message.sender) === userId) continue;
      const read = (message.readBy || []).map(id);
      const delivered = (message.deliveredTo || []).map(id);
      if (id(message.conversationId) === activeRef.current &&
          document.visibilityState === "visible" && !read.includes(userId)) {
        socket.emit("messageRead", id(message));
      } else if (!delivered.includes(userId)) {
        socket.emit("messageDelivered", id(message));
      }
    }
  }

  async function loadConversations() {
    const sequence = ++requestSequence.current;
    const response = await api("/conversations", {}, token);
    const list = response.conversations || response;
    if (sequence === requestSequence.current) setConversations(list);
    return list;
  }

  async function loadHistory(conversationId, before, preserveCursor = false) {
    const query = new URLSearchParams({ limit: "20" });
    if (before) query.set("before", before);
    const data = await api("/messages/" + conversationId + "?" + query, {}, token);
    store(conversationId, data.messages);
    setPagination((previous) => {
      if (preserveCursor && previous[conversationId]) return previous;
      return { ...previous, [conversationId]: { hasMore: data.hasMore, nextCursor: data.nextCursor } };
    });
    mark(data.messages);
  }

  function refreshPresence() {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    for (const memberId of membersRef.current) {
      socket.timeout(5000).emit("getPresence", memberId, (error, data) => {
        if (!error && data?.success) setPresence((previous) => ({ ...previous, [memberId]: data }));
      });
    }
  }

  function clearTyping() {
    for (const timer of typingTimers.current.values()) clearTimeout(timer);
    typingTimers.current.clear();
    setTyping({});
  }

  function leaveActive() {
    const socket = socketRef.current;
    if (activeRef.current && socket?.connected) {
      socket.emit("typingStop", activeRef.current);
      socket.emit("leaveConversation", activeRef.current);
    }
    clearTyping();
    lastTyping.current = 0;
  }

  function selectConversation(conversation) {
    if (busyRef.current || pendingRef.current) {
      setError("Finish or cancel the pending message first");
      return;
    }
    leaveActive();
    const conversationId = id(conversation);
    activeRef.current = conversationId;
    membersRef.current = conversation.isGroup ? [] :
      conversation.participants.map(id).filter((memberId) => memberId !== userId);
    setActiveId(conversationId);
    setText("");
    setFile(null);
    setEditing(null);
    setError("");
    if (fileRef.current) fileRef.current.value = "";
    if (socketRef.current?.connected) {
      socketRef.current.emit("joinConversation", conversationId);
    }
    mark(messagesRef.current[conversationId] || []);
    loadHistory(conversationId).catch(showError);
    refreshPresence();
  }

  function backToList() {
    if (busyRef.current || pendingRef.current) {
      setError("Finish or cancel the pending message first");
      return;
    }
    leaveActive();
    activeRef.current = "";
    membersRef.current = [];
    setActiveId("");
    setText("");
    setFile(null);
    setEditing(null);
  }

  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ block: "end" }); }, [activeId, lastMessageId]);

  useEffect(() => {
    const socket = io(API_URL, { auth: { token }, transports: ["websocket"] });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      setError("");
      loadConversations().catch(showError);
      if (activeRef.current) {
        socket.emit("joinConversation", activeRef.current);
        loadHistory(activeRef.current, undefined, true).catch(showError);
      }
      refreshPresence();
    });

    socket.on("disconnect", (reason) => {
      setConnected(false);
      clearTyping();
      if (reason === "io server disconnect") onLogout();
    });

    socket.on("connect_error", (error) => {
      setError(error.message);
      if (/expired token/i.test(error.message)) onLogout();
    });

    socket.on("newMessage", (message) => {
      store(id(message.conversationId), [message]);
      mark([message]);
      loadConversations().catch(showError);
    });

    socket.on("messageEdited", (message) => {
      const conversationId = id(message.conversationId);
      setMessages((previous) => {
        const list = previous[conversationId] || [];
        if (!list.some((item) => id(item) === id(message))) return previous;
        return { ...previous, [conversationId]: mergeMessages(list, [message]) };
      });
      loadConversations().catch(showError);
    });

    socket.on("messageReceipt", (data) => {
      const key = id(data.messageId);
      const previousReceipts = receiptRef.current.get(key) || [];
      const receipts = previousReceipts.filter((receipt) => id(receipt.userId) !== id(data.userId));
      const previous = previousReceipts.find((receipt) => id(receipt.userId) === id(data.userId));
      receipts.push(previous?.status === "read" ? previous : data);
      receiptRef.current.set(key, receipts);
      if (receiptRef.current.size > 1000) receiptRef.current.delete(receiptRef.current.keys().next().value);
      const conversationId = id(data.conversationId);
      setMessages((old) => ({
        ...old,
        [conversationId]: (old[conversationId] || []).map((message) =>
          id(message) === key ? addReceipt(message, data) : message),
      }));
    });

    socket.on("conversationUpdated", () => loadConversations().catch(showError));

    socket.on("presenceUpdate", (data) => {
      setPresence((previous) => ({ ...previous, [id(data.userId)]: data }));
    });

    socket.on("typingUpdate", (data) => {
      if (id(data.conversationId) !== activeRef.current || id(data.userId) === userId) return;
      clearTimeout(typingTimers.current.get(data.typingId));
      typingTimers.current.delete(data.typingId);
      const remove = () => {
        typingTimers.current.delete(data.typingId);
        setTyping((previous) => {
          const next = { ...previous };
          delete next[data.typingId];
          return next;
        });
      };
      if (data.isTyping) {
        setTyping((previous) => ({ ...previous, [data.typingId]: id(data.userId) }));
        typingTimers.current.set(data.typingId, setTimeout(remove, 4000));
      } else remove();
    });

    const visibility = () => {
      if (document.visibilityState === "visible") mark(messagesRef.current[activeRef.current] || []);
    };
    document.addEventListener("visibilitychange", visibility);
    const interval = setInterval(refreshPresence, 15000);
    loadConversations().catch(showError);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", visibility);
      for (const timer of typingTimers.current.values()) clearTimeout(timer);
      typingTimers.current.clear();
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, userId, onLogout]);

  async function searchUsers(e) {
    e.preventDefault();
    try {
      const result = await api("/users/search?search=" + encodeURIComponent(search), {}, token);
      setUsers((result.users || result).filter((item) => id(item) !== userId));
    } catch (error) { showError(error); }
  }

  async function openPrivate(receiverId) {
    if (pendingRef.current || busyRef.current) return setError("Finish the pending message first");
    try {
      const result = await api("/conversations", {
        method: "POST", body: JSON.stringify({ receiverId }),
      }, token);
      const conversation = result.conversation || result;
      const list = await loadConversations();
      selectConversation(list.find((item) => id(item) === id(conversation)) || conversation);
    } catch (error) { showError(error); }
  }

  function toggleMember(memberId) {
    setMembers((previous) => previous.includes(memberId) ?
      previous.filter((item) => item !== memberId) : [...previous, memberId]);
  }

  async function createGroup(e) {
    e.preventDefault();
    if (pendingRef.current || busyRef.current) return setError("Finish the pending message first");
    try {
      const conversation = await api("/groups", {
        method: "POST", body: JSON.stringify({ groupName, participantIds: members }),
      }, token);
      await loadConversations();
      selectConversation(conversation);
      setGroupName("");
      setMembers([]);
    } catch (error) { showError(error); }
  }

  async function loadOlder() {
    const cursor = pagination[activeId]?.nextCursor;
    if (!cursor || loadingOlder) return;
    setLoadingOlder(true);
    const list = listRef.current;
    const previousHeight = list?.scrollHeight;
    const previousTop = list?.scrollTop;
    try {
      await loadHistory(activeId, cursor);
      requestAnimationFrame(() => {
        if (list && previousHeight !== undefined && previousTop !== undefined) {
          list.scrollTop = previousTop + list.scrollHeight - previousHeight;
        }
      });
    } catch (error) { showError(error); }
    finally { setLoadingOlder(false); }
  }

  function changeText(e) {
    const value = e.target.value;
    setText(value);
    if (editing || !socketRef.current?.connected || !activeId) return;
    if (!value.trim()) {
      socketRef.current.emit("typingStop", activeId);
      lastTyping.current = 0;
    } else if (Date.now() - lastTyping.current >= 1000) {
      socketRef.current.emit("typingStart", activeId);
      lastTyping.current = Date.now();
    }
  }

  function chooseFile(e) {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (selected.size > 10 * 1024 * 1024) {
      setError("Media must be 10 MB or smaller");
      e.target.value = "";
      return;
    }
    setFile(selected);
    setError("");
  }

  async function send(e) {
    e.preventDefault();
    if (!socketRef.current?.connected || busyRef.current || !activeId) return;
    if (editing) {
      if (!text.trim() && !editing.attachment) return;
      busyRef.current = true;
      setSending(true);
      try {
        const result = await socketRef.current.timeout(8000).emitWithAck("editMessage", {
          messageId: id(editing), content: text.trim(),
        });
        if (!result?.success) throw new Error(result?.message || "Edit failed");
        store(activeId, [result.message]);
        setEditing(null);
        setText("");
        setError("");
      } catch (error) { showError(error); }
      finally { busyRef.current = false; setSending(false); }
      return;
    }

    if (!pendingRef.current && !text.trim() && !file) return;
    const data = pendingRef.current || { conversationId: activeId, clientMessageId: crypto.randomUUID(), content: text.trim(), file };
    setPendingMessage(data);
    busyRef.current = true;
    setSending(true);
    setError("");
    socketRef.current.emit("typingStop", activeId);
    setText("");
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";

    try {
      let result;
      if (data.file) {
        const form = new FormData();
        form.append("media", data.file);
        form.append("content", data.content);
        form.append("clientMessageId", data.clientMessageId);
        result = await api("/messages/" + data.conversationId + "/media", { method: "POST", body: form }, token);
      } else {
        result = await socketRef.current.timeout(8000).emitWithAck("sendMessage", {
          conversationId: data.conversationId, content: data.content, clientMessageId: data.clientMessageId,
        });
      }
      if (!result?.success) throw new Error(result?.message || "Message failed");
      store(data.conversationId, [result.message]);
      setPendingMessage(null);
    } catch (error) {
      showError(error);
    } finally {
      busyRef.current = false;
      setSending(false);
    }
  }

  function startEdit(message) {
    if (pendingRef.current || busyRef.current) return;
    if (socketRef.current?.connected) socketRef.current.emit("typingStop", activeId);
    setEditing(message);
    setText(message.content || "");
    setFile(null);
    setError("");
    if (fileRef.current) fileRef.current.value = "";
  }

  function receipt(message) {
    const read = message.readBy?.length || 0;
    const delivered = message.deliveredTo?.length || 0;
    if (active?.isGroup) return read ? "Read by " + read : delivered ? "Delivered to " + delivered : "Sent";
    return read ? "✓✓ Read" : delivered ? "✓✓ Delivered" : "✓ Sent";
  }

  const typingNames = [...new Set(Object.values(typing))]
    .map((memberId) => active?.participants.find((member) => id(member) === memberId)?.name)
    .filter(Boolean);

  return (
    <div className={"chat-app" + (active ? " has-chat" : "")}>
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">CS</span><strong>ChatSpace</strong></div>
        <Profile user={user} token={token} connected={connected} onLogout={onLogout} onUserUpdate={onUserUpdate} />
        {error && !active && <p className="error" role="alert">{error}</p>}
        <form className="search" onSubmit={searchUsers}>
          <input aria-label="Search users" placeholder="Name or @username" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="compact">Search</button>
        </form>
        {users.length > 0 && <div className="search-results">
          {users.map((item) => <div className="search-result" key={item._id}>
            <Avatar user={item} size="small-avatar" />
            <div className="identity"><strong>{item.name}</strong><small>{item.username ? "@" + item.username : item.email}</small></div>
            <button className="secondary compact" onClick={() => openPrivate(id(item))}>Chat</button>
            <input type="checkbox" checked={members.includes(id(item))} onChange={() => toggleMember(id(item))} aria-label={"Add " + item.name + " to group"} />
          </div>)}
        </div>}
        <details className="group-settings">
          <summary>Create group {members.length ? "(" + members.length + ")" : ""}</summary>
          <form onSubmit={createGroup}>
            <small>Select at least two users from search results.</small>
            <input aria-label="Group name" placeholder="Group name" value={groupName} onChange={(e) => setGroupName(e.target.value)} required maxLength={80} />
            <button disabled={members.length < 2}>Create group</button>
          </form>
        </details>
        <div className="section-header"><h2>Conversations</h2><button className="secondary compact" onClick={() => loadConversations().catch(showError)}>Refresh</button></div>
        <div className="conversations">
          {conversations.map((conversation) => {
            const participant = conversation.participants.find((member) => id(member) !== userId);
            return <button key={conversation._id} className={"conversation " + (activeId === id(conversation) ? "selected" : "")} onClick={() => selectConversation(conversation)}>
              <Avatar user={conversation.isGroup ? { name: conversation.groupName } : participant} />
              <div className="identity">
                <strong>{title(conversation)}</strong>
                {!conversation.isGroup && <small>{participant?.username ? "@" + participant.username : participant?.email}</small>}
                <small className="preview">{preview(conversation.lastMessage)}</small>
              </div>
            </button>;
          })}
        </div>
      </aside>

      <main className="chat-panel">
        {active ? <>
          <header className="chat-header">
            <button className="secondary mobile-back compact" onClick={backToList}>Back</button>
            <Avatar user={active.isGroup ? { name: active.groupName } : other} />
            <div className="identity">
              <h2>{title(active)}</h2>
              {!active.isGroup && <small>{other?.username ? "@" + other.username : other?.email}</small>}
              <small className={otherPresence?.online && !active.isGroup ? "online" : ""}>
                {active.isGroup ? active.participants.length + " members" :
                  otherPresence?.online ? "Online" :
                  otherPresence?.lastSeen ? "Last seen " + new Date(otherPresence.lastSeen).toLocaleString() : "Offline"}
              </small>
            </div>
          </header>
          {error && <p className="error error-banner" role="alert">{error}</p>}
          <div className="messages" ref={listRef}>
            {pagination[activeId]?.hasMore && <button className="secondary load-more" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder ? "Loading…" : "Load older messages"}
            </button>}
            {currentMessages.map((message) => {
              const own = id(message.sender) === userId;
              const sender = active.participants.find((participant) => id(participant) === id(message.sender)) || message.sender;
              return <article key={message._id} className={"message " + (own ? "own" : "received")}>
                {active.isGroup && !own && <div className="message-sender">
                  <Avatar user={sender} size="tiny-avatar" /><strong>{sender?.name}{sender?.username ? " · @" + sender.username : ""}</strong>
                </div>}
                {message.attachment && <Attachment message={message} token={token} />}
                {message.content && <p>{message.content}</p>}
                <div className="message-footer">
                  <small>{new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>
                  {message.editedAt && <small>Edited</small>}
                  {own && <small>{receipt(message)}</small>}
                  {own && <button className="edit-button" onClick={() => startEdit(message)} disabled={sending || Boolean(pending)}>Edit</button>}
                </div>
              </article>;
            })}
            <div ref={bottomRef} />
          </div>
          <div className="typing" aria-live="polite">{typingNames.length ? typingNames.join(", ") + " typing…" : ""}</div>
          {editing && <div className="composer-notice">
            <span>Editing {editing.attachment ? "media caption" : "message"}</span>
            <button className="secondary compact" onClick={() => { setEditing(null); setText(""); }} disabled={sending}>Cancel</button>
          </div>}
          {file && <div className="composer-notice">
            <span>{file.name}</span><button className="secondary compact" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}>Remove</button>
          </div>}
          {pending && !sending && <div className="composer-notice">
            <span>Pending message — retry uses the same message ID.</span>
            <button className="secondary compact" onClick={() => setPendingMessage(null)}>Cancel retry</button>
          </div>}
          <form className="composer" onSubmit={send}>
            {!editing && <label className={"attach-control" + (pending || sending ? " disabled" : "")}>
              Attach
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={chooseFile} disabled={Boolean(pending) || sending} />
            </label>}
            <input aria-label="Message" placeholder={editing ? "Edit your message…" : file ? "Add a caption…" : "Write a message…"} value={text} onChange={changeText} maxLength={2000} disabled={Boolean(pending) || sending} />
            <button disabled={!connected || sending || (!pending && !text.trim() && !file && !editing?.attachment)}>
              {sending ? "Sending…" : editing ? "Save edit" : pending ? "Retry" : "Send"}
            </button>
          </form>
        </> : <div className="empty-chat"><span className="brand-mark large">CS</span><h2>Choose a conversation</h2><p>Search by name or username to start chatting.</p></div>}
      </main>
    </div>
  );
}
