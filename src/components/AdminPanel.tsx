import { useEffect, useState } from 'react'
import { ArrowLeft, Search, Shield, Trash2, Loader2, Users, MessageCircle, X } from 'lucide-react'
import { supabase, type Profile } from '../lib/supabase'
import Avatar from './Avatar'
import { dateLong } from '../lib/utils'

export default function AdminPanel({ onClose }: { onClose: () => void }) {
  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [stats, setStats] = useState({ users: 0, chats: 0, messages: 0 })

  async function load() {
    setLoading(true)
    const [{ data: profiles }, { count: chatCount }, { count: msgCount }] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('chats').select('*', { count: 'exact', head: true }),
      supabase.from('messages').select('*', { count: 'exact', head: true }),
    ])
    setUsers((profiles ?? []) as Profile[]); setStats({ users: profiles?.length ?? 0, chats: chatCount ?? 0, messages: msgCount ?? 0 }); setLoading(false)
  }

  useEffect(() => { load() }, [])
  async function toggleAdmin(user: Profile) { setBusy(user.id); setError(null); const { error: err } = await supabase.from('profiles').update({ is_admin: !user.is_admin }).eq('id', user.id); if (err) setError(err.message); else await load(); setBusy(null) }
  async function deleteUser(user: Profile) { if (!confirm(`آیا از حذف کاربر «${user.display_name ?? user.username}» مطمئن هستید؟`)) return; setBusy(user.id); setError(null); const { error: err } = await supabase.from('profiles').delete().eq('id', user.id); if (err) setError(err.message); else await load(); setBusy(null) }
  const filtered = users.filter((u) => { if (!query.trim()) return true; return (u.username ?? '').toLowerCase().includes(query.toLowerCase()) || (u.display_name ?? '').toLowerCase().includes(query.toLowerCase()) })

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black/40 backdrop-blur-sm animate-fadeIn" onClick={onClose}>
      <div className="w-full max-w-md bg-tg-bg h-full overflow-y-auto animate-slideInRight" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-tg-bg/95 backdrop-blur-md border-b border-tg-border px-4 py-3 flex items-center gap-3"><button onClick={onClose} className="p-1.5 text-tg-sub hover:text-white transition rounded-lg hover:bg-tg-hover"><ArrowLeft className="w-5 h-5" /></button><h2 className="text-white font-semibold text-lg flex-1">پنل مدیریت</h2></div>
        <div className="px-4 py-4 grid grid-cols-3 gap-3"><StatCard icon={<Users className="w-5 h-5" />} label="کاربران" value={stats.users} color="text-tg-blue" bg="bg-tg-blue/10" /><StatCard icon={<MessageCircle className="w-5 h-5" />} label="گفتگوها" value={stats.chats} color="text-emerald-400" bg="bg-emerald-500/10" /><StatCard icon={<MessageCircle className="w-5 h-5" />} label="پیام‌ها" value={stats.messages} color="text-amber-400" bg="bg-amber-500/10" /></div>
        {error && <div className="mx-4 mb-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl px-4 py-3 flex items-center justify-between"><span>{error}</span><button onClick={() => setError(null)}><X className="w-4 h-4" /></button></div>}
        <div className="px-4 pb-3"><div className="relative"><Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-sub" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجوی کاربر…" className="w-full pr-10 pl-3 py-2.5 bg-tg-panel border border-white/5 rounded-xl text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue/50 transition" /></div></div>
        <div className="px-4 pb-8 space-y-2">{loading ? (<div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-tg-blue animate-spin" /></div>) : filtered.length === 0 ? (<div className="text-center py-8 text-tg-sub text-sm">کاربری یافت نشد.</div>) : (filtered.map((u) => (<div key={u.id} className="bg-tg-panel rounded-xl p-3 flex items-center gap-3"><Avatar profile={u} size={44} /><div className="flex-1 min-w-0"><div className="text-white font-medium text-sm truncate flex items-center gap-1.5">{u.display_name ?? u.username}{u.is_admin && <Shield className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />}</div><div className="text-tg-sub text-xs">@{u.username}</div><div className="text-tg-sub/60 text-[10px] mt-0.5">{dateLong(u.created_at)}</div></div><div className="flex gap-1 flex-shrink-0"><button onClick={() => toggleAdmin(u)} disabled={busy === u.id} title={u.is_admin ? 'حذف نقش مدیر' : 'تبدیل به مدیر'} className={`p-2 rounded-lg transition disabled:opacity-50 ${u.is_admin ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25' : 'bg-tg-bg/60 text-tg-sub hover:text-amber-400'}`}>{busy === u.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}</button><button onClick={() => deleteUser(u)} disabled={busy === u.id} title="حذف کاربر" className="p-2 rounded-lg bg-tg-bg/60 text-tg-sub hover:text-red-400 hover:bg-red-500/10 transition disabled:opacity-50"><Trash2 className="w-4 h-4" /></button></div></div>)))}</div>
      </div>
    </div>
  )
}

function StatCard({ icon, label, value, color, bg }: { icon: React.ReactNode; label: string; value: number; color: string; bg: string }) { return <div className="bg-tg-panel rounded-xl p-3 flex flex-col items-center gap-1"><div className={`w-9 h-9 rounded-lg ${bg} ${color} flex items-center justify-center`}>{icon}</div><div className="text-white font-bold text-lg">{value.toLocaleString('fa-IR')}</div><div className="text-tg-sub text-[10px]">{label}</div></div> }
