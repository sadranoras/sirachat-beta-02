import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export const supabase = createClient(url, anon, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

export type Profile = {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  bio: string | null
  is_admin: boolean
  last_seen: string | null
  created_at: string
}

export type Chat = {
  id: string
  type: 'direct' | 'group' | 'channel'
  title: string | null
  avatar_url: string | null
  description: string | null
  created_by: string
  created_at: string
}

export type MessageType = 'text' | 'image' | 'file' | 'voice' | 'call'

export type Reaction = {
  message_id: string
  user_id: string
  emoji: string
  created_at: string
}

export type Message = {
  id: string
  chat_id: string
  sender_id: string
  content: string
  message_type: MessageType
  file_url: string | null
  file_name: string | null
  file_size: number | null
  duration: number | null
  is_edited: boolean
  is_pinned: boolean
  reply_to: string | null
  read_at: string | null
  created_at: string
  reactions?: Reaction[]
}
