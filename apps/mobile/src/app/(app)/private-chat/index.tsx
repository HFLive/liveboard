import { EmptyState, ListRow, TextField } from "@/components/lists";
import { GhostButton, Screen } from "@/components/ui";
import { listPrivateChats, searchPrivateChatContacts } from "@/lib/api";
import { useSession } from "@/lib/session/SessionProvider";
import type {
  PrivateChatPeer,
  PrivateConversationSummary,
} from "@liveboard/shared";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, View } from "react-native";

function name(peer: PrivateChatPeer) {
  const identity = [peer.identityLabel, peer.realName]
    .filter(Boolean)
    .join(" ");
  return identity ? `${peer.displayName} (${identity})` : peer.displayName;
}

export default function PrivateChatList() {
  const { user, notify } = useSession();
  const [conversations, setConversations] = useState<
    PrivateConversationSummary[] | null
  >(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<PrivateChatPeer[] | null>(null);
  const [more, setMore] = useState(false);
  const loadedMore = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let fetching = false;
      async function refresh(initial = false) {
        if (fetching || AppState.currentState !== "active") return;
        fetching = true;
        try {
          const result = await listPrivateChats();
          if (!active) return;
          setConversations((current) => {
            const first = new Set(
              result.conversations.map((item) => item.peer.id),
            );
            return [
              ...result.conversations,
              ...(current ?? [])
                .slice(50)
                .filter((item) => !first.has(item.peer.id)),
            ];
          });
          if (!loadedMore.current) setCursor(result.nextCursor);
        } catch (error) {
          if (active && initial)
            notify(error instanceof Error ? error.message : "无法加载私聊");
        } finally {
          fetching = false;
        }
      }
      if (user) void refresh(true);
      const timer = setInterval(() => void refresh(), 8000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [notify, user]),
  );

  useEffect(() => {
    if (!searching || !user) return;
    let active = true;
    setContacts(null);
    const timer = setTimeout(() => {
      void searchPrivateChatContacts(query)
        .then((result) => {
          if (active) setContacts(result.contacts);
        })
        .catch((error) => {
          if (active)
            notify(error instanceof Error ? error.message : "成员搜索失败");
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [notify, query, searching, user]);

  function open(peer: PrivateChatPeer) {
    router.push({ pathname: "/private-chat/[id]", params: { id: peer.id } });
  }

  async function loadMore() {
    if (!cursor || more) return;
    setMore(true);
    try {
      const result = await listPrivateChats(cursor);
      setConversations((current) => {
        const existing = new Set((current ?? []).map((item) => item.peer.id));
        return [
          ...(current ?? []),
          ...result.conversations.filter((item) => !existing.has(item.peer.id)),
        ];
      });
      setCursor(result.nextCursor);
      loadedMore.current = true;
    } catch {
      notify("无法加载更多会话");
    } finally {
      setMore(false);
    }
  }

  return (
    <Screen>
      <View style={{ alignItems: "flex-end" }}>
        <GhostButton
          label={searching ? "返回会话" : "新建私聊"}
          onPress={() => {
            setQuery("");
            setSearching(!searching);
          }}
        />
      </View>
      {searching ? (
        <>
          <TextField
            label="搜索成员"
            value={query}
            maxLength={120}
            onChangeText={setQuery}
            placeholder="姓名或用户名"
          />
          {contacts === null ? (
            <ActivityIndicator />
          ) : contacts.length ? (
            contacts.map((peer) => (
              <ListRow
                key={peer.id}
                title={name(peer)}
                subtitle={`@${peer.username}`}
                onPress={() => open(peer)}
              />
            ))
          ) : (
            <EmptyState title="没有匹配的成员" />
          )}
        </>
      ) : conversations === null ? (
        <ActivityIndicator />
      ) : conversations.length ? (
        <>
          {conversations.map(({ peer, latestMessage, unreadCount }) => (
            <ListRow
              key={peer.id}
              title={name(peer)}
              subtitle={`${latestMessage.senderId === user?.id ? "你：" : ""}${latestMessage.content.slice(0, 80)}`}
              meta={unreadCount ? `${unreadCount} 条未读` : undefined}
              onPress={() => open(peer)}
            />
          ))}
          {cursor ? (
            <GhostButton
              label={more ? "加载中…" : "更多会话"}
              onPress={() => void loadMore()}
            />
          ) : null}
        </>
      ) : (
        <EmptyState title="暂无私聊" detail="选择成员开始私聊" />
      )}
    </Screen>
  );
}
