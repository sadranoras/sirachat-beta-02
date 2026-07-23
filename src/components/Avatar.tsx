import { colorFor, initials } from '../lib/utils'
import type { Profile } from '../lib/supabase'

type Props = { profile?: Profile | null; name?: string | null; src?: string | null; size?: number }

export default function Avatar({ profile, name, src, size = 40 }: Props) {
  const displayName = profile?.display_name ?? profile?.username ?? name
  const avatarSrc = profile?.avatar_url ?? src
  const px = size
  if (avatarSrc) return (<div style={{ width: px, height: px, borderRadius: '50%', overflow: 'hidden', flexShrink: 0 }} className="ring-2 ring-white/5"><img src={avatarSrc} alt={displayName ?? ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>)
  return (<div style={{ width: px, height: px, borderRadius: '50%', background: colorFor(displayName ?? '?'), display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 600, fontSize: px * 0.38, flexShrink: 0 }}>{initials(displayName)}</div>)
}
