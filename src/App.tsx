import { useState } from 'react'
import { Settings, MessageCircle } from 'lucide-react'
import { useAuth } from './lib/auth'
import AuthScreen from './components/AuthScreen'
import ChatList from './components/ChatList'
import ChatView from './components/ChatView'
import NewChatModal from './components/NewChatModal'
import SettingsPanel from './components/SettingsPanel'
import AdminPanel from './components/AdminPanel'
import Avatar from './components/Avatar'

export default function App() {
  const { session, profile, loading } = useAuth()
  const [selectedChat, setSelectedChat] = useState<string | null>(null)
  const [showNewChat, setShowNewChat] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showAdmin, setShowAdmin] = useState(false)

  if (loading) return (<div className="min-h-screen flex items-center justify-center bg-tg-bg"><div className="flex flex-col items-center gap-3"><div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-tg-blue to-blue-700 flex items-center justify-center animate-pulse"><MessageCircle className="w-7 h-7 text-white" /></div><p className="text-tg-sub text-sm">در حال بارگذاری…</p></div></div>)
  if (!session || !profile) return <AuthScreen />

  return (
    <div className="h-screen flex bg-tg-bg overflow-hidden">
      <div className="w-16 bg-tg-panel border-l border-tg-border flex flex-col items-center py-4 gap-2">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-tg-blue to-blue-700 flex items-center justify-center mb-2 shadow-lg shadow-tg-blue/20"><MessageCircle className="w-5 h-5 text-white" /></div>
        <div className="flex-1" />
        {profile.is_admin && <button onClick={() => { setShowSettings(false); setShowAdmin(true) }} title="پنل مدیریت" className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${showAdmin ? 'bg-amber-500/20 text-amber-400' : 'text-tg-sub hover:bg-tg-hover hover:text-amber-400'}`}><Settings className="w-5 h-5" /></button>}
        <button onClick={() => setShowSettings(true)} title="تنظیمات" className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${showSettings ? 'bg-tg-active text-white' : 'text-tg-sub hover:bg-tg-hover hover:text-white'}`}><Settings className="w-5 h-5" /></button>
        <button onClick={() => setShowSettings(true)} title="پروفایل" className="w-10 h-10 rounded-full overflow-hidden ring-2 ring-transparent hover:ring-tg-blue/50 transition"><Avatar profile={profile} size={40} /></button>
      </div>
      <div className={`w-full md:w-80 border-l border-tg-border ${selectedChat ? 'hidden md:block' : 'block'}`}><ChatList selectedId={selectedChat} onSelect={setSelectedChat} onNewChat={() => setShowNewChat(true)} /></div>
      <div className={`flex-1 ${selectedChat ? 'block' : 'hidden md:block'}`}>{selectedChat ? <ChatView chatId={selectedChat} onBack={() => setSelectedChat(null)} /> : <div className="h-full flex flex-col items-center justify-center bg-tg-bg"><div className="w-20 h-20 rounded-3xl bg-tg-panel flex items-center justify-center mb-4"><MessageCircle className="w-10 h-10 text-tg-sub" /></div><p className="text-tg-sub text-sm font-medium">یک گفتگو را انتخاب کنید</p><p className="text-tg-sub/60 text-xs mt-1">یا گفتگو جدیدی را شروع کنید</p></div>}</div>
      {showNewChat && <NewChatModal onClose={() => setShowNewChat(false)} onCreated={(id) => { setShowNewChat(false); setSelectedChat(id) }} />}
      {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} onOpenAdmin={() => { setShowSettings(false); setShowAdmin(true) }} />}
      {showAdmin && <AdminPanel onClose={() => setShowAdmin(false)} />}
    </div>
  )
}
