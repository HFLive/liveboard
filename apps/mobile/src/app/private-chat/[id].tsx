import { colors } from "@/constants/theme";
import { GhostButton, PrimaryButton, Screen } from "@/components/ui";
import {
  getPrivateMessages,
  readPrivateMessages,
  sendPrivateMessage,
} from "@/lib/api";
import { useSession } from "@/lib/session/SessionProvider";
import {
  PRIVATE_MESSAGE_MAX_LENGTH,
  mergePrivateMessages,
  type PrivateChatPeer,
  type PrivateMessageSummary,
} from "@liveboard/shared";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export default function PrivateConversation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, notify } = useSession();
  const [peer, setPeer] = useState<PrivateChatPeer | null>(null);
  const [messages, setMessages] = useState<PrivateMessageSummary[]>([]);
  const hasOlder = (messages.at(-1)?.sequence ?? 1) > 1;
  const [loading, setLoading] = useState(true);
  const [olderLoading, setOlderLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const readThrough = useRef(0);
  const loaded = useRef(false);
  const pending = useRef<{ content: string; clientId: string } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!id || !user) return;
      let active = true;
      let fetching = false;
      async function refresh() {
        if (fetching || AppState.currentState !== "active") return;
        fetching = true;
        try {
          const page = await getPrivateMessages(id);
          if (!active) return;
          setPeer(page.peer);
          loaded.current = true;
          setMessages((current) =>
            mergePrivateMessages(current, page.messages).reverse(),
          );
          const last = page.messages.at(-1);
          if (
            last &&
            last.sequence > readThrough.current &&
            AppState.currentState === "active"
          ) {
            await readPrivateMessages(id, last.sequence);
            readThrough.current = last.sequence;
          }
        } catch (error) {
          if (active && !loaded.current)
            notify(error instanceof Error ? error.message : "无法加载私聊");
        } finally {
          if (active) setLoading(false);
          fetching = false;
        }
      }
      void refresh();
      const interval = setInterval(() => void refresh(), 8000);
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") void refresh();
      });
      return () => {
        active = false;
        clearInterval(interval);
        subscription.remove();
      };
    }, [id, notify, user]),
  );

  async function loadOlder() {
    const oldest = messages.at(-1);
    if (!oldest || olderLoading || !hasOlder) return;
    setOlderLoading(true);
    try {
      const page = await getPrivateMessages(id, oldest.sequence);
      setMessages((current) =>
        mergePrivateMessages(current, page.messages).reverse(),
      );
    } catch {
      notify("无法加载历史消息");
    } finally {
      setOlderLoading(false);
    }
  }

  async function send() {
    const content = draft.trim();
    if (!content || busy.current || peer?.status !== "active") return;
    busy.current = true;
    setSending(true);
    if (!pending.current || pending.current.content !== content)
      pending.current = {
        content,
        clientId: `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`,
      };
    try {
      const result = await sendPrivateMessage(
        id,
        content,
        pending.current.clientId,
      );
      pending.current = null;
      setMessages((current) =>
        mergePrivateMessages(current, [result.message]).reverse(),
      );
      setDraft("");
    } catch (error) {
      notify(error instanceof Error ? error.message : "发送失败，请重试");
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <Screen safeTop={false} scroll={false} padded={false}>
      <Stack.Screen options={{ title: peer?.displayName ?? "私聊" }} />
      <KeyboardAvoidingView
        style={styles.chat}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {loading ? (
          <ActivityIndicator />
        ) : peer ? (
          <FlatList
            style={{ flex: 1 }}
            contentContainerStyle={styles.transcript}
            inverted
            data={messages}
            keyExtractor={(message) => message.id}
            ListFooterComponent={
              hasOlder ? (
                <GhostButton
                  label={olderLoading ? "加载中…" : "查看历史消息"}
                  onPress={() => void loadOlder()}
                />
              ) : null
            }
            ListEmptyComponent={
              <Text style={styles.empty}>发送第一条消息</Text>
            }
            renderItem={({ item }) => {
              const mine = item.senderId === user?.id;
              return (
                <View style={[styles.message, mine && styles.mine]}>
                  <Text
                    selectable
                    style={[styles.body, mine && styles.mineBody]}
                  >
                    {item.content}
                  </Text>
                  <Text style={styles.time}>
                    {new Date(item.createdAt).toLocaleString()}
                    {mine && item.readAt ? " · 已读" : ""}
                  </Text>
                </View>
              );
            }}
          />
        ) : (
          <Text style={styles.empty}>会话暂不可用</Text>
        )}
        {peer?.status === "active" ? (
          <View style={styles.composer}>
            <TextInput
              style={styles.input}
              multiline
              placeholder="输入消息"
              placeholderTextColor={colors.muted}
              maxLength={PRIVATE_MESSAGE_MAX_LENGTH}
              value={draft}
              onChangeText={setDraft}
              editable={!sending}
              accessibilityLabel="输入私聊消息"
            />
            <PrimaryButton
              label="发送"
              disabled={!draft.trim()}
              loading={sending}
              onPress={() => void send()}
            />
          </View>
        ) : peer ? (
          <Text style={styles.empty}>该成员当前不可用</Text>
        ) : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chat: { flex: 1 },
  transcript: { padding: 14, gap: 12 },
  message: { maxWidth: "86%", alignSelf: "flex-start", gap: 4 },
  mine: { alignSelf: "flex-end", alignItems: "flex-end" },
  body: {
    backgroundColor: colors.fillSubtle,
    color: colors.text,
    borderRadius: 10,
    padding: 10,
    fontSize: 15,
    lineHeight: 22,
  },
  mineBody: { backgroundColor: colors.fillActive },
  time: { fontSize: 10, color: colors.muted },
  empty: { padding: 20, textAlign: "center", color: colors.muted },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    padding: 12,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 140,
    borderRadius: 10,
    backgroundColor: colors.fillSubtle,
    color: colors.text,
    fontSize: 16,
    padding: 10,
  },
});
