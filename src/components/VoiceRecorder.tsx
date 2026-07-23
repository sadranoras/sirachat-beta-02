import { useEffect, useRef, useState } from 'react'
import { Mic, X, Send } from 'lucide-react'
import { formatDuration } from '../lib/utils'

type Props = { onSend: (blob: Blob, duration: number) => void }

export default function VoiceRecorder({ onSend }: Props) {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [cancelled, setCancelled] = useState(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const durationRef = useRef(0)

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mr = new MediaRecorder(stream)
      mediaRecorderRef.current = mr; chunksRef.current = []
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data) }
      mr.onstop = () => { if (!cancelled && chunksRef.current.length > 0) { const blob = new Blob(chunksRef.current, { type: 'audio/webm' }); onSend(blob, durationRef.current) } stream.getTracks().forEach((t) => t.stop()); setRecording(false); setSeconds(0); setCancelled(false); if (timerRef.current) clearInterval(timerRef.current) }
      mr.start(); setRecording(true); setSeconds(0); durationRef.current = 0
      timerRef.current = setInterval(() => { setSeconds((s) => s + 1); durationRef.current += 1 }, 1000)
    } catch { alert('دسترسی به میکروفون امکان‌پذیر نیست.') }
  }

  function stop(send: boolean) { if (!send) setCancelled(true); if (timerRef.current) clearInterval(timerRef.current); if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop() }
  useEffect(() => { return () => { if (timerRef.current) clearInterval(timerRef.current); if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop()) } }, [])
  if (!recording) return <button onClick={start} className="p-2.5 text-tg-sub hover:text-tg-blue transition flex-shrink-0" title="پیام صوتی"><Mic className="w-5 h-5" /></button>
  return (<div className="flex-1 flex items-center gap-3 px-3 py-2 bg-tg-bg border border-red-500/30 rounded-full"><button onClick={() => stop(false)} className="text-red-400 hover:text-red-500 transition flex-shrink-0" title="لغو"><X className="w-5 h-5" /></button><div className="flex items-center gap-2 flex-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse-custom" /><span className="text-white text-sm font-mono">{formatDuration(seconds)}</span></div><button onClick={() => stop(true)} className="p-2 bg-tg-blue hover:bg-blue-500 text-white rounded-full transition flex-shrink-0" title="ارسال"><Send className="w-5 h-5" /></button></div>)
}
