import { useRef, useState } from 'react'
import { ArrowLeft, Camera, Check, ChevronLeft, Edit2, Loader2, LogOut, Bell, Moon, Globe, Lock, HelpCircle, User, AtSign, Info, Shield } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import Avatar from './Avatar'

type Section = 'main' | 'edit' | 'notifications' | 'privacy' | 'language' | 'appearance' | 'about'

export default function SettingsPanel({ onClose, onOpenAdmin }: { onClose: () => void; onOpenAdmin: () => void }) {
  const { profile, session, refreshProfile, signOut } = useAuth()
  const [section, setSection] = useState<Section>('main')
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '')
  const [username, setUsername] = useState(profile?.username ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const uid = session?.user.id

  async function uploadAvatar(file: File) {
    if (!uid) return
    setUploading(true)
    setError(null)
    try {
      const ext = file.name.split('.').pop() ?? 'png'
      // Use a unique filename with timestamp so the browser doesn't serve a cached version
      const path = `${uid}/avatar_${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage.from('avatars').upload(path, file)
      if (upErr) throw upErr
      const { data } = supabase.storage.from('avatars').getPublicUrl(path)
      // Append cache-busting query param to force the browser to fetch the new image
      const url = `${data.publicUrl}?t=${Date.now()}`
      setAvatarUrl(url)
      // Update the profile immediately so the avatar changes right away
      const { error: updErr } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', uid)
      if (updErr) throw updErr
      await refreshProfile()
    } catch (e) {
      console.error('avatar upload error', e)
      setError('خطا در آپلود تصویر')
    } finally {
      setUploading(false)
    }
  }

  async function save() {
    if (!uid) return
    setSaving(true)
    setError(null)
    const { error: err } = await supabase.from('profiles').update({
      display_name: displayName.trim(),
      username: username.trim(),
      bio: bio.trim(),
      avatar_url: avatarUrl,
    }).eq('id', uid)
    if (err) setError(err.message)
    else { await refreshProfile(); setSection('main') }
    setSaving(false)
  }

  function handleBack() { if (section === 'main') onClose(); else setSection('main') }

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black/40 backdrop-blur-sm animate-fadeIn" onClick={onClose}>
      <div className="w-full max-w-md bg-tg-bg h-full overflow-y-auto animate-slideInRight" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-tg-bg/95 backdrop-blur-md border-b border-tg-border px-4 py-3 flex items-center gap-3">
          <button onClick={handleBack} className="p-1.5 text-tg-sub hover:text-white transition rounded-lg hover:bg-tg-hover"><ArrowLeft className="w-5 h-5" /></button>
          <h2 className="text-white font-semibold text-lg flex-1">
            {section === 'main' && 'تنظیمات'}
            {section === 'edit' && 'ویرایش پروفایل'}
            {section === 'notifications' && 'اعلان‌ها'}
            {section === 'privacy' && 'حریم خصوصی'}
            {section === 'language' && 'زبان'}
            {section === 'appearance' && 'ظاهر'}
            {section === 'about' && 'درباره'}
          </h2>
        </div>

        {section === 'main' && (
          <div className="animate-fadeIn">
            <div className="px-4 py-6 flex flex-col items-center border-b border-tg-border">
              <div className="relative">
                <Avatar profile={profile} size={96} />
                <div className="absolute -bottom-1 -left-1 w-7 h-7 rounded-full bg-tg-green flex items-center justify-center border-2 border-tg-bg"><span className="w-3 h-3 rounded-full bg-tg-green" /></div>
              </div>
              <h3 className="text-white text-xl font-bold mt-3">{profile?.display_name ?? profile?.username}</h3>
              <p className="text-tg-sub text-sm mt-0.5">@{profile?.username}</p>
              {profile?.is_admin && <div className="mt-2 flex items-center gap-1.5 px-3 py-1 bg-amber-500/15 text-amber-400 rounded-full text-xs font-medium"><Shield className="w-3.5 h-3.5" />مدیر سیستم</div>}
              {profile?.bio && <p className="text-tg-sub text-sm mt-2 text-center max-w-xs leading-relaxed">{profile.bio}</p>}
              <button onClick={() => setSection('edit')} className="mt-4 px-5 py-2 bg-tg-blue/10 text-tg-blue hover:bg-tg-blue/20 rounded-full text-sm font-medium transition flex items-center gap-2"><Edit2 className="w-4 h-4" />ویرایش پروفایل</button>
            </div>
            <div className="mt-3 mx-3 rounded-xl overflow-hidden bg-tg-panel">
              {session?.user.email && <InfoRow icon={<AtSign className="w-5 h-5" />} label="ایمیل" value={session.user.email} />}
              {profile?.bio && <InfoRow icon={<Info className="w-5 h-5" />} label="بیوگرافی" value={profile.bio} last />}
            </div>
            {profile?.is_admin && <div className="mt-3 mx-3 rounded-xl overflow-hidden bg-tg-panel"><SettingRow icon={<Shield className="w-5 h-5" />} iconBg="bg-amber-500/80" label="پنل مدیریت" onClick={onOpenAdmin} last /></div>}
            <div className="mt-3 mx-3 rounded-xl overflow-hidden bg-tg-panel">
              <SettingRow icon={<Bell className="w-5 h-5" />} iconBg="bg-amber-500/80" label="اعلان‌ها و صداها" onClick={() => setSection('notifications')} />
              <SettingRow icon={<Lock className="w-5 h-5" />} iconBg="bg-slate-500/80" label="حریم خصوصی و امنیت" onClick={() => setSection('privacy')} />
              <SettingRow icon={<Moon className="w-5 h-5" />} iconBg="bg-indigo-500/80" label="ظاهر" onClick={() => setSection('appearance')} />
              <SettingRow icon={<Globe className="w-5 h-5" />} iconBg="bg-sky-500/80" label="زبان" onClick={() => setSection('language')} last />
            </div>
            <div className="mt-3 mx-3 rounded-xl overflow-hidden bg-tg-panel"><SettingRow icon={<HelpCircle className="w-5 h-5" />} iconBg="bg-teal-500/80" label="راهنما و سوالات متداول" onClick={() => setSection('about')} last /></div>
            <div className="mt-3 mx-3 mb-8 rounded-xl overflow-hidden bg-tg-panel">
              <button onClick={() => setConfirmLogout(true)} className="w-full flex items-center gap-4 px-4 py-3.5 hover:bg-tg-hover transition text-right">
                <div className="w-8 h-8 rounded-lg bg-red-500/15 flex items-center justify-center flex-shrink-0"><LogOut className="w-5 h-5 text-red-400" /></div>
                <span className="text-red-400 font-medium text-sm">خروج از حساب کاربری</span>
              </button>
            </div>
          </div>
        )}

        {section === 'edit' && (
          <div className="animate-fadeIn px-4 py-6">
            <div className="flex flex-col items-center mb-6">
              <div className="relative">
                <Avatar profile={{ ...profile, avatar_url: avatarUrl } as any} size={100} />
                <button onClick={() => fileRef.current?.click()} disabled={uploading} className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full opacity-0 hover:opacity-100 transition">
                  {uploading ? <Loader2 className="w-7 h-7 text-white animate-spin" /> : <Camera className="w-7 h-7 text-white" />}
                </button>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); e.target.value = '' }} />
              </div>
              <p className="text-tg-sub text-xs mt-2">برای تغییر عکس، روی آواتار کلیک کنید</p>
            </div>
            <div className="space-y-4">
              <Field label="نام نمایشی" icon={<User className="w-4 h-4" />}><input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="نام شما" className="w-full bg-transparent text-white text-sm placeholder-tg-sub/40" /></Field>
              <Field label="نام کاربری" icon={<AtSign className="w-4 h-4" />}><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" dir="ltr" className="w-full bg-transparent text-white text-sm placeholder-tg-sub/40" /></Field>
              <Field label="بیوگرافی" icon={<Info className="w-4 h-4" />}><textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={200} placeholder="چند کلمه درباره شما…" className="w-full bg-transparent text-white text-sm placeholder-tg-sub/40 resize-none" /></Field>
              {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl px-4 py-3">{error}</div>}
              <button onClick={save} disabled={saving} className="w-full py-3 bg-tg-blue hover:bg-blue-500 text-white rounded-xl font-medium text-sm transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-tg-blue/20">{saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}ذخیره تغییرات</button>
            </div>
          </div>
        )}

        {section === 'notifications' && <div className="animate-fadeIn px-3 py-4 space-y-3"><ToggleCard title="اعلان پیام‌ها" desc="اعلان برای پیام‌های جدید" defaultOn /><ToggleCard title="صدای اعلان" desc="پخش صدا هنگام دریافت پیام" defaultOn /><ToggleCard title="اعلان گروه‌ها" desc="اعلان برای پیام‌های گروهی" defaultOn={false} /><ToggleCard title="اعلان کانال‌ها" desc="اعلان برای پست‌های کانال" defaultOn /><ToggleCard title="لرزش" desc="لرزش دستگاه هنگام اعلان" defaultOn /></div>}
        {section === 'privacy' && <div className="animate-fadeIn px-3 py-4 space-y-3"><ToggleCard title="آخرین بازدید" desc="نمایش زمان آخرین بازدید شما به دیگران" defaultOn /><ToggleCard title="شماره تلفن" desc="مخفی نگه داشتن شماره تلفن" defaultOn={false} /><ToggleCard title="تایید دو مرحله‌ای" desc="افزایش امنیت با رمز عبور اضافی" defaultOn={false} /><ToggleCard title="مسدودسازی کاربران" desc="مدیریت کاربران مسدود شده" defaultOn={false} /></div>}
        {section === 'appearance' && <div className="animate-fadeIn px-3 py-4 space-y-3"><ToggleCard title="حالت تاریک" desc="استفاده از تم تیره" defaultOn /><ToggleCard title="پس‌زمینه چت" desc="نمایش پس‌زمینه متحرک" defaultOn={false} /><ToggleCard title="حجم متن" desc="فونت بزرگ‌تر برای خوانایی بهتر" defaultOn={false} /></div>}
        {section === 'language' && <div className="animate-fadeIn px-3 py-4 space-y-2">{['فارسی', 'English', 'العربية', 'Türkçe', 'Deutsch', 'Français'].map((lang, i) => (<button key={lang} onClick={() => setSection('main')} className="w-full flex items-center justify-between px-4 py-3.5 bg-tg-panel hover:bg-tg-hover rounded-xl transition text-right"><span className="text-white text-sm font-medium">{lang}</span>{i === 0 && <Check className="w-5 h-5 text-tg-blue" />}</button>))}</div>}
        {section === 'about' && <div className="animate-fadeIn px-4 py-8 flex flex-col items-center text-center"><div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-tg-blue to-blue-700 flex items-center justify-center shadow-2xl shadow-tg-blue/30 mb-4"><span className="text-3xl">💬</span></div><h3 className="text-white text-xl font-bold">SiraChat</h3><p className="text-tg-sub text-sm mt-1">نسخه ۱.۰.۰</p><p className="text-tg-sub text-sm mt-4 max-w-xs leading-relaxed">یک پیام‌رسان امن و سریع با الهام از تلگرام. ساخته‌شده با React و Supabase.</p><div className="mt-6 w-full space-y-2"><a href="#" className="block px-4 py-3 bg-tg-panel hover:bg-tg-hover rounded-xl text-tg-blue text-sm font-medium transition">شرایط استفاده</a><a href="#" className="block px-4 py-3 bg-tg-panel hover:bg-tg-hover rounded-xl text-tg-blue text-sm font-medium transition">حریم خصوصی</a></div></div>}

        {confirmLogout && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn" onClick={() => setConfirmLogout(false)}>
            <div className="w-full max-w-xs bg-tg-panel rounded-2xl border border-white/10 shadow-2xl overflow-hidden animate-slideUp" onClick={(e) => e.stopPropagation()}>
              <div className="px-6 py-5 text-center"><div className="w-14 h-14 rounded-full bg-red-500/15 flex items-center justify-center mx-auto mb-4"><LogOut className="w-7 h-7 text-red-400" /></div><h3 className="text-white font-semibold text-lg mb-1">خروج از حساب</h3><p className="text-tg-sub text-sm">آیا مطمئن هستید که می‌خواهید خارج شوید؟</p></div>
              <div className="flex gap-2 px-4 pb-5">
                <button onClick={() => setConfirmLogout(false)} className="flex-1 py-2.5 bg-tg-hover text-white rounded-xl text-sm font-medium transition hover:bg-tg-active">انصراف</button>
                <button onClick={() => signOut()} className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-sm font-medium transition shadow-lg shadow-red-500/20">خروج</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function InfoRow({ icon, label, value, last }: { icon: React.ReactNode; label: string; value: string; last?: boolean }) { return <div className={`flex items-center gap-4 px-4 py-3 ${last ? '' : 'border-b border-white/5'}`}><div className="w-8 h-8 rounded-lg bg-tg-blue/10 flex items-center justify-center flex-shrink-0 text-tg-blue">{icon}</div><div className="flex-1 min-w-0"><div className="text-tg-sub text-xs">{label}</div><div className="text-white text-sm truncate" dir="ltr">{value}</div></div></div> }
function SettingRow({ icon, iconBg, label, onClick, last }: { icon: React.ReactNode; iconBg: string; label: string; onClick: () => void; last?: boolean }) { return <button onClick={onClick} className={`w-full flex items-center gap-4 px-4 py-3.5 hover:bg-tg-hover transition text-right ${last ? '' : 'border-b border-white/5'}`}><div className={`w-8 h-8 rounded-lg ${iconBg} flex items-center justify-center flex-shrink-0 text-white`}>{icon}</div><span className="text-white text-sm font-medium flex-1 text-right">{label}</span><ChevronLeft className="w-5 h-5 text-tg-sub" /></button> }
function Field({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) { return <div className="bg-tg-panel rounded-xl border border-white/5 px-4 py-3"><div className="flex items-center gap-2 text-tg-sub text-xs mb-1.5">{icon}<span>{label}</span></div>{children}</div> }
function ToggleCard({ title, desc, defaultOn }: { title: string; desc: string; defaultOn: boolean }) { const [on, setOn] = useState(defaultOn); return <button onClick={() => setOn(!on)} className="w-full flex items-center justify-between px-4 py-3.5 bg-tg-panel hover:bg-tg-hover rounded-xl transition text-right"><div className="flex-1"><div className="text-white text-sm font-medium">{title}</div><div className="text-tg-sub text-xs mt-0.5">{desc}</div></div><div className={`w-11 h-6 rounded-full transition flex-shrink-0 ${on ? 'bg-tg-blue' : 'bg-tg-border'}`}><div className={`w-5 h-5 rounded-full bg-white mt-0.5 transition-all ${on ? 'mr-0.5 ml-auto' : 'ml-0.5 mr-auto'}`} /></div></button> }
