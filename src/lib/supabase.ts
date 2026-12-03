import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface Profile {
  id: string;
  username: string;
  email: string | null;
  bio?: string | null;
  avatar_color?: string | null;
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  created_by: string | null;
  created_at: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string | null;
  group_id?: string | null;
  content: string | null;
  image_url: string | null;
  audio_url?: string | null;
  reply_to_id?: string | null;
  is_edited?: boolean;
  is_deleted?: boolean;
  is_pinned?: boolean;
  is_read?: boolean;
  reactions?: Record<string, string[]>;
  created_at: string;
}

export type ChatTarget =
  | { type: "user"; user: Profile }
  | { type: "group"; group: Group };

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export function isSupabaseConfigured(): boolean {
  return (
    Boolean(supabaseUrl) &&
    Boolean(supabaseAnonKey) &&
    !supabaseUrl.includes("your-project-id")
  );
}

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!client) {
    client = createClient(
      supabaseUrl || "https://placeholder.supabase.co",
      supabaseAnonKey || "placeholder-anon-key"
    );
  }
  return client;
}
