import { useState } from 'react'
import { X, Search, UserPlus, Loader2, Users, Megaphone, User, Check } from 'lucide-react'
import { supabase, type Profile } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import Avatar from './Avatar'

type Mode = 'direct' | 'group' | 'channel'

export default function NewChatModal({ onClose, onCreated }: { onClose: () => void; onCreated: (chatId: string) => void }) {
  const { session } = useAuth()
  const [mode, setMode] = useState<Mode>('direct')
  const [query, setQuery] = useState('')
  const [users, setUsers] = useState<Profile[]>([])
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const uid = session?.user.id

  async function search(q: string) {
    setQuery(q); if (q.trim().length < 2) { setUsers([]); return }
    setLoading(true)
    const { data } = await supabase.from('profiles').select('*').neq('id', uid ?? '').or(`username.ilike.%${q.trim()}%,display_name.ilike.%${q.trim()}%`).limit(20)
    setUsers((data ?? []) as Profile[]); setLoading(false)
  }

  function toggleSelect(id: string) { setSelectedUsers((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next }) }

  async function create() {
    if (!uid) return; setCreating(true); setError(null)
    try {
      if (mode === 'direct') {
        if (selectedUsers.size !== 1) { setError('یک کاربر انتخاب کنید.'); setCreating(false); return }
        const peerId = Array.from(selectedUsers)[0]
        const { data: myMembers } = await supabase.from('chat_members').select('chat_id').eq('user_id', uid)
        const myChatIds = (myMembers ?? []).map((m) => m.chat_id)
        if (myChatIds.length > 0) {
          const { data: peerMembers } = await supabase.from('chat_members').select('chat_id').eq('user_id', peerId).in('chat_id', myChatIds)
          const shared = (peerMembers ?? []).map((m) => m.chat_id)
          if (shared.length > 0) { const { data: existing } = await supabase.from('chats').select('id').eq('type', 'direct').in('id', shared).maybeSingle(); if (existing) { onCreated(existing.id); return } }
        }
        const { data: chat, error: e1 } = await supabase.from('chats').insert({ type: 'direct', created_by: uid }).select().single()
        if (e1 || !chat) throw e1 ?? new Error('خطا')
        const { error: e2 } = await supabase.from('chat_members').insert([{ chat_id: chat.id, user_id: uid, role: 'owner' }, { chat_id: chat.id, user_id: peerId, role: 'member' }])
        if (e2) throw e2; onCreated(chat.id)
      } else {
        if (!title.trim()) { setError('یک نام وارد کنید.'); setCreating(false); return }
        if (mode === 'group' && selectedUsers.size === 0) { setError('حداقل یک کاربر اضافه کنید.'); setCreating(false); return }
        const { data: chat, error: e1 } = await supabase.from('chats').insert({ type: mode, title: title.trim(), description: description.trim() || null, created_by: uid }).select().single()
        if (e1 || !chat) throw e1 ?? new Error('خطا')
        const members = [{ chat_id: chat.id, user_id: uid, role: 'owner' as const }, ...Array.from(selectedUsers).map((id) => ({ chat_id: chat.id, user_id: id, role: 'member' as const }))]
        const { error: e2 } = await supabase.from('chat_members').insert(members)
        if (e2) throw e2; onCreated(chat.id)
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'خطا در ساخت گفتگو'); setCreating(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn" onClick={onClose}>
      <div className="w-full max-w-md bg-tg-panel rounded-2xl border border-white/10 shadow-2xl overflow-hidden animate-slideUp max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="px-4 py-3 border-b border-tg-border flex items-center gap-3"><h2 className="text-white font-semibold flex-1">{mode === 'direct' ? 'گفتگو جدید' : mode === 'group' ? 'گروه جدید' : 'کانال جدید'}</h2><button onClick={onClose} className="text-tg-sub hover:text-white transition"><X className="w-5 h-5" /></button></div>
        <div className="px-4 py-3 flex gap-2 border-b border-tg-border"><ModeTab icon={<User className="w-4 h-4" />} label="خصوصی" active={mode === 'direct'} onClick={() => { setMode('direct'); setSelectedUsers(new Set()) }} /><ModeTab icon={<Users className="w-4 h-4" />} label="گروه" active={mode === 'group'} onClick={() => { setMode('group'); setSelectedUsers(new Set()) }} /><ModeTab icon={<Megaphone className="w-4 h-4" />} label="کانال" active={mode === 'channel'} onClick={() => { setMode('channel'); setSelectedUsers(new Set()) }} /></div>
        <div className="overflow-y-auto p-4 flex-1">
          {mode !== 'direct' && (<div className="space-y-3 mb-4"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={mode === 'group' ? 'نام گروه' : 'نام کانال'} className="w-full px-4 py-2.5 bg-tg-bg border border-white/5 rounded-xl text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue/50 transition" /><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="توضیحات (اختیاری)" className="w-full px-4 py-2.5 bg-tg-bg border border-white/5 rounded-xl text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue/50 transition resize-none" /></div>)}
          {mode !== 'direct' && selectedUsers.size > 0 && (<div className="flex flex-wrap gap-2 mb-3">{Array.from(selectedUsers).map((id) => { const u = users.find((p) => p.id === id); if (!u) return null; return (<button key={id} onClick={() => toggleSelect(id)} className="flex items-center gap-1.5 px-2.5 py-1.5 bg-tg-blue/15 text-tg-blue rounded-full text-xs font-medium">{u.display_name ?? u.username}<X className="w-3 h-3" /></button>) })}</div>)}
          <div className="relative mb-3"><Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-sub" /><input value={query} onChange={(e) => search(e.target.value)} placeholder="جستجوی کاربر…" className="w-full pr-10 pl-3 py-2.5 bg-tg-bg border border-white/5 rounded-xl text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue/50 transition" /></div>
          {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl px-4 py-3 mb-3">{error}</div>}
          {loading ? (<div className="flex justify-center py-8"><Loader2 className="w-5 h-5 text-tg-blue animate-spin" /></div>) : users.length > 0 ? (<div className="space-y-1 max-h-60 overflow-y-auto">{users.map((u) => { const isSelected = selectedUsers.has(u.id); return (<button key={u.id} onClick={() => { if (mode === 'direct') setSelectedUsers(new Set([u.id])); else toggleSelect(u.id) }} className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition text-right ${isSelected ? 'bg-tg-active' : 'hover:bg-tg-hover'}`}><Avatar profile={u} size={40} /><div className="flex-1 min-w-0 text-right"><div className="text-white font-medium text-sm truncate">{u.display_name ?? u.username}</div><div className="text-tg-sub text-xs">@{u.username}</div></div>{isSelected ? <Check className="w-5 h-5 text-tg-blue" /> : <UserPlus className="w-4 h-4 text-tg-sub" />}</button>) })}</div>) : query.trim().length >= 2 ? (<div className="text-center py-8 text-tg-sub text-sm">کاربری یافت نشد.</div>) : (<div className="text-center py-8 text-tg-sub text-sm">برای جستجوی کاربر، نام را تایپ کنید.</div>)}
        </div>
        <div className="px-4 py-3 border-t border-tg-border"><button onClick={create} disabled={creating || (mode === 'direct' && selectedUsers.size !== 1) || (mode !== 'direct' && !title.trim())} className="w-full py-2.5 bg-tg-blue hover:bg-blue-500 text-white rounded-xl font-medium text-sm transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-tg-blue/20">{creating ? <Loader2 className="w-5 h-5 animate-spin" /> : null}{creating ? 'در حال ساخت…' : mode === 'direct' ? 'شروع گفتگو' : mode === 'group' ? 'ساخت گروه' : 'ساخت کانال'}</button></div>
      </div>
    </div>
  )
}

function ModeTab({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) { return <button onClick={onClick} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${active ? 'bg-tg-blue text-white' : 'bg-tg-bg/60 text-tg-sub hover:text-white'}`}>{icon}{label}</button> }
