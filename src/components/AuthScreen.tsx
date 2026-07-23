import { useState } from 'react'
import { Loader2, MessageCircle } from 'lucide-react'
import { useAuth } from '../lib/auth'

export default function AuthScreen() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setBusy(true)
    if (mode === 'signin') { const { error } = await signIn(email.trim(), password); if (error) setError(error) }
    else { if (username.trim().length < 3) { setError('نام کاربری باید حداقل ۳ کاراکتر باشد.'); setBusy(false); return } const { error } = await signUp(email.trim(), password, username.trim(), fullName.trim()); if (error) setError(error) }
    setBusy(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-tg-bg via-tg-panel to-tg-border p-4">
      <div className="w-full max-w-sm animate-slideUp">
        <div className="flex flex-col items-center mb-8">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-tg-blue to-blue-700 flex items-center justify-center shadow-2xl shadow-tg-blue/30 mb-4"><MessageCircle className="w-10 h-10 text-white" /></div>
          <h1 className="text-2xl font-bold text-white">SiraChat</h1>
          <p className="text-tg-sub text-sm mt-1">{mode === 'signin' ? 'ورود به حساب کاربری' : 'ساخت حساب جدید'}</p>
        </div>
        <form onSubmit={submit} className="bg-tg-panel/80 backdrop-blur-xl rounded-2xl border border-white/5 shadow-xl p-6 space-y-4">
          {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl px-4 py-3 animate-fadeIn">{error}</div>}
          {mode === 'signup' && (<><div><label className="block text-xs text-tg-sub mb-1.5 font-medium">نام کاربری</label><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" dir="ltr" className="w-full px-4 py-2.5 bg-tg-bg/60 border border-white/5 rounded-xl text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue transition" /></div><div><label className="block text-xs text-tg-sub mb-1.5 font-medium">نام نمایشی</label><input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="نام شما" className="w-full px-4 py-2.5 bg-tg-bg/60 border border-white/5 rounded-xl text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue transition" /></div></>)}
          <div><label className="block text-xs text-tg-sub mb-1.5 font-medium">ایمیل</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" dir="ltr" required className="w-full px-4 py-2.5 bg-tg-bg/60 border border-white/5 rounded-xl text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue transition" /></div>
          <div><label className="block text-xs text-tg-sub mb-1.5 font-medium">رمز عبور</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" dir="ltr" required minLength={6} className="w-full px-4 py-2.5 bg-tg-bg/60 border border-white/5 rounded-xl text-white text-sm placeholder-tg-sub/50 focus:border-tg-blue transition" /></div>
          <button type="submit" disabled={busy} className="w-full py-2.5 bg-tg-blue hover:bg-blue-500 text-white rounded-xl font-medium text-sm transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-tg-blue/20">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}{busy ? 'صبر کنید…' : mode === 'signin' ? 'ورود' : 'ثبت‌نام'}</button>
          <button type="button" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null) }} className="w-full py-2 text-tg-sub hover:text-tg-blue text-sm transition">{mode === 'signin' ? 'حساب ندارید؟ ثبت‌نام کنید' : 'حساب دارید؟ وارد شوید'}</button>
        </form>
      </div>
    </div>
  )
}
