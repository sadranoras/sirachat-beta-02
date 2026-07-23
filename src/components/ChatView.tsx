import { useEffect, useRef, useState, useCallback } from 'react'
import {
  Send, Loader2, ArrowLeft, Paperclip, Phone, Video, Image as ImageIcon,
  FileText, Play, Pause, Reply, X, Pin, Check, CheckCheck,
} from 'lucide-react'
import { supabase, type Message, type Profile, type Chat, type Reaction } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useWebRTCCall } from '../lib/useWebRTCCall'
import Avatar from './Avatar'
import PeerProfileModal from './PeerProfileModal'
import CallModal from './CallModal'
import VoiceRecorder from './VoiceRecorder'
import MessageContextMenu from './MessageContextMenu'
import { timeShort, formatBytes, formatDuration, lastSeenLabel, isOnline } from '../lib/utils'

type ContextMenuState = { message: Message; x: number; y: number } | null

export default function ChatView({ chatId, onBack }: { chatId: string; onBack: () => void }) {
  const { session } = useAuth()
  const uid = session?.user.id ?? ''
  const call = useWebRTCCall(uid)

  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const [peer, setPeer] = useState<Profile | null>(null)
  const [chatData, setChatData] = useState<Chat | null>(null)
  const [showPeer, setShowPeer] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [editingMsg, setEditingMsg] = useState<Message | null>(null)
  const [pinnedMessage, setPinnedMessage] = useState<Message | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const imageRef = useRef<HTMLInputElement>(null)

  const messagesRef = useRef<Message[]>([])
  const pinnedRef = useRef<Message | null>(null)

  useEffect(() => { messagesRef.current = messages }, [messages])
  useEffect(() => { pinnedRef.current = pinnedMessage }, [pinnedMessage])

  useEffect(() => {
    async function load() {
      setLoading(true)
      const { data: msgs } = await supabase.from('messages').select('*').eq('chat_id', chatId).order('created_at', { ascending: true })
      const msgList = (msgs ?? []) as Message[]
      setMessages(msgList)
      messagesRef.current = msgList
      const pinned = msgList.find((m) => m.is_pinned)
      setPinnedMessage(pinned ?? null)
      pinnedRef.current = pinned ?? null
      const { data: chat } = await supabase.from('chats').select('*').eq('id', chatId).maybeSingle()
      setChatData(chat as Chat | null)
      const { data: members } = await supabase.from('chat_members').select('user_id').eq('chat_id', chatId)
      const peerIds = (members ?? []).filter((m) => m.user_id !== uid).map((m) => m.user_id)
      if (peerIds.length > 0) {
        const { data: profiles } = await supabase.from('profiles').select('*').eq('id', peerIds[0]).maybeSingle()
        setPeer(profiles as Profile | null)
      }
      setLoading(false)
      if (msgList.length > 0) {
        const { data: reactions } = await supabase.from('reactions').select('*').in('message_id', msgList.map((m) => m.id))
        if (reactions) {
          const reactionMap = new Map<string, Reaction[]>()
          for (const r of reactions as Reaction[]) { const arr = reactionMap.get(r.message_id) ?? []; arr.push(r); reactionMap.set(r.message_id, arr) }
          const updated = msgList.map((m) => ({ ...m, reactions: reactionMap.get(m.id) ?? [] }))
          setMessages(updated)
          messagesRef.current = updated
        }
      }
    }
    load()
  }, [chatId, uid])

  useEffect(() => {
    const ch = supabase.channel(`chat-${chatId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, (payload) => {
        const msg = payload.new as Message
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev
          const next = [...prev, msg]
          messagesRef.current = next
          return next
        })
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, (payload) => {
        const updated = payload.new as Message
        setMessages((prev) => {
          const next = prev.map((m) => (m.id === updated.id ? { ...updated, reactions: m.reactions ?? [] } : m))
          messagesRef.current = next
          return next
        })
        if (updated.is_pinned) { setPinnedMessage(updated); pinnedRef.current = updated }
        else if (pinnedRef.current?.id === updated.id) { setPinnedMessage(null); pinnedRef.current = null }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, (payload) => {
        const deletedId = (payload.old as { id: string }).id
        setMessages((prev) => {
          const next = prev.filter((m) => m.id !== deletedId)
          messagesRef.current = next
          return next
        })
        if (pinnedRef.current?.id === deletedId) { setPinnedMessage(null); pinnedRef.current = null }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reactions' }, async () => {
        const currentMsgs = messagesRef.current
        const msgIds = currentMsgs.map((m) => m.id)
        if (msgIds.length === 0) return
        const { data: reactions } = await supabase.from('reactions').select('*').in('message_id', msgIds)
        if (reactions) {
          const reactionMap = new Map<string, Reaction[]>()
          for (const r of reactions as Reaction[]) { const arr = reactionMap.get(r.message_id) ?? []; arr.push(r); reactionMap.set(r.message_id, arr) }
          setMessages((prev) => {
            const next = prev.map((m) => ({ ...m, reactions: reactionMap.get(m.id) ?? [] }))
            messagesRef.current = next
            return next
          })
        }
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [chatId, uid])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  useEffect(() => {
    const unread = messages.filter((m) => m.sender_id !== uid && !m.read_at)
    if (unread.length === 0) return
    const unreadIds = unread.map((m) => m.id)
    const now = new Date().toISOString()
    supabase.from('messages').update({ read_at: now }).in('id', unreadIds).then(({ error }) => {
      if (error) console.error('read receipt error', error)
      else setMessages((prev) => prev.map((m) => unreadIds.includes(m.id) ? { ...m, read_at: now } : m))
    })
  }, [messages, uid])

  async function uploadFile(file: File, type: 'image' | 'file') {
    if (!uid) return; setUploading(true)
    try {
      const ext = file.name.split('.').pop() ?? 'bin'
      const path = `${uid}/${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage.from('media').upload(path, file)
      if (upErr) throw upErr
      const { data } = supabase.storage.from('media').getPublicUrl(path)
      const insertData: Record<string, unknown> = { chat_id: chatId, sender_id: uid, content: type === 'image' ? 'تصویر' : file.name, message_type: type, file_url: data.publicUrl, file_name: file.name, file_size: file.size }
      if (replyTo) insertData.reply_to = replyTo.id
      const { data: msgData } = await supabase.from('messages').insert(insertData).select().single()
      if (msgData) {
        const m = msgData as Message
        setMessages((prev) => { if (prev.some((x) => x.id === m.id)) return prev; const next = [...prev, m]; messagesRef.current = next; return next })
      }
      setReplyTo(null)
    } catch (e) { console.error('upload error', e); alert('خطا در آپلود فایل') }
    finally { setUploading(false) }
  }

  async function uploadVoice(blob: Blob, duration: number) {
    if (!uid) return; setUploading(true)
    try {
      const path = `${uid}/voice_${Date.now()}.webm`
      const { error: upErr } = await supabase.storage.from('media').upload(path, blob)
      if (upErr) throw upErr
      const { data } = supabase.storage.from('media').getPublicUrl(path)
      const insertData: Record<string, unknown> = { chat_id: chatId, sender_id: uid, content: 'پیام صوتی', message_type: 'voice', file_url: data.publicUrl, duration }
      if (replyTo) insertData.reply_to = replyTo.id
      const { data: msgData } = await supabase.from('messages').insert(insertData).select().single()
      if (msgData) {
        const m = msgData as Message
        setMessages((prev) => { if (prev.some((x) => x.id === m.id)) return prev; const next = [...prev, m]; messagesRef.current = next; return next })
      }
      setReplyTo(null)
    } catch (e) { console.error('voice upload error', e); alert('خطا در آپلود صوت') }
    finally { setUploading(false) }
  }

  function startCall(type: 'audio' | 'video') {
    if (!peer || !uid) return
    call.startCall(peer.id, peer.display_name ?? peer.username, peer.avatar_url, type)
    const label = type === 'audio' ? 'تماس صوتی' : 'تماس تصویری'
    supabase.from('messages').insert({ chat_id: chatId, sender_id: uid, content: label, message_type: 'call' }).then()
  }

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim() || !uid) return
    const content = text.trim()
    if (editingMsg) {
      const { data, error } = await supabase.from('messages').update({ content, is_edited: true }).eq('id', editingMsg.id).select().single()
      if (error) console.error('edit error', error)
      if (data) {
        const updated = data as Message
        setMessages((prev) => { const next = prev.map((m) => (m.id === editingMsg.id ? { ...updated, reactions: m.reactions } : m)); messagesRef.current = next; return next })
      }
      setEditingMsg(null)
    } else {
      const insertData: Record<string, unknown> = { chat_id: chatId, sender_id: uid, content, message_type: 'text' }
      if (replyTo) insertData.reply_to = replyTo.id
      const { data, error } = await supabase.from('messages').insert(insertData).select().single()
      if (error) console.error('send error', error)
      if (data) {
        const msg = data as Message
        setMessages((prev) => { if (prev.some((m) => m.id === msg.id)) return prev; const next = [...prev, msg]; messagesRef.current = next; return next })
      }
    }
    setText('')
    setReplyTo(null)
  }

  function handleContextMenu(e: React.MouseEvent, message: Message) {
    e.preventDefault()
    setContextMenu({ message, x: e.clientX, y: e.clientY })
  }

  async function deleteMessage(message: Message) {
    setMessages((prev) => { const next = prev.filter((m) => m.id !== message.id); messagesRef.current = next; return next })
    if (pinnedMessage?.id === message.id) { setPinnedMessage(null); pinnedRef.current = null }
    const { error } = await supabase.from('messages').delete().eq('id', message.id)
    if (error) {
      console.error('delete error', error)
      const { data } = await supabase.from('messages').select('*').eq('chat_id', chatId).order('created_at', { ascending: true })
      const msgList = (data ?? []) as Message[]
      setMessages(msgList); messagesRef.current = msgList
      alert('خطا در حذف پیام: ' + error.message)
      return
    }
    await supabase.from('reactions').delete().eq('message_id', message.id)
  }

  async function pinMessage(message: Message) {
    const { error: unpinErr } = await supabase.from('messages').update({ is_pinned: false }).eq('chat_id', chatId).neq('id', message.id)
    if (unpinErr) console.error('unpin error', unpinErr)
    const { error: pinErr } = await supabase.from('messages').update({ is_pinned: !message.is_pinned }).eq('id', message.id)
    if (pinErr) { console.error('pin error', pinErr); alert('خطا در پین کردن: ' + pinErr.message); return }
    setMessages((prev) => { const next = prev.map((m) => m.id === message.id ? { ...m, is_pinned: !message.is_pinned } : m); messagesRef.current = next; return next })
    const newPinned = !message.is_pinned ? { ...message, is_pinned: true } : null
    setPinnedMessage(newPinned); pinnedRef.current = newPinned
  }

  const toggleReaction = useCallback(async (message: Message, emoji: string) => {
    const existing = message.reactions?.find((r) => r.user_id === uid)
    if (existing) {
      const { error } = await supabase.from('reactions').delete().eq('message_id', message.id).eq('user_id', uid)
      if (error) { console.error('reaction delete error', error); return }
      if (existing.emoji !== emoji) {
        const { error: insErr } = await supabase.from('reactions').insert({ message_id: message.id, user_id: uid, emoji })
        if (insErr) console.error('reaction insert error', insErr)
      }
    } else {
      const { error } = await supabase.from('reactions').insert({ message_id: message.id, user_id: uid, emoji })
      if (error) console.error('reaction insert error', error)
    }
    const { data: reactions } = await supabase.from('reactions').select('*').eq('message_id', message.id)
    if (reactions) {
      const newReactions = reactions as Reaction[]
      setMessages((prev) => { const next = prev.map((m) => m.id === message.id ? { ...m, reactions: newReactions } : m); messagesRef.current = next; return next })
    }
  }, [uid])

  function startEdit(message: Message) { setEditingMsg(message); setText(message.content) }
  function cancelEdit() { setEditingMsg(null); setText('') }
  function cancelReply() { setReplyTo(null) }
  function copyMessage(message: Message) { navigator.clipboard.writeText(message.content) }

  function headerTitle(): string { if (chatData?.type === 'group') return chatData.title ?? 'گروه'; if (chatData?.type === 'channel') return chatData.title ?? 'کانال'; return peer?.display_name ?? peer?.username ?? 'کاربر' }
  function headerSubtitle(): string { if (chatData?.type === 'direct') return lastSeenLabel(peer?.last_seen ?? null); if (chatData?.type === 'channel') return 'کانال'; return 'گروه' }

  return (
    <div className="flex flex-col h-full bg-tg-bg">
      <div className="px-3 py-2.5 border-b border-tg-border flex items-center gap-2 bg-tg-panel">
        <button onClick={onBack} className="md:hidden p-1.5 text-tg-sub hover:text-white transition"><ArrowLeft className="w-5 h-5" /></button>
        <button onClick={() => setShowPeer(true)} className="flex items-center gap-3 flex-1 min-w-0 text-right hover:bg-tg-hover rounded-lg px-1 py-1 -mx-1 transition cursor-pointer">
          {chatData?.type === 'direct' ? <Avatar profile={peer} size={36} /> : <div className="w-9 h-9 rounded-full bg-tg-blue/20 flex items-center justify-center text-tg-blue font-bold text-sm">{headerTitle()[0] ?? '?'}</div>}
          <div className="flex-1 min-w-0"><div className="text-white font-medium text-sm truncate">{headerTitle()}</div><div className="text-tg-sub text-xs truncate">{chatData?.type === 'direct' && isOnline(peer?.last_seen ?? null) ? <span className="text-tg-green">آنلاین</span> : headerSubtitle()}</div></div>
        </button>
        {chatData?.type === 'direct' && (<div className="flex items-center gap-1"><button onClick={() => startCall('audio')} className="p-2 text-tg-sub hover:text-tg-blue transition" title="تماس صوتی"><Phone className="w-5 h-5" /></button><button onClick={() => startCall('video')} className="p-2 text-tg-sub hover:text-tg-blue transition" title="تماس تصویری"><Video className="w-5 h-5" /></button></div>)}
      </div>

      {pinnedMessage && (
        <div className="px-4 py-2 bg-tg-panel/60 border-b border-tg-border flex items-center gap-2 text-sm">
          <Pin className="w-4 h-4 text-tg-blue flex-shrink-0" />
          <div className="flex-1 min-w-0"><div className="text-tg-blue text-xs font-medium">پیام پین شده</div><div className="text-tg-sub text-xs truncate">{pinnedMessage.content}</div></div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
        {loading ? (<div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-tg-blue animate-spin" /></div>) : messages.length === 0 ? (<div className="flex justify-center py-12 text-tg-sub text-sm">پیامی وجود ندارد. اولین پیام را بفرستید!</div>) : (
          messages.map((msg, i) => {
            const own = msg.sender_id === uid
            const prev = messages[i - 1]
            const showAvatar = !own && chatData?.type !== 'direct' && (!prev || prev.sender_id !== msg.sender_id)
            const replyMsg = msg.reply_to ? messages.find((m) => m.id === msg.reply_to) : null
            return (
              <div key={msg.id} className={`flex items-end gap-2 ${own ? 'justify-end' : 'justify-start'} animate-fadeIn`}>
                {!own && chatData?.type !== 'direct' && <div className="w-7 flex-shrink-0">{showAvatar ? <Avatar profile={peer} size={28} /> : null}</div>}
                <div className={`max-w-[75%] flex flex-col ${own ? 'items-end' : 'items-start'}`}>
                  <MessageBubble msg={msg} own={own} replyMsg={replyMsg ?? null} onContextMenu={(e) => handleContextMenu(e, msg)} onReact={(emoji) => toggleReaction(msg, emoji)} uid={uid} />
                </div>
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      {(replyTo || editingMsg) && (
        <div className="px-4 py-2 bg-tg-panel border-t border-tg-border flex items-center gap-2 animate-fadeIn">
          <div className="w-1 h-8 bg-tg-blue rounded-full flex-shrink-0" />
          <div className="flex-1 min-w-0"><div className="text-tg-blue text-xs font-medium">{editingMsg ? 'در حال ویرایش' : 'پاسخ به'}</div><div className="text-tg-sub text-sm truncate">{(editingMsg ?? replyTo)?.content}</div></div>
          <button onClick={() => { cancelReply(); cancelEdit() }} className="p-1 text-tg-sub hover:text-white transition"><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="px-3 py-3 border-t border-tg-border bg-tg-panel flex items-center gap-1">
        <input ref={fileRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f, 'file'); e.target.value = '' }} />
        <input ref={imageRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f, 'image'); e.target.value = '' }} />
        <button onClick={() => fileRef.current?.click()} disabled={uploading} className="p-2.5 text-tg-sub hover:text-tg-blue transition flex-shrink-0" title="ارسال فایل">{uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Paperclip className="w-5 h-5" />}</button>
        <button onClick={() => imageRef.current?.click()} disabled={uploading} className="p-2.5 text-tg-sub hover:text-tg-blue transition flex-shrink-0" title="ارسال تصویر"><ImageIcon className="w-5 h-5" /></button>
        <div className="flex-1 flex items-center gap-1"><input value={text} onChange={(e) => setText(e.target.value)} placeholder={editingMsg ? 'ویرایش پیام…' : 'پیام بنویسید…'} className="flex-1 px-4 py-2.5 bg-tg-bg border border-white/5 rounded-full text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue/50 transition" /><VoiceRecorder onSend={uploadVoice} /></div>
        <button onClick={send} disabled={!text.trim()} className="p-2.5 bg-tg-blue hover:bg-blue-500 text-white rounded-full transition disabled:opacity-40 shadow-lg shadow-tg-blue/20 flex-shrink-0"><Send className="w-5 h-5" /></button>
      </div>

      {showPeer && <PeerProfileModal profile={peer ?? { id: '', username: '', display_name: null, avatar_url: null, bio: null, is_admin: false, last_seen: null, created_at: '' }} chat={chatData} onClose={() => setShowPeer(false)} onStartCall={(type) => { setShowPeer(false); startCall(type) }} />}
      <CallModal status={call.status} callType={call.callType} remoteProfile={call.remoteProfile} seconds={call.seconds} error={call.error} onAccept={call.acceptCall} onReject={call.rejectCall} onEnd={call.endCall} localVideoRef={call.localVideoRef} remoteVideoRef={call.remoteVideoRef} remoteAudioRef={call.remoteAudioRef} />
      {contextMenu && <MessageContextMenu message={contextMenu.message} isOwn={contextMenu.message.sender_id === uid} x={contextMenu.x} y={contextMenu.y} onClose={() => setContextMenu(null)} onReply={() => setReplyTo(contextMenu.message)} onEdit={() => startEdit(contextMenu.message)} onDelete={() => deleteMessage(contextMenu.message)} onPin={() => pinMessage(contextMenu.message)} onCopy={() => copyMessage(contextMenu.message)} onReact={(emoji) => toggleReaction(contextMenu.message, emoji)} />}
    </div>
  )
}

function MessageBubble({ msg, own, replyMsg, onContextMenu, onReact, uid }: { msg: Message; own: boolean; onContextMenu: (e: React.MouseEvent) => void; replyMsg: Message | null; onReact: (emoji: string) => void; uid: string }) {
  const [playing, setPlaying] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  function togglePlay() { if (!audioRef.current) return; if (playing) { audioRef.current.pause(); setPlaying(false) } else { audioRef.current.play(); setPlaying(true) } }

  const base = own ? 'bg-tg-blue text-white rounded-bl-md' : 'bg-tg-panel text-white rounded-br-md'
  const timeColor = own ? 'text-blue-100/70' : 'text-tg-sub'

  return (
    <div className={`rounded-2xl px-3.5 py-2 ${base} relative group`} onContextMenu={onContextMenu}>
      {replyMsg && (<div className={`mb-1.5 px-2 py-1 rounded-lg text-xs ${own ? 'bg-white/10' : 'bg-black/20'} border-r-2 border-tg-blue/50`}><div className="font-medium text-tg-blue text-[11px]">{replyMsg.sender_id === uid ? 'شما' : 'کاربر'}</div><div className="text-white/70 truncate">{replyMsg.content}</div></div>)}
      {msg.message_type === 'image' && msg.file_url && <img src={msg.file_url} alt={msg.file_name ?? ''} className="rounded-xl max-w-full max-h-60 object-cover mb-1" />}
      {msg.message_type === 'file' && msg.file_url && (<div className="flex items-center gap-3 min-w-[180px] py-1"><div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0"><FileText className="w-5 h-5" /></div><div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{msg.file_name}</div><div className={`text-[10px] ${timeColor}`}>{msg.file_size ? formatBytes(msg.file_size) : ''}</div></div><a href={msg.file_url} download={msg.file_name ?? ''} className="text-white/80 hover:text-white"><FileText className="w-5 h-5" /></a></div>)}
      {msg.message_type === 'voice' && msg.file_url && (<div className="flex items-center gap-3 min-w-[160px] py-0.5"><button onClick={togglePlay} className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center flex-shrink-0 hover:bg-white/25 transition">{playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}</button><div className="flex-1"><div className="flex items-center gap-0.5 h-6">{Array.from({ length: 20 }).map((_, i) => (<div key={i} className="w-0.5 rounded-full bg-white/40" style={{ height: `${Math.sin(i * 0.5 + msg.id.charCodeAt(0)) * 6 + 10}px` }} />))}</div><div className={`text-[10px] mt-0.5 ${timeColor}`}>{msg.duration ? formatDuration(msg.duration) : '0:00'}</div></div><audio ref={audioRef} src={msg.file_url} onEnded={() => setPlaying(false)} className="hidden" /></div>)}
      {msg.message_type === 'call' && (<div className="flex items-center gap-2 py-0.5"><Phone className="w-4 h-4" /><span className="text-sm">{msg.content}</span></div>)}
      {(msg.message_type === 'text' || msg.message_type === 'call') && (<div className="text-sm whitespace-pre-wrap break-words">{msg.content}</div>)}
      {msg.message_type === 'image' && msg.content && msg.content !== 'تصویر' && <div className="text-sm whitespace-pre-wrap break-words mt-1">{msg.content}</div>}
      <div className="flex items-center gap-1 mt-0.5">
        {msg.is_edited && <span className={`text-[10px] italic ${timeColor}`}>ویرایش‌شده</span>}
        <span className={`text-[10px] ${timeColor}`}>{timeShort(msg.created_at)}</span>
        {own && (msg.read_at ? <CheckCheck className="w-3.5 h-3.5 text-sky-300" /> : <Check className="w-3.5 h-3.5 text-blue-200/60" />)}
      </div>
      {msg.reactions && msg.reactions.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1">
          {Object.entries(msg.reactions.reduce((acc, r) => { acc[r.emoji] = (acc[r.emoji] ?? 0) + 1; return acc }, {} as Record<string, number>)).map(([emoji, count]) => (
            <button key={emoji} onClick={() => onReact(emoji)} className={`px-1.5 py-0.5 rounded-full text-xs flex items-center gap-0.5 transition ${own ? 'bg-white/20' : 'bg-black/20'} hover:bg-white/30`}><span>{emoji}</span><span className="text-[10px]">{count}</span></button>
          ))}
        </div>
      )}
      <button onClick={onContextMenu} className="absolute -top-2 -left-2 w-6 h-6 rounded-full bg-tg-panel border border-white/10 items-center justify-center opacity-0 group-hover:opacity-100 transition hidden group-hover:flex"><Reply className="w-3 h-3 text-tg-sub" /></button>
    </div>
  )
}
