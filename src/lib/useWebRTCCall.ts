import { useEffect, useRef, useState, useCallback } from 'react'
import { supabase } from './supabase'

export type CallStatus = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'connected' | 'ended'

export type CallPayload = {
  from: string
  to: string
  type: 'audio' | 'video'
  sdp?: RTCSessionDescriptionInit
  candidate?: RTCIceCandidateInit
  action: 'offer' | 'answer' | 'ice' | 'reject' | 'end'
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
]

const SIGNAL_CHANNEL = 'webrtc-signal'

export function useWebRTCCall(myId: string) {
  const [status, setStatus] = useState<CallStatus>('idle')
  const [remoteProfile, setRemoteProfile] = useState<{ id: string; name: string; avatar: string | null } | null>(null)
  const [callType, setCallType] = useState<'audio' | 'video'>('audio')
  const [error, setError] = useState<string | null>(null)
  const [seconds, setSeconds] = useState(0)

  const pcRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const remoteStreamRef = useRef<MediaStream | null>(null)
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const remoteIdRef = useRef<string | null>(null)
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null)
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)

  // Refs to avoid stale closure issues — setupPeerConnection reads these instead of state
  const callTypeRef = useRef<'audio' | 'video'>('audio')
  const myIdRef = useRef<string>(myId)
  const statusRef = useRef<CallStatus>('idle')

  useEffect(() => { callTypeRef.current = callType }, [callType])
  useEffect(() => { myIdRef.current = myId }, [myId])
  useEffect(() => { statusRef.current = status }, [status])

  function sendSignal(_targetId: string, payload: CallPayload) {
    void _targetId
    channelRef.current?.send({ type: 'broadcast', event: 'signal', payload })
  }

  function setupPeerConnection() {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
    pcRef.current = pc

    // CRITICAL: attach the remote stream to video elements as soon as a track arrives.
    // We must assign to refs regardless of current status — the video elements are
    // always rendered (hidden when not needed) so the refs are never null.
    pc.ontrack = (event) => {
      const stream = event.streams[0]
      remoteStreamRef.current = stream
      if (callTypeRef.current === 'video') {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream
          remoteVideoRef.current.play().catch(() => {})
        }
      } else {
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = stream
          remoteAudioRef.current.play().catch(() => {})
        }
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && remoteIdRef.current) {
        sendSignal(remoteIdRef.current, {
          from: myIdRef.current, to: remoteIdRef.current,
          type: callTypeRef.current, candidate: event.candidate.toJSON(), action: 'ice',
        })
      }
    }

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState
      if (state === 'connected') { setStatus('connected'); startTimer() }
      else if (state === 'disconnected' || state === 'failed' || state === 'closed') {
        if (statusRef.current === 'connected') endCall()
      }
    }
    return pc
  }

  function startTimer() {
    setSeconds(0)
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
  }
  function stopTimer() { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null } }

  function cleanup() {
    stopTimer()
    if (pcRef.current) { pcRef.current.close(); pcRef.current = null }
    if (localStreamRef.current) { localStreamRef.current.getTracks().forEach((t) => t.stop()); localStreamRef.current = null }
    if (localVideoRef.current) localVideoRef.current.srcObject = null
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null
    remoteStreamRef.current = null
    remoteIdRef.current = null
    pendingCandidatesRef.current = []
    pendingOfferRef.current = null
    setStatus('idle')
    setRemoteProfile(null)
    setSeconds(0)
  }

  const startCall = useCallback(async (targetId: string, targetName: string, targetAvatar: string | null, type: 'audio' | 'video') => {
    if (!myIdRef.current) return
    setError(null)
    setCallType(type)
    callTypeRef.current = type
    setRemoteProfile({ id: targetId, name: targetName, avatar: targetAvatar })
    remoteIdRef.current = targetId
    setStatus('outgoing')
    statusRef.current = 'outgoing'
    try {
      const stream = await navigator.mediaDevices.getUserMedia(type === 'video' ? { video: true, audio: true } : { audio: true })
      localStreamRef.current = stream
      if (type === 'video' && localVideoRef.current) {
        localVideoRef.current.srcObject = stream
        localVideoRef.current.play().catch(() => {})
      }
      const pc = setupPeerConnection()
      stream.getTracks().forEach((track) => pc.addTrack(track, stream))
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      sendSignal(targetId, { from: myIdRef.current, to: targetId, type, sdp: offer, action: 'offer' })
    } catch (e) {
      console.error('startCall error', e)
      setError('دسترسی به دوربین/میکروفون امکان‌پذیر نیست')
      setStatus('idle')
      cleanup()
    }
  }, [])

  const acceptCall = useCallback(async () => {
    setStatus('connecting')
    statusRef.current = 'connecting'
    try {
      const type = callTypeRef.current
      const stream = await navigator.mediaDevices.getUserMedia(type === 'video' ? { video: true, audio: true } : { audio: true })
      localStreamRef.current = stream
      if (type === 'video' && localVideoRef.current) {
        localVideoRef.current.srcObject = stream
        localVideoRef.current.play().catch(() => {})
      }
      const pc = setupPeerConnection()
      stream.getTracks().forEach((track) => pc.addTrack(track, stream))
      if (pendingOfferRef.current) {
        await pc.setRemoteDescription(pendingOfferRef.current)
        pendingOfferRef.current = null
      }
      for (const candidate of pendingCandidatesRef.current) {
        try { await pc.addIceCandidate(candidate) } catch (e) { console.error('addIceCandidate error', e) }
      }
      pendingCandidatesRef.current = []
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      if (remoteIdRef.current) sendSignal(remoteIdRef.current, { from: myIdRef.current, to: remoteIdRef.current, type, sdp: answer, action: 'answer' })
    } catch (e) {
      console.error('acceptCall error', e)
      setError('دسترسی به دوربین/میکروفون امکان‌پذیر نیست')
      cleanup()
    }
  }, [])

  const rejectCall = useCallback(() => {
    if (remoteIdRef.current) sendSignal(remoteIdRef.current, { from: myIdRef.current, to: remoteIdRef.current, type: callTypeRef.current, action: 'reject' })
    cleanup()
  }, [])

  const endCall = useCallback(() => {
    if (remoteIdRef.current) sendSignal(remoteIdRef.current, { from: myIdRef.current, to: remoteIdRef.current, type: callTypeRef.current, action: 'end' })
    cleanup()
  }, [])

  useEffect(() => {
    if (!myId) return
    const channel = supabase.channel(SIGNAL_CHANNEL)
    channelRef.current = channel
    channel.on('broadcast', { event: 'signal' }, (msg) => {
      const payload = msg.payload as CallPayload
      if (payload.to !== myIdRef.current) return
      if (payload.from === myIdRef.current) return
      switch (payload.action) {
        case 'offer': {
          if (statusRef.current !== 'idle') return
          setCallType(payload.type)
          callTypeRef.current = payload.type
          remoteIdRef.current = payload.from
          setStatus('incoming')
          statusRef.current = 'incoming'
          pendingCandidatesRef.current = []
          pendingOfferRef.current = payload.sdp ?? null
          ;(async () => {
            const { data } = await supabase.from('profiles').select('display_name, username, avatar_url').eq('id', payload.from).maybeSingle()
            if (data) {
              const d = data as { display_name: string | null; username: string; avatar_url: string | null }
              setRemoteProfile({ id: payload.from, name: d.display_name ?? d.username, avatar: d.avatar_url })
            }
          })()
          break
        }
        case 'answer': {
          if (pcRef.current && payload.sdp) pcRef.current.setRemoteDescription(payload.sdp).catch((e) => console.error('setRemoteDescription error', e))
          break
        }
        case 'ice': {
          if (pcRef.current && pcRef.current.remoteDescription) pcRef.current.addIceCandidate(payload.candidate!).catch((e) => console.error('addIceCandidate error', e))
          else pendingCandidatesRef.current.push(payload.candidate!)
          break
        }
        case 'reject':
        case 'end': {
          cleanup()
          break
        }
      }
    })
    channel.subscribe()
    return () => { channel.unsubscribe(); channelRef.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId])

  return { status, remoteProfile, callType, error, seconds, startCall, acceptCall, rejectCall, endCall, localVideoRef, remoteVideoRef, remoteAudioRef }
}
