import { useEffect, useRef, useState } from 'react'
import { MessageCircle, Send } from 'lucide-react'
import { connectWorkspace } from '../lib/realtime'
import { getChat, sendChat } from '../lib/data'

const historyLimit = 100

export function WorkspaceChat({ workspaceId, user }) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const bottomRef = useRef(null)

  useEffect(() => {
    let live = true
    const socket = connectWorkspace(workspaceId, event => {
      const row = event?.message
      if (event.type !== 'chat_message' || !row?.id) return
      if (live) setMessages(current => current.some(item => item.id === row.id) ? current : [...current, row].sort((a, b) => a.created_at.localeCompare(b.created_at)))
    })
    async function loadMessages() {
      try {
        const rows = await getChat(workspaceId)
        if (live) setMessages(current => {
          const merged = new Map(rows.map(row => [row.id, row]))
          current.forEach(row => merged.set(row.id, row))
          return [...merged.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
        })
      } catch (e) {
        if (live) setError(`Chat could not load: ${e.message}`)
      } finally { if (live) setLoading(false) }
    }
    void loadMessages()
    return () => { live = false; socket.close() }
  }, [workspaceId])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages.length])

  async function sendMessage(event) {
    event.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    setSending(true); setError('')
    try {
      const row = await sendChat(workspaceId, body)
      if (row) setMessages(current => current.some(item => item.id === row.id) ? current : [...current, row])
      setDraft('')
    } catch (e) { setError(e.message || 'Message could not be sent.') }
    finally { setSending(false) }
  }

  return <aside className="workspace-chat">
    <div className="chat-heading"><span><MessageCircle size={13} /> TEAM CHAT</span><small>{messages.length} messages loaded</small></div>
    <div className="chat-messages" aria-live="polite">
      {loading ? <div className="chat-empty">Loading chat…</div> : messages.length === 0 ? <div className="chat-empty"><MessageCircle size={18} /><b>Start the conversation</b><span>Messages are shared with workspace members.</span></div> : messages.map(message => <article className={`chat-message ${message.sender_id === user.id ? 'own-message' : ''}`} key={message.id}>
        <div><b>{message.author_name || 'Collaborator'}</b><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>
        <p>{message.body}</p>
      </article>)}
      <div ref={bottomRef} />
    </div>
    {error && <div className="chat-error" role="status">{error}</div>}
    <form className="chat-form" onSubmit={sendMessage}>
      <textarea aria-label="Chat message" value={draft} onChange={e => setDraft(e.target.value.slice(0, 2000))} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form.requestSubmit() } }} placeholder="Message your team…" rows={2} maxLength={2000} />
      <div><small>{draft.length}/2000</small><button type="submit" disabled={!draft.trim() || sending} title="Send message"><Send size={14} /></button></div>
    </form>
  </aside>
}
