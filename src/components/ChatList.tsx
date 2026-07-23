import { useEffect, useState, useRef } from 'react'
import { Search, PenSquare, Loader2, MessageCircle, Megaphone, Users, Trash2 } from 'lucide-react'
import { supabase, type Profile, type Chat, type Message } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import Avatar from './Avatar'
import { dayLabel } from '../lib/utils'

type ChatItem = { chat: Chat; other: Profile | null; lastMsg: Message | null }

export default function ChatList({ selectedId, onSelect, onNewChat }: { selectedId: string | null; onSelect: (id: string) => void; onNewChat: () => void }) {
  const { session } = useAuth()
  const [items, setItems] = useState<ChatItem[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<ChatItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const uid = session?.user.id
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  async function load() {
    if (!uid) return; setLoading(true)
    const { data: members } = await supabase.from('chat_members').select('chat_id').eq('user_id', uid)
    const ids = (members ?? []).map((m) => m.chat_id)
    if (ids.length === 0) { setItems([]); setLoading(false); return }
    const { data: chats } = await supabase.from('chats').select('*').in('id', ids).order('created_at', { ascending: false })
    const { data: allMembers } = await supabase.from('chat_members').select('chat_id, user_id').in('chat_id', ids)
    const peerIds = new Set<string>(); const chatToPeers = new Map<string, string[]>()
    for (const m of allMembers ?? []) { if (m.user_id !== uid) { peerIds.add(m.user_id); const arr = chatToPeers.get(m.chat_id) ?? []; arr.push(m.user_id); chatToPeers.set(m.chat_id, arr) } }
    const peerIdArray = Array.from(peerIds)
    let profileMap = new Map<string, Profile>()
    if (peerIdArray.length > 0) { const { data: profiles } = await supabase.from('profiles').select('*').in('id', peerIdArray); for (const p of (profiles ?? []) as Profile[]) profileMap.set(p.id, p) }
    const { data: msgs } = await supabase.from('messages').select('*').in('chat_id', ids).order('created_at', { ascending: false }).limit(100)
    const lastMap = new Map<string, Message>()
    for (const msg of msgs ?? []) { if (!lastMap.has(msg.chat_id)) lastMap.set(msg.chat_id, msg as Message) }
    const built: ChatItem[] = (chats ?? []).map((c) => { const chat = c as Chat; const peerIdsForChat = chatToPeers.get(chat.id) ?? []; const other = peerIdsForChat.length > 0 ? (profileMap.get(peerIdsForChat[0]) ?? null) : null; return { chat, other, lastMsg: lastMap.get(chat.id) ?? null } })
    built.sort((a, b) => { const at = a.lastMsg?.created_at ?? a.chat.created_at; const bt = b.lastMsg?.created_at ?? b.chat.created_at; return bt.localeCompare(at) })
    setItems(built); setLoading(false)
  }

  useEffect(() => { load() }, [uid])
  useEffect(() => {
    if (!uid) return
    const ch = supabase.channel('chat-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => load())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chats' }, () => load())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_members' }, () => load())
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chats' }, () => load())
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_members' }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [uid])

  async function confirmDelete() {
    if (!deleteTarget || !uid) return
    setDeleting(true)
    const chatId = deleteTarget.chat.id
    // Delete chat_members for this user first (handles leaving group/channel),
    // then delete the chat itself (CASCADE removes messages, calls, remaining members)
    const isDirect = deleteTarget.chat.type === 'direct'
    if (isDirect) {
      // For direct chats: delete the chat entirely (CASCADE handles everything)
      const { error } = await supabase.from('chats').delete().eq('id', chatId)
      if (error) { console.error('delete chat error', error); alert('خطا در حذف گفتگو: ' + error.message); setDeleting(false); return }
    } else {
      // For groups/channels: remove self from members (leave), or delete if owner
      const { data: chat } = await supabase.from('chats').select('created_by').eq('id', chatId).maybeSingle()
      if (chat?.created_by === uid) {
        const { error } = await supabase.from('chats').delete().eq('id', chatId)
        if (error) { console.error('delete group error', error); alert('خطا در حذف: ' + error.message); setDeleting(false); return }
      } else {
        const { error } = await supabase.from('chat_members').delete().eq('chat_id', chatId).eq('user_id', uid)
        if (error) { console.error('leave group error', error); alert('خطا در خروج: ' + error.message); setDeleting(false); return }
      }
    }
    // If the deleted chat was selected, deselect it
    if (selectedId === chatId) onSelect('')
    setDeleteTarget(null)
    setDeleting(false)
    await load()
  }

  function title(item: ChatItem): string { if (item.chat.type === 'group') return item.chat.title ?? 'گروه'; if (item.chat.type === 'channel') return item.chat.title ?? 'کانال'; return item.other?.display_name ?? item.other?.username ?? 'کاربر' }
  function lastMsgPreview(msg: Message | null): string { if (!msg) return 'بدون پیام'; switch (msg.message_type) { case 'image': return '🖼 تصویر'; case 'file': return `📎 ${msg.file_name ?? 'فایل'}`; case 'voice': return '🎤 پیام صوتی'; case 'call': return msg.content; default: return msg.content } }
  const filtered = items.filter((item) => !query.trim() || title(item).toLowerCase().includes(query.toLowerCase()))

  function startLongPress(item: ChatItem) {
    longPressTimer.current = setTimeout(() => setDeleteTarget(item), 500)
  }
  function cancelLongPress() {
    if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null }
  }

  return (
    <div className="flex flex-col h-full bg-tg-bg">
      <div className="px-3 py-3 border-b border-tg-border flex items-center gap-2">
        <div className="flex-1 relative"><Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-sub" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجو…" className="w-full pr-10 pl-3 py-2 bg-tg-panel border border-white/5 rounded-xl text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue/50 transition" /></div>
        <button onClick={onNewChat} className="p-2.5 bg-tg-blue hover:bg-blue-500 text-white rounded-xl transition shadow-lg shadow-tg-blue/20" title="گفتگو جدید"><PenSquare className="w-5 h-5" /></button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {loading ? (<div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-tg-blue animate-spin" /></div>) : filtered.length === 0 ? (<div className="flex flex-col items-center justify-center py-16 px-6 text-center"><div className="w-16 h-16 rounded-2xl bg-tg-panel flex items-center justify-center mb-4"><MessageCircle className="w-8 h-8 text-tg-sub" /></div><p className="text-tg-sub text-sm font-medium">هنوز گفتگویی وجود ندارد</p><p className="text-tg-sub/60 text-xs mt-1">برای شروع، روی دکمه جدید بزنید.</p></div>) : (
          <div className="py-1">
            {filtered.map((item) => {
              const isNonDirect = item.chat.type === 'group' || item.chat.type === 'channel'
              return (
                <div
                  key={item.chat.id}
                  onContextMenu={(e) => { e.preventDefault(); setDeleteTarget(item) }}
                  onPointerDown={() => startLongPress(item)}
                  onPointerUp={cancelLongPress}
                  onPointerLeave={cancelLongPress}
                  onPointerMove={cancelLongPress}
                >
                  <button onClick={() => onSelect(item.chat.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 transition text-right ${item.chat.id === selectedId ? 'bg-tg-active' : 'hover:bg-tg-hover'}`}>
                    <div className="relative">{isNonDirect ? (<div style={{ width: 48, height: 48, borderRadius: '50%', background: item.chat.type === 'channel' ? '#f5a52422' : '#4fcf6d22' }} className="flex items-center justify-center">{item.chat.type === 'channel' ? <Megaphone className="w-5 h-5 text-amber-400" /> : <Users className="w-5 h-5 text-emerald-400" />}</div>) : <Avatar profile={item.other} size={48} />}</div>
                    <div className="flex-1 min-w-0 text-right"><div className="flex items-center justify-between gap-2"><div className="text-white font-medium truncate">{title(item)}</div>{item.lastMsg && <div className="text-tg-sub text-xs flex-shrink-0">{dayLabel(item.lastMsg.created_at)}</div>}</div><div className="text-tg-sub text-sm truncate mt-0.5">{lastMsgPreview(item.lastMsg)}</div></div>
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn" onClick={() => !deleting && setDeleteTarget(null)}>
          <div className="w-full max-w-xs bg-tg-panel rounded-2xl border border-white/10 shadow-2xl overflow-hidden animate-slideUp" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-5 text-center">
              <div className="w-14 h-14 rounded-full bg-red-500/15 flex items-center justify-center mx-auto mb-4"><Trash2 className="w-7 h-7 text-red-400" /></div>
              <h3 className="text-white font-semibold text-lg mb-1">
                {deleteTarget.chat.type === 'direct' ? 'حذف گفتگو' : deleteTarget.chat.created_by === uid ? 'حذف ' + (deleteTarget.chat.type === 'channel' ? 'کانال' : 'گروه') : 'خروج از ' + (deleteTarget.chat.type === 'channel' ? 'کانال' : 'گروه')}
              </h3>
              <p className="text-tg-sub text-sm">
                {deleteTarget.chat.type === 'direct'
                  ? `گفتگو با «${title(deleteTarget)}» و تمام پیام‌ها حذف می‌شود.`
                  : deleteTarget.chat.created_by === uid
                    ? `${deleteTarget.chat.type === 'channel' ? 'کانال' : 'گروه'} «${title(deleteTarget)}» و تمام پیام‌ها برای همه حذف می‌شود.`
                    : `از ${deleteTarget.chat.type === 'channel' ? 'کانال' : 'گروه'} «${title(deleteTarget)}» خارج می‌شوید.`}
              </p>
            </div>
            <div className="flex gap-2 px-4 pb-5">
              <button onClick={() => setDeleteTarget(null)} disabled={deleting} className="flex-1 py-2.5 bg-tg-hover text-white rounded-xl text-sm font-medium transition hover:bg-tg-active disabled:opacity-50">انصراف</button>
              <button onClick={confirmDelete} disabled={deleting} className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-sm font-medium transition shadow-lg shadow-red-500/20 disabled:opacity-50 flex items-center justify-center gap-2">
                {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {deleteTarget.chat.type === 'direct' || deleteTarget.chat.created_by === uid ? 'حذف' : 'خروج'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
