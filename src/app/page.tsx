"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AdvancedSearchPanel from "@/components/AdvancedSearchPanel";
import ChatSidebar from "@/components/ChatSidebar";
import ChatWindow from "@/components/ChatWindow";
import LeftNavRail, { type NavTab } from "@/components/LeftNavRail";
import MessageInput from "@/components/MessageInput";
import ProfilePanel from "@/components/ProfilePanel";
import SettingsPanel from "@/components/SettingsPanel";
import { getAttachmentName, isImageUrl } from "@/lib/attachments";
import {
  playMessageSound,
  showBrowserNotification,
} from "@/lib/notifications";
import {
  getSupabaseClient,
  isSupabaseConfigured,
  type ChatTarget,
  type Group,
  type Message,
  type Profile,
} from "@/lib/supabase";

export default function HomePage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [activeTab, setActiveTab] = useState<NavTab>("chats");
  const [selectedTarget, setSelectedTarget] = useState<ChatTarget | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [lastMessages, setLastMessages] = useState<Record<string, Message>>({});
  const [typingKeys, setTypingKeys] = useState<Set<string>>(new Set());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("office-chat-theme");
      if (saved === "light" || saved === "dark") return saved;
    }
    return "dark";
  });
  const [loading, setLoading] = useState(configured);

  const selectedTargetRef = useRef<ChatTarget | null>(null);
  const soundEnabledRef = useRef(true);
  const usersRef = useRef<Profile[]>([]);
  const typingTimeoutsRef = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {}
  );
  const broadcastChannelRef = useRef<ReturnType<
    ReturnType<typeof getSupabaseClient>["channel"]
  > | null>(null);

  useEffect(() => {
    selectedTargetRef.current = selectedTarget;
  }, [selectedTarget]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);

  useEffect(() => {
    document.title =
      totalUnread > 0 ? `(${totalUnread}) Office Chat` : "Office Chat";
  }, [totalUnread]);

  const handleSelectTarget = useCallback((target: ChatTarget) => {
    setSelectedTarget(target);
    setReplyTo(null);
    setActiveTab("chats");
    const key = target.type === "group" ? target.group.id : target.user.id;
    setUnreadCounts((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const handleTyping = useCallback(() => {
    const channel = broadcastChannelRef.current;
    const active = selectedTargetRef.current;
    if (!channel || !currentUser || !active) return;
    if (active.type === "user" && active.user.id === currentUser.id) return;

    channel.send({
      type: "broadcast",
      event: "typing",
      payload:
        active.type === "group"
          ? { sender_id: currentUser.id, group_id: active.group.id }
          : { sender_id: currentUser.id, receiver_id: active.user.id },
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
        email: contactValue,
        created_at: new Date().toISOString(),
      };
      setCurrentUser(resolvedCurrent);

      const [{ data: allProfiles }, { data: myGroups }] = await Promise.all([
        supabase
          .from("profiles")
          .select("*")
          .neq("id", authUser.id)
          .order("username", { ascending: true }),
        supabase
          .from("groups")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);

      if (!isMounted) return;
      const otherUsers = (allProfiles as Profile[] | null) ?? [];
      const groupList = (myGroups as Group[] | null) ?? [];
      setUsers(otherUsers);
      setGroups(groupList);

      if (otherUsers[0]) {
        setSelectedTarget({ type: "user", user: otherUsers[0] });
      } else {
        setSelectedTarget({ type: "user", user: resolvedCurrent });
      }

      const { data: recentMsgs } = await supabase
        .from("messages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(150);

      if (!isMounted) return;
      if (recentMsgs) {
        const latestMap: Record<string, Message> = {};
        for (const msg of recentMsgs as Message[]) {
          const key = msg.group_id
            ? msg.group_id
            : msg.sender_id === authUser.id
            ? msg.receiver_id
            : msg.sender_id;
          if (key && key !== authUser.id && !latestMap[key]) {
            latestMap[key] = msg;
          }
        }
        setLastMessages(latestMap);
      }

      setLoading(false);

      // Global message listener
      const globalMsgChannel = supabase
        .channel(`global-messages-${authUser.id}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages" },
          (payload) => {
            const incoming = payload.new as Message;
            const key = incoming.group_id
              ? incoming.group_id
              : incoming.sender_id === authUser.id
              ? incoming.receiver_id
              : incoming.sender_id;

            if (key && key !== authUser.id) {
              setLastMessages((prev) => ({ ...prev, [key]: incoming }));
            }

            if (incoming.sender_id !== authUser.id) {
              if (soundEnabledRef.current) {
                playMessageSound();
              }

              const senderProfile = usersRef.current.find(
                (u) => u.id === incoming.sender_id
              );
              const senderName = senderProfile?.username ?? "New message";
              const preview = incoming.audio_url
                ? "🎤 Voice message"
                : incoming.image_url
                ? isImageUrl(incoming.image_url)
                  ? incoming.content
                    ? `📷 ${incoming.content}`
                    : "📷 Sent an image"
                  : `📎 ${getAttachmentName(incoming.image_url)}`
                : incoming.content ?? "";

              showBrowserNotification(senderName, preview);

              const active = selectedTargetRef.current;
              const activeKey =
                active?.type === "group"
                  ? active.group.id
                  : active?.user.id ?? "";
              const targetKey = incoming.group_id ?? incoming.sender_id;
              const isOpen =
                activeKey === targetKey &&
                document.visibilityState === "visible";

              if (!isOpen && targetKey) {
                setUnreadCounts((prev) => ({
                  ...prev,
                  [targetKey]: (prev[targetKey] ?? 0) + 1,
                }));
              }
            }
          }
        )
        .subscribe();

      // Presence channel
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

      // Typing channel
      const typingChannel = supabase
        .channel("typing-events")
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          if (!payload || payload.sender_id === authUser.id) return;
          if (!payload.group_id && payload.receiver_id !== authUser.id) return;

          const typingKey = (payload.group_id || payload.sender_id) as string;
          setTypingKeys((prev) => new Set(prev).add(typingKey));
          if (typingTimeoutsRef.current[typingKey]) {
            clearTimeout(typingTimeoutsRef.current[typingKey]);
          }
          typingTimeoutsRef.current[typingKey] = setTimeout(() => {
            setTypingKeys((prev) => {
              const next = new Set(prev);
              next.delete(typingKey);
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
        { event: "*", schema: "public", table: "profiles" },
        (payload) => {
          const p = payload.new as Profile;
          if (!p?.id) return;
          setUsers((prev) => {
            const exists = prev.some((u) => u.id === p.id);
            const next = exists
              ? prev.map((u) => (u.id === p.id ? p : u))
              : [...prev, p];
            return next.sort((a, b) => a.username.localeCompare(b.username));
          });
        }
      )
      .subscribe();

    const groupChannel = supabase
      .channel("groups-list")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "groups" },
        (payload) => {
          const grp = payload.new as Group;
          setGroups((prev) =>
            prev.some((g) => g.id === grp.id) ? prev : [grp, ...prev]
          );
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
      supabase.removeChannel(groupChannel);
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
      <main className="min-h-screen flex items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="max-w-lg rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-sm space-y-3">
          <h1 className="text-xl font-bold">Setup Required</h1>
          <p className="text-sm text-slate-300">
            Configure your Supabase project credentials in{" "}
            <code>.env.local</code> and run <code>supabase/schema.sql</code>.
          </p>
        </div>
      </main>
    );
  }

  if (loading || !currentUser) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#0b1120]">
        <p className="text-sm text-slate-400">Loading Office Chat...</p>
      </main>
    );
  }

  const filteredUsers = users.filter((u) => u.id !== currentUser.id);
  const isLight = theme === "light";

  const activeTargetId =
    selectedTarget?.type === "group"
      ? selectedTarget.group.id
      : selectedTarget?.user.id ?? "";

  const replySenderName = replyTo
    ? replyTo.sender_id === currentUser.id
      ? "You"
      : users.find((u) => u.id === replyTo.sender_id)?.username ?? "User"
    : "";

  const isChatListTab =
    activeTab === "chats" ||
    activeTab === "contacts" ||
    activeTab === "groups";
  const showSidebarOnMobile = !selectedTarget || !isChatListTab;

  return (
    <main
      className={`flex h-dvh w-screen flex-col-reverse md:flex-row overflow-hidden ${
        isLight ? "bg-[#F4F8FF]" : "bg-[#071329]"
      }`}
    >
      <div
        className={`${
          selectedTarget && isChatListTab ? "hidden md:flex" : "flex"
        } md:h-full w-full md:w-auto shrink-0`}
      >
        <LeftNavRail
          currentUser={currentUser}
          activeTab={activeTab}
          totalUnread={totalUnread}
          theme={theme}
          onChangeTab={setActiveTab}
          onToggleTheme={handleToggleTheme}
        />
      </div>

      <div
        className={`${
          showSidebarOnMobile ? "flex" : "hidden md:flex"
        } flex-1 md:flex-none min-h-0 overflow-hidden md:h-full`}
      >
        {isChatListTab && (
          <ChatSidebar
            currentUser={currentUser}
            users={filteredUsers}
            groups={groups}
            selectedTarget={selectedTarget}
            filterMode={
              activeTab === "contacts"
                ? "contacts"
                : activeTab === "groups"
                ? "groups"
                : "all"
            }
            onlineUserIds={onlineUserIds}
            unreadCounts={unreadCounts}
            lastMessages={lastMessages}
            theme={theme}
            onSelectTarget={handleSelectTarget}
            onOpenAdvancedSearch={() => setActiveTab("search")}
            onGroupCreated={(grp) =>
              setGroups((prev) =>
                prev.some((g) => g.id === grp.id) ? prev : [grp, ...prev]
              )
            }
          />
        )}

        {activeTab === "search" && (
          <AdvancedSearchPanel
            currentUser={currentUser}
            users={filteredUsers}
            groups={groups}
            theme={theme}
            onSelectTarget={handleSelectTarget}
          />
        )}

        {activeTab === "profile" && (
          <ProfilePanel
            currentUser={currentUser}
            theme={theme}
            onProfileUpdated={setCurrentUser}
          />
        )}

        {activeTab === "settings" && (
          <SettingsPanel
            theme={theme}
            soundEnabled={soundEnabled}
            onToggleTheme={handleToggleTheme}
            onToggleSound={() => setSoundEnabled((p) => !p)}
            onSignOut={handleSignOut}
          />
        )}
      </div>

      <section
        className={`${
          selectedTarget && isChatListTab ? "flex" : "hidden md:flex"
        } flex-1 flex-col h-full min-h-0 min-w-0 overflow-hidden`}
      >
        {selectedTarget ? (
          <>
            <ChatWindow
              currentUser={currentUser}
              target={selectedTarget}
              users={filteredUsers}
              groups={groups}
              isOnline={
                selectedTarget.type === "user" &&
                onlineUserIds.has(selectedTarget.user.id)
              }
              isTyping={typingKeys.has(activeTargetId)}
              theme={theme}
              onReply={(msg) => setReplyTo(msg)}
              onBack={() => setSelectedTarget(null)}
            />
            <MessageInput
              currentUserId={currentUser.id}
              target={selectedTarget}
              replyTo={replyTo}
              replySenderName={replySenderName}
              theme={theme}
              onCancelReply={() => setReplyTo(null)}
              onTyping={handleTyping}
            />
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-center text-slate-400">
            <div>
              <p className="text-lg font-medium">
                Welcome, {currentUser.username}
              </p>
              <p className="mt-1 text-sm">
                Select a chat or group from the left to start messaging.
              </p>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
