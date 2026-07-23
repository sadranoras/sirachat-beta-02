import { useEffect, useRef } from 'react'
import { Reply, Edit2, Trash2, Pin, Copy, Forward } from 'lucide-react'
import type { Message } from '../lib/supabase'

type Props = {
  message: Message
  isOwn: boolean
  x: number
  y: number
  onClose: () => void
  onReply: () => void
  onEdit: () => void
  onDelete: () => void
  onPin: () => void
  onCopy: () => void
  onReact: (emoji: string) => void
}

const EMOJIS = ['👍', '❤️', '🔥', '😂', '😮', '😢', '🙏', '👏']

export default function MessageContextMenu({ message, isOwn, x, y, onClose, onReply, onEdit, onDelete, onPin, onCopy, onReact }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function handleClick(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
    function handleEsc(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleEsc)
    return () => { document.removeEventListener('mousedown', handleClick); document.removeEventListener('keydown', handleEsc) }
  }, [onClose])

  const adjustedX = Math.min(x, window.innerWidth - 220)
  const adjustedY = Math.min(y, window.innerHeight - 400)
  const canEdit = isOwn && message.message_type === 'text'
  const canDelete = isOwn

  return (
    <>
      <div className="fixed inset-0 z-[80]" onClick={onClose} />
      <div ref={ref} className="fixed z-[81] w-48 bg-tg-panel border border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-scaleIn" style={{ left: adjustedX, top: adjustedY }}>
        <div className="flex items-center justify-around px-2 py-2 border-b border-white/5">
          {EMOJIS.map((emoji) => (<button key={emoji} onClick={() => { onReact(emoji); onClose() }} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-tg-hover transition text-lg">{emoji}</button>))}
        </div>
        <div className="py-1">
          <MenuItem icon={<Reply className="w-4 h-4" />} label="پاسخ" onClick={() => { onReply(); onClose() }} />
          {canEdit && <MenuItem icon={<Edit2 className="w-4 h-4" />} label="ویرایش" onClick={() => { onEdit(); onClose() }} />}
          <MenuItem icon={<Pin className="w-4 h-4" />} label={message.is_pinned ? 'برداشتن پین' : 'پین کردن'} onClick={() => { onPin(); onClose() }} />
          {message.message_type === 'text' && <MenuItem icon={<Copy className="w-4 h-4" />} label="کپی متن" onClick={() => { onCopy(); onClose() }} />}
          <MenuItem icon={<Forward className="w-4 h-4" />} label="فوروارد" onClick={() => { onClose() }} />
          {canDelete && <MenuItem icon={<Trash2 className="w-4 h-4" />} label="حذف" danger onClick={() => { onDelete(); onClose() }} />}
        </div>
      </div>
    </>
  )
}

function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return <button onClick={onClick} className={`w-full flex items-center gap-3 px-4 py-2.5 hover:bg-tg-hover transition text-right ${danger ? 'text-red-400' : 'text-white'}`}><span className={danger ? 'text-red-400' : 'text-tg-sub'}>{icon}</span><span className="text-sm font-medium">{label}</span></button>
}
