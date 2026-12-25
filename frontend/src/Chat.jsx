import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, CircleAlert, MessageCircleMore, MessageSquarePlus, UsersRound, Pin, PinOff, Search, Paperclip, Send, Pencil, X, RefreshCw, Wifi, WifiOff, LoaderCircle } from "lucide-react";
import { io } from "socket.io-client";
import { api, API_URL } from "./api";
import Avatar from "./Avatar";
import Profile from "./Profile";
import Attachment, { FileIcon, formatFileSize } from "./Attachment";
import Modal from "./Modal";
import { MAX_PINS, filterConversations, timeLabel, dayLabel } from "./conversations";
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
  const [chatQuery, setChatQuery] = useState("");
  const [chatFilter, setChatFilter] = useState("all");
  const [dialogMode, setDialogMode] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchPerformed, setSearchPerformed] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinNotice, setPinNotice] = useState("");
  const pinBusyRef = useRef(false);
  const searchSequence = useRef(0);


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
  const pinCount = conversations.filter((conversation) => conversation.isPinned).length;
  const visibleConversations = filterConversations(conversations, userId, chatQuery, chatFilter);
  const pinned = visibleConversations.filter((conversation) => conversation.isPinned);
  const recent = visibleConversations.filter((conversation) => !conversation.isPinned);

  useEffect(() => {
    if (!pinNotice) return;
    const timer = setTimeout(() => setPinNotice(""), 4500);
    return () => clearTimeout(timer);
  }, [pinNotice]);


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
    const conversationId = id(conversation);
    if (conversationId === activeRef.current) return;
    leaveActive();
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

  function openPeople(mode) {
    ++searchSequence.current;
    setDialogMode(mode);
    setSearch("");
    setUsers([]);
    setMembers([]);
    setGroupName("");
    setSearchPerformed(false);
    setSearchLoading(false);
    setError("");
  }

  function closePeople() {
    ++searchSequence.current;
    setDialogMode("");
    setSearchLoading(false);
  }

  async function searchUsers(e) {
    e.preventDefault();
    if (!search.trim()) return;
    const sequence = ++searchSequence.current;
    setSearchLoading(true);
    setError("");
    try {
      const result = await api("/users/search?search=" + encodeURIComponent(search), {}, token);
      if (sequence === searchSequence.current) {
        setUsers((result.users || result).filter((item) => id(item) !== userId));
        setSearchPerformed(true);
      }
    } catch (error) { if (sequence === searchSequence.current) showError(error); }
    finally { if (sequence === searchSequence.current) setSearchLoading(false); }
  }

  async function togglePin(conversation) {
    if (!conversation || pinBusyRef.current) return;
    const next = !conversation.isPinned;
    if (next && pinCount >= MAX_PINS) {
      setPinNotice("You can pin up to 3 chats or groups. Unpin one first.");
      return;
    }
    pinBusyRef.current = true;
    setPinBusy(true);
    setPinNotice("");
    try {
      await api("/conversations/" + id(conversation) + "/pin", {
        method: "PUT", body: JSON.stringify({ pinned: next }),
      }, token);
      await loadConversations();
      setPinNotice(next ? "Conversation pinned" : "Conversation unpinned");
    } catch (error) {
      if (error.status === 401) onLogout();
      else {
        setPinNotice(error.message);
        loadConversations().catch(showError);
      }
    } finally {
      pinBusyRef.current = false;
      setPinBusy(false);
    }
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
      closePeople();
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
      closePeople();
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
      setError("File must be 10 MB or smaller");
      setFile(null);
      e.target.value = "";
      return;
    }
    if (!selected.size) {
      setError("Choose a non-empty file");
      setFile(null);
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
    lastTyping.current = 0;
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

  function conversationAvatar(conversation, participant) {
    return conversation.isGroup
      ? <span className="avatar group-avatar"><UsersRound size={22} /></span>
      : <Avatar user={participant} />;
  }

  function renderConversation(conversation) {
    const participant = conversation.participants.find((member) => id(member) !== userId);
    const selected = activeId === id(conversation);
    return (
      <div key={conversation._id} className={"conversation-row" + (selected ? " selected" : "")}>
        <button className="conversation" type="button" onClick={() => selectConversation(conversation)} aria-current={selected ? "true" : undefined}>
          {conversationAvatar(conversation, participant)}
          <div className="identity">
            <div className="conversation-title"><strong>{title(conversation)}</strong><time>{timeLabel(conversation.lastMessage?.createdAt)}</time></div>
            <small className="preview">{preview(conversation.lastMessage)}</small>
          </div>
        </button>
        <button
          className={"icon-button pin-button" + (conversation.isPinned ? " pinned" : "")}
          type="button"
          title={conversation.isPinned ? "Unpin conversation" : "Pin conversation"}
          aria-label={(conversation.isPinned ? "Unpin " : "Pin ") + title(conversation)}
          aria-pressed={Boolean(conversation.isPinned)}
          disabled={pinBusy}
          onClick={() => togglePin(conversation)}
        >
          {conversation.isPinned ? <PinOff size={16} /> : <Pin size={16} />}
        </button>
      </div>
    );
  }

  return (
    <div className={"chat-app" + (active ? " has-chat" : "")}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="brand">
            <span className="brand-mark"><MessageCircleMore size={25} strokeWidth={2.35} /></span>
            <strong>ChatSpace</strong>
          </div>
          <div className="connection" title={connected ? "Connected" : "Disconnected"}>
            {connected ? <Wifi size={15} /> : <WifiOff size={15} />}
            <span>{connected ? "Online" : "Offline"}</span>
          </div>
        </div>
        <div className="sidebar-tools">
          <div className="section-header">
            <h1>Messages</h1>
            <div className="header-actions">
              <button type="button" className="icon-button primary-icon" onClick={() => openPeople("private")} title="New chat" aria-label="New chat"><MessageSquarePlus size={20} /></button>
              <button type="button" className="icon-button" onClick={() => openPeople("group")} title="New group" aria-label="New group"><UsersRound size={20} /></button>
            </div>
          </div>
          <div className="chat-search">
            <Search size={17} />
            <input aria-label="Search conversations" placeholder="Search conversations" value={chatQuery} onChange={(e) => setChatQuery(e.target.value)} />
            {chatQuery && <button className="icon-button clear-search" onClick={() => setChatQuery("")} title="Clear search" aria-label="Clear search"><X size={14} /></button>}
          </div>
          <div className="filter-tabs" aria-label="Conversation type">
            {[["all", "All"], ["private", "Private"], ["groups", "Groups"]].map(([value, label]) =>
              <button type="button" key={value} className={chatFilter === value ? "active" : ""} aria-pressed={chatFilter === value} onClick={() => setChatFilter(value)}>{label}</button>
            )}
          </div>
          {error && !active && !dialogMode && <p className="error" role="alert">{error}</p>}
        </div>

        <div className="conversation-scroll">
          <div className="list-heading"><span><Pin size={14} /> Pinned</span><span className="pin-count" title="Pinned chat limit">{pinCount}/{MAX_PINS}</span></div>
          {pinned.length > 0 ? <div className="conversations">{pinned.map(renderConversation)}</div>
            : <p className="list-empty">{pinCount ? "No matching pinned chats." : "Pin chats for quick access."}</p>}
          <div className="list-heading recent-heading">
            <span>Recent</span>
            <button type="button" className="icon-button refresh-button" onClick={() => loadConversations().catch(showError)} title="Refresh conversations" aria-label="Refresh conversations"><RefreshCw size={14} /></button>
          </div>
          {recent.length ? <div className="conversations">{recent.map(renderConversation)}</div> :
            <p className="list-empty">{conversations.length ? "No matching recent conversations." : "Start a conversation using New chat."}</p>}
        </div>
        <Profile user={user} token={token} connected={connected} onLogout={onLogout} onUserUpdate={onUserUpdate} />
      </aside>

      <main className="chat-panel">
        {active ? <>
          <header className="chat-header">
            <button type="button" className="icon-button mobile-back" onClick={backToList} aria-label="Back to conversations"><ArrowLeft size={22} /></button>
            {conversationAvatar(active, other)}
            <div className="identity chat-identity">
              <h2>{title(active)}</h2>
              <div className="chat-subtitle">
                {!active.isGroup && other?.username && <span>@{other.username}</span>}
                {!active.isGroup && other?.username && <span className="subtitle-divider">·</span>}
                <span className={otherPresence?.online && !active.isGroup ? "online" : ""}>
                  {active.isGroup ? active.participants.length + " members" :
                    otherPresence?.online ? "Online" :
                    otherPresence?.lastSeen ? "Last seen " + new Date(otherPresence.lastSeen).toLocaleString() : "Offline"}
                </span>
              </div>
            </div>
            <button type="button" className={"icon-button header-pin" + (active.isPinned ? " pinned" : "")} disabled={pinBusy} onClick={() => togglePin(active)} title={active.isPinned ? "Unpin chat" : "Pin chat"} aria-label={active.isPinned ? "Unpin chat" : "Pin chat"} aria-pressed={Boolean(active.isPinned)}>
              {active.isPinned ? <PinOff size={20} /> : <Pin size={20} />}
            </button>
          </header>
          {error && !dialogMode && <div className="error-banner" role="alert"><CircleAlert size={17} /><span>{error}</span><button type="button" className="icon-button" aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button></div>}
          <div className="messages" ref={listRef}>
            {pagination[activeId]?.hasMore && <button type="button" className="secondary load-more" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder ? "Loading…" : <><ChevronDown size={15} /> Load older messages</>}
            </button>}
            {!currentMessages.length && <div className="conversation-start"><span className="empty-symbol"><MessageCircleMore size={26} /></span><h3>Start the conversation</h3><p>Send a message or share a file.</p></div>}
            {currentMessages.map((message, index) => {
              const own = id(message.sender) === userId;
              const sender = active.participants.find((participant) => id(participant) === id(message.sender)) || message.sender;
              const showDay = index === 0 || new Date(message.createdAt).toDateString() !== new Date(currentMessages[index - 1].createdAt).toDateString();
              return <Fragment key={message._id}>
                {showDay && <div className="day-separator"><span>{dayLabel(message.createdAt)}</span></div>}
                <article className={"message " + (own ? "own" : "received")}>
                  {active.isGroup && !own && <div className="message-sender">
                    <Avatar user={sender} size="tiny-avatar" /><strong>{sender?.name}{sender?.username ? " · @" + sender.username : ""}</strong>
                  </div>}
                  {message.attachment && <Attachment message={message} token={token} />}
                  {message.content && <p>{message.content}</p>}
                  <div className="message-footer">
                    <small>{new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>
                    {message.editedAt && <small>Edited</small>}
                    {own && <small className="receipt">{receipt(message)}</small>}
                    {own && <button type="button" className="edit-button" title="Edit message" aria-label="Edit message" onClick={() => startEdit(message)} disabled={sending || Boolean(pending)}><Pencil size={13} /></button>}
                  </div>
                </article>
              </Fragment>;
            })}
            <div ref={bottomRef} />
          </div>
          <div className="typing" aria-live="polite">{typingNames.length ? <><span className="typing-dots"><i/><i/><i/></span>{typingNames.join(", ")} typing…</> : ""}</div>
          <div className="composer-shell">
            {editing && <div className="composer-notice">
              <Pencil size={19} /><span>Editing {editing.attachment ? "attachment caption" : "message"}</span>
              <button type="button" className="icon-button" onClick={() => { setEditing(null); setText(""); }} disabled={sending} title="Cancel edit" aria-label="Cancel edit"><X size={18} /></button>
            </div>}
            {file && <div className="composer-notice">
              <div className="file-icon"><FileIcon name={file.name} size={21} /></div><div className="identity"><strong>{file.name}</strong><small>{formatFileSize(file.size)}</small></div>
              <button type="button" className="icon-button" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }} title="Remove attachment" aria-label="Remove attachment"><X size={18} /></button>
            </div>}
            {pending && !sending && <div className="composer-notice">
              <CircleAlert size={19} /><span>Message pending. Retry or cancel.</span>
              <button type="button" className="secondary compact" onClick={() => setPendingMessage(null)}>Cancel retry</button>
            </div>}
            <form className="composer" onSubmit={send}>
              {!editing && <label className={"attach-control icon-button" + (pending || sending ? " disabled" : "")} title="Attach file">
                <Paperclip size={23} />
                <input aria-label="Attach a file" ref={fileRef} type="file" onChange={chooseFile} disabled={Boolean(pending) || sending} />
              </label>}
              <textarea rows={1} aria-label="Message" placeholder={editing ? "Edit your message…" : file ? "Add a caption…" : "Write a message…"} value={text} onChange={changeText} maxLength={2000} disabled={Boolean(pending) || sending}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }}
              />
              <button className="send-button" aria-label={editing ? "Save edit" : pending ? "Retry message" : "Send message"} disabled={!connected || sending || (!pending && !text.trim() && !file && !editing?.attachment)}>
                {sending ? <LoaderCircle size={19} className="spin"/> : editing ? <Pencil size={19}/> : pending ? <RefreshCw size={19}/> : <Send size={19}/>}
                <span>{sending ? "Sending" : editing ? "Save" : pending ? "Retry" : "Send"}</span>
              </button>
            </form>
          </div>
        </> : <div className="empty-chat">
          <div className="welcome-illustration"><MessageCircleMore size={60} strokeWidth={1.55} /><span><MessageSquarePlus size={27} /></span></div>
          <h2>Your conversations, in one place.</h2>
          <p>Select a chat to continue, or start a new conversation.</p>
          <button type="button" onClick={() => openPeople("private")}><MessageSquarePlus size={18} /> New chat</button>
        </div>}
      </main>

      {dialogMode && <Modal title={dialogMode === "group" ? "Create group" : "New conversation"} onClose={closePeople}>
        <form className="people-search" onSubmit={searchUsers}>
          <div className="chat-search"><Search size={17}/><input autoFocus aria-label="Search users" placeholder="Name, email or @username" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <button disabled={searchLoading || !search.trim()}>{searchLoading ? "Searching" : "Search"}</button>
        </form>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="people-list">
          {users.map((item) => <div className="search-result" key={item._id}>
            <Avatar user={item} size="small-avatar" />
            <div className="identity"><strong>{item.name}</strong><small>{item.username ? "@" + item.username : item.email}</small></div>
            {dialogMode === "private" ? <button type="button" className="secondary compact" onClick={() => openPrivate(id(item))}>Chat</button> :
              <label className="member-check"><input type="checkbox" checked={members.includes(id(item))} onChange={() => toggleMember(id(item))} aria-label={"Add " + item.name + " to group"} /><span>Select</span></label>}
          </div>)}
          {!users.length && <p className="list-empty">{searchPerformed ? "No users found." : "Search for a person to get started."}</p>}
        </div>
        {dialogMode === "group" && <form className="stacked-form group-form" onSubmit={createGroup}>
          <label>Group name<input aria-label="Group name" placeholder="Enter group name" value={groupName} onChange={(e) => setGroupName(e.target.value)} required maxLength={80} /></label>
          <small>{members.length} selected · Choose at least 2 other users.</small>
          <button disabled={members.length < 2 || !groupName.trim()}><UsersRound size={17} /> Create group</button>
        </form>}
      </Modal>}
      {pinNotice && <div className="toast" role="status"><Pin size={18}/><span>{pinNotice}</span><button className="icon-button" type="button" aria-label="Dismiss notification" onClick={() => setPinNotice("")}><X size={16}/></button></div>}
    </div>
  );
}
