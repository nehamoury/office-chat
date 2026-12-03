"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ChatSidebar from "@/components/ChatSidebar";
import ChatWindow from "@/components/ChatWindow";
import MessageInput from "@/components/MessageInput";
import { getAttachmentName, isImageUrl } from "@/lib/attachments";
import {
  playMessageSound,
  showBrowserNotification,
} from "@/lib/notifications";
import {
  getSupabaseClient,
  isSupabaseConfigured,
  type Message,
  type Profile,
} from "@/lib/supabase";

export default function HomePage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [lastMessages, setLastMessages] = useState<Record<string, Message>>({});
  const [typingUserIds, setTypingUserIds] = useState<Set<string>>(new Set());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("office-chat-theme");
      if (saved === "light" || saved === "dark") return saved;
    }
    return "dark";
  });
  const [loading, setLoading] = useState(configured);

  const selectedUserRef = useRef<Profile | null>(null);
  const soundEnabledRef = useRef(true);
  const usersRef = useRef<Profile[]>([]);
  const typingTimeoutsRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const broadcastChannelRef = useRef<ReturnType<
    ReturnType<typeof getSupabaseClient>["channel"]
  > | null>(null);

  useEffect(() => {
    selectedUserRef.current = selectedUser;
  }, [selectedUser]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  useEffect(() => {
    const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);
    document.title =
      totalUnread > 0 ? `(${totalUnread}) Office Chat` : "Office Chat";
  }, [unreadCounts]);

  const handleSelectUser = useCallback((user: Profile) => {
    setSelectedUser(user);
    setUnreadCounts((prev) => {
      if (!prev[user.id]) return prev;
      const next = { ...prev };
      delete next[user.id];
      return next;
    });
  }, []);

  const handleTyping = useCallback(() => {
    const channel = broadcastChannelRef.current;
    const active = selectedUserRef.current;
    if (!channel || !currentUser || !active || active.id === currentUser.id) {
      return;
    }
    channel.send({
      type: "broadcast",
      event: "typing",
      payload: { sender_id: currentUser.id, receiver_id: active.id },
    });
  }, [currentUser]);

  useEffect(() => {
    if (!configured) return;

    const supabase = getSupabaseClient();
    let isMounted = true;
    const cleanupFns: Array<() => void> = [];

    async function init() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        router.replace("/login");
        return;
      }

      const authUser = session.user;
      const fallbackName =
        (authUser.user_metadata?.username as string | undefined) ||
        (authUser.user_metadata?.contact as string | undefined) ||
        authUser.email?.split("@")[0] ||
        "User";

      const contactValue =
        (authUser.user_metadata?.contact as string | undefined) ||
        authUser.email ||
        null;

      const { data: myProfile } = await supabase
        .from("profiles")
        .upsert({
          id: authUser.id,
          username: fallbackName,
          email: contactValue,
        })
        .select()
        .single();

      if (!isMounted) return;
      const resolvedCurrent: Profile = (myProfile as Profile | null) ?? {
        id: authUser.id,
        username: fallbackName,
        email: authUser.email ?? null,
        created_at: new Date().toISOString(),
      };
      setCurrentUser(resolvedCurrent);

      const { data: allProfiles } = await supabase
        .from("profiles")
        .select("*")
        .neq("id", authUser.id)
        .order("username", { ascending: true });

      if (!isMounted) return;
      const otherUsers = (allProfiles as Profile[] | null) ?? [];
      setUsers(otherUsers);
      setSelectedUser(otherUsers[0] ?? resolvedCurrent);

      // Load recent messages to populate sidebar previews
      const { data: recentMsgs } = await supabase
        .from("messages")
        .select("*")
        .or(`sender_id.eq.${authUser.id},receiver_id.eq.${authUser.id}`)
        .order("created_at", { ascending: false })
        .limit(100);

      if (!isMounted) return;
      if (recentMsgs) {
        const latestMap: Record<string, Message> = {};
        for (const msg of recentMsgs as Message[]) {
          const otherId =
            msg.sender_id === authUser.id ? msg.receiver_id : msg.sender_id;
          if (otherId !== authUser.id && !latestMap[otherId]) {
            latestMap[otherId] = msg;
          }
        }
        setLastMessages(latestMap);
      }

      setLoading(false);

      // Global message listener for sound, unread badges & previews
      const globalMsgChannel = supabase
        .channel(`global-messages-${authUser.id}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages" },
          (payload) => {
            const incoming = payload.new as Message;
            const involvesMe =
              incoming.sender_id === authUser.id ||
              incoming.receiver_id === authUser.id;
            if (!involvesMe) return;

            const otherId =
              incoming.sender_id === authUser.id
                ? incoming.receiver_id
                : incoming.sender_id;

            if (otherId !== authUser.id) {
              setLastMessages((prev) => ({ ...prev, [otherId]: incoming }));
            }

            const isFromOther = incoming.sender_id !== authUser.id;
            if (isFromOther) {
              if (soundEnabledRef.current) {
                playMessageSound();
              }

              const senderProfile = usersRef.current.find(
                (u) => u.id === incoming.sender_id
              );
              const senderName = senderProfile?.username ?? "New message";
              const preview = incoming.image_url
                ? isImageUrl(incoming.image_url)
                  ? incoming.content
                    ? `📷 ${incoming.content}`
                    : "📷 Sent an image"
                  : `📎 ${getAttachmentName(incoming.image_url)}`
                : incoming.content ?? "";

              showBrowserNotification(senderName, preview);

              const isChatOpen =
                selectedUserRef.current?.id === incoming.sender_id &&
                document.visibilityState === "visible";

              if (!isChatOpen) {
                setUnreadCounts((prev) => ({
                  ...prev,
                  [incoming.sender_id]: (prev[incoming.sender_id] ?? 0) + 1,
                }));
              }
            }
          }
        )
        .subscribe();

      // Presence channel for Online status
      const presenceChannel = supabase.channel("online-users", {
        config: { presence: { key: authUser.id } },
      });

      presenceChannel
        .on("presence", { event: "sync" }, () => {
          const state = presenceChannel.presenceState();
          setOnlineUserIds(new Set(Object.keys(state)));
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            await presenceChannel.track({
              user_id: authUser.id,
              online_at: new Date().toISOString(),
            });
          }
        });

      // Broadcast channel for Typing indicator
      const typingChannel = supabase
        .channel("typing-events")
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          if (!payload || payload.receiver_id !== authUser.id) return;
          const senderId = payload.sender_id as string;

          setTypingUserIds((prev) => new Set(prev).add(senderId));
          if (typingTimeoutsRef.current[senderId]) {
            clearTimeout(typingTimeoutsRef.current[senderId]);
          }
          typingTimeoutsRef.current[senderId] = setTimeout(() => {
            setTypingUserIds((prev) => {
              const next = new Set(prev);
              next.delete(senderId);
              return next;
            });
          }, 2500);
        })
        .subscribe();

      broadcastChannelRef.current = typingChannel;

      cleanupFns.push(() => {
        supabase.removeChannel(globalMsgChannel);
        supabase.removeChannel(presenceChannel);
        supabase.removeChannel(typingChannel);
      });
    }

    init();

    const profileChannel = supabase
      .channel("profiles-list")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "profiles" },
        (payload) => {
          const newProfile = payload.new as Profile;
          setUsers((prev) => {
            if (prev.some((u) => u.id === newProfile.id)) return prev;
            return [...prev, newProfile].sort((a, b) =>
              a.username.localeCompare(b.username)
            );
          });
        }
      )
      .subscribe();

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, sess) => {
      if (!sess) {
        router.replace("/login");
      }
    });

    return () => {
      isMounted = false;
      cleanupFns.forEach((fn) => fn());
      supabase.removeChannel(profileChannel);
      authSub.subscription.unsubscribe();
    };
  }, [configured, router]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      if (typeof window !== "undefined") {
        localStorage.setItem("office-chat-theme", next);
      }
      return next;
    });
  }, []);

  async function handleSignOut() {
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (!configured) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-zinc-950 p-6 text-zinc-100">
        <div className="max-w-lg rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-sm space-y-3">
          <h1 className="text-xl font-bold">Setup Required</h1>
          <p className="text-sm text-zinc-300">
            Configure your Supabase project credentials to start using the
            real-time WhatsApp clone:
          </p>
          <ol className="list-decimal list-inside space-y-1.5 text-sm text-zinc-300">
            <li>
              Run <code>supabase/schema.sql</code> in your Supabase SQL Editor.
            </li>
            <li>
              Copy <code>.env.local.example</code> to <code>.env.local</code>{" "}
              and fill in <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
            </li>
            <li>Restart the dev server or redeploy on Vercel.</li>
          </ol>
        </div>
      </main>
    );
  }

  if (loading || !currentUser) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#0b141a]">
        <p className="text-sm text-zinc-400">Loading chat...</p>
      </main>
    );
  }

  const filteredUsers = users.filter((u) => u.id !== currentUser.id);

  const isLight = theme === "light";

  return (
    <main
      className={`flex h-screen w-screen overflow-hidden ${
        isLight ? "bg-[#efeae2]" : "bg-[#0b141a]"
      }`}
    >
      <div
        className={`${
          selectedUser ? "hidden md:flex" : "flex"
        } h-full w-full md:w-auto`}
      >
        <ChatSidebar
          currentUser={currentUser}
          users={filteredUsers}
          selectedUser={selectedUser}
          onlineUserIds={onlineUserIds}
          unreadCounts={unreadCounts}
          lastMessages={lastMessages}
          soundEnabled={soundEnabled}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onToggleSound={() => setSoundEnabled((prev) => !prev)}
          onSelectUser={handleSelectUser}
          onSignOut={handleSignOut}
        />
      </div>

      <section
        className={`${
          selectedUser ? "flex" : "hidden md:flex"
        } flex-1 flex-col h-full min-w-0`}
      >
        {selectedUser ? (
          <>
            <ChatWindow
              currentUser={currentUser}
              selectedUser={selectedUser}
              isOnline={onlineUserIds.has(selectedUser.id)}
              isTyping={typingUserIds.has(selectedUser.id)}
              theme={theme}
              onBack={() => setSelectedUser(null)}
            />
            <MessageInput
              currentUserId={currentUser.id}
              receiverId={selectedUser.id}
              theme={theme}
              onTyping={handleTyping}
            />
          </>
        ) : (
          <div
            className={`flex flex-1 items-center justify-center p-6 text-center ${
              isLight ? "text-zinc-600" : "text-zinc-400"
            }`}
          >
            <div>
              <p
                className={`text-lg font-medium ${
                  isLight ? "text-zinc-800" : "text-zinc-200"
                }`}
              >
                Welcome, {currentUser.username}
              </p>
              <p className="mt-1 text-sm">
                Select a user from the left sidebar to start chatting in real
                time.
              </p>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
