import { useState } from 'react'
import { PhoneOff, Mic, MicOff, Volume2, Video, VideoOff, Check, X } from 'lucide-react'
import { colorFor, initials } from '../lib/utils'
import type { CallStatus } from '../lib/useWebRTCCall'

type Props = {
  status: CallStatus; callType: 'audio' | 'video'; remoteProfile: { id: string; name: string; avatar: string | null } | null
  seconds: number; error: string | null; onAccept: () => void; onReject: () => void; onEnd: () => void
  localVideoRef: React.RefObject<HTMLVideoElement>; remoteVideoRef: React.RefObject<HTMLVideoElement>; remoteAudioRef: React.RefObject<HTMLAudioElement>
}

export default function CallModal({ status, callType, remoteProfile, seconds, error, onAccept, onReject, onEnd, localVideoRef, remoteVideoRef, remoteAudioRef }: Props) {
  const [muted, setMuted] = useState(false)
  const [videoOff, setVideoOff] = useState(false)
  const [speakerOn, setSpeakerOn] = useState(true)
  const name = remoteProfile?.name ?? 'ناشناس'
  const statusText = status === 'outgoing' ? 'در حال تماس…' : status === 'incoming' ? 'تماس ورودی' : status === 'connecting' ? 'در حال اتصال…' : status === 'connected' ? formatTime(seconds) : 'تماس پایان یافت'

  function toggleMute() {
    setMuted(!muted)
    const stream = localVideoRef.current?.srcObject as MediaStream | null
    if (stream) stream.getAudioTracks().forEach((t) => (t.enabled = muted))
  }
  function toggleVideo() {
    setVideoOff(!videoOff)
    const stream = localVideoRef.current?.srcObject as MediaStream | null
    if (stream) stream.getVideoTracks().forEach((t) => (t.enabled = videoOff))
  }
  if (status === 'idle') return null

  const isVideoCall = callType === 'video'
  const showRemoteVideo = isVideoCall && (status === 'connected' || status === 'connecting')

  return (
    <div className="fixed inset-0 z-[70] flex flex-col items-center justify-between bg-gradient-to-b from-tg-bg via-tg-panel to-black p-6 animate-fadeIn">
      {/* Audio element always in DOM — ontrack assigns stream immediately */}
      <audio ref={remoteAudioRef} autoPlay className="hidden" />

      {/* Remote video: always rendered so the ref is never null when ontrack fires */}
      {isVideoCall && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`absolute inset-0 w-full h-full object-cover bg-black transition-opacity ${showRemoteVideo ? 'opacity-100' : 'opacity-0'}`}
        />
      )}

      <div className={`flex flex-col items-center mt-8 z-10 ${showRemoteVideo ? 'bg-black/40 rounded-2xl px-6 py-3' : ''}`}>
        <h2 className="text-white text-2xl font-bold">{name}</h2>
        <p className={`text-sm mt-2 ${status === 'connected' ? 'text-tg-green' : 'text-tg-sub'}`}>{statusText}</p>
        {error && <p className="text-red-400 text-xs mt-1">{error}</p>}
      </div>

      <div className="flex flex-col items-center z-10">
        {showRemoteVideo ? (
          /* Local camera preview (picture-in-picture style) */
          <div className="absolute bottom-24 right-4 w-32 h-44 rounded-2xl overflow-hidden border-2 border-white/20 z-10 bg-black/40">
            <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          </div>
        ) : (
          <div className="relative">
            {(status === 'outgoing' || status === 'connecting') && (
              <>
                <div className="absolute inset-0 rounded-full bg-tg-blue/20 ripple-ring" />
                <div className="absolute inset-0 rounded-full bg-tg-blue/10 ripple-ring" style={{ animationDelay: '0.5s' }} />
              </>
            )}
            {remoteProfile?.avatar ? (
              <img src={remoteProfile.avatar} alt={name} className="w-32 h-32 rounded-full object-cover" />
            ) : (
              <div style={{ width: 128, height: 128, borderRadius: '50%', background: colorFor(name), display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 700, fontSize: 48 }}>{initials(name)}</div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 mb-8 z-10">
        {status === 'incoming' ? (
          <>
            <button onClick={onReject} className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition shadow-lg shadow-red-500/30"><X className="w-7 h-7" /></button>
            <button onClick={onAccept} className="w-16 h-16 rounded-full bg-tg-green hover:bg-green-600 text-white flex items-center justify-center transition shadow-lg shadow-green-500/30"><Check className="w-7 h-7" /></button>
          </>
        ) : (
          <>
            {isVideoCall && (
              <button onClick={toggleVideo} className={`w-14 h-14 rounded-full flex items-center justify-center transition ${videoOff ? 'bg-white text-tg-bg' : 'bg-tg-panel text-white hover:bg-tg-hover'}`}>
                {videoOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
              </button>
            )}
            <button onClick={toggleMute} className={`w-14 h-14 rounded-full flex items-center justify-center transition ${muted ? 'bg-white text-tg-bg' : 'bg-tg-panel text-white hover:bg-tg-hover'}`}>
              {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>
            <button onClick={onEnd} className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition shadow-lg shadow-red-500/30"><PhoneOff className="w-7 h-7" /></button>
            <button onClick={() => setSpeakerOn(!speakerOn)} className={`w-14 h-14 rounded-full flex items-center justify-center transition ${speakerOn ? 'bg-white text-tg-bg' : 'bg-tg-panel text-white hover:bg-tg-hover'}`}>
              <Volume2 className="w-6 h-6" />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}
