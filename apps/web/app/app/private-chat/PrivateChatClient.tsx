"use client";

import Link from "next/link";
import { ArrowLeft, MessageCircle, Plus, Search, Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  PrivateChatPeer,
  PrivateConversationSummary,
  PrivateMessageSummary,
} from "@liveboard/shared";
import {
  PRIVATE_MESSAGE_MAX_LENGTH,
  mergePrivateMessages,
} from "@liveboard/shared/private-chat";
import {
  apiResourceUrl,
  getMe,
  getPrivateMessages,
  listPrivateChats,
  readPrivateMessages,
  searchPrivateChatContacts,
  sendPrivateMessage,
} from "@/lib/api";
import { APP_ROUTES, privateChat, userProfile } from "@/lib/routes";
import { formatRelativeTime } from "@/lib/labels";
import { broadcastNotificationsUpdated } from "@/lib/notifications";
import { IdentityName } from "@/components/IdentityName";
import {
  FeedbackNotice,
  useFeedbackNotice,
} from "@/components/system/FeedbackNotice";
import styles from "./private-chat.module.css";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { Textarea } from "@/components/ui/textarea";

const POLL_INTERVAL = 8000;

function Avatar({ peer }: { peer: PrivateChatPeer }) {
  return (
    <span className={styles.avatar} aria-hidden="true">
      {peer.avatarUrl ? (
        <img src={apiResourceUrl(peer.avatarUrl)} alt="" />
      ) : (
        peer.displayName.trim().slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

export function PrivateChatClient({ peerId }: { peerId?: string }) {
  const [me, setMe] = useState<string | null>(null);
  const [conversations, setConversations] = useState<
    PrivateConversationSummary[]
  >([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<PrivateChatPeer[] | null>(null);
  const [notice, setNotice] = useFeedbackNotice();
  const listRequest = useRef(false);
  const loadedMore = useRef(false);

  const refreshList = useCallback(
    async (initial = false) => {
      if (listRequest.current) return;
      listRequest.current = true;
      try {
        const result = await listPrivateChats();
        setConversations((current) => {
          const first = new Set(
            result.conversations.map((item) => item.peer.id),
          );
          return [
            ...result.conversations,
            ...current.slice(50).filter((item) => !first.has(item.peer.id)),
          ];
        });
        if (!loadedMore.current) setCursor(result.nextCursor);
      } catch (error) {
        if (initial)
          setNotice(error instanceof Error ? error.message : "无法加载会话");
      } finally {
        listRequest.current = false;
        setLoading(false);
      }
    },
    [setNotice],
  );

  useEffect(() => {
    void getMe()
      .then((result) => setMe(result.user.id))
      .catch(() => setNotice("无法获取账号信息"));
    void refreshList(true);
    const refresh = () => {
      if (document.visibilityState === "visible") void refreshList();
    };
    const interval = window.setInterval(refresh, POLL_INTERVAL);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshList, setNotice]);

  useEffect(() => {
    if (!searching) return;
    let active = true;
    setContacts(null);
    const timer = window.setTimeout(() => {
      void searchPrivateChatContacts(query)
        .then((result) => {
          if (active) setContacts(result.contacts);
        })
        .catch((error) => {
          if (active)
            setNotice(error instanceof Error ? error.message : "成员搜索失败");
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, searching, setNotice]);

  async function loadMore() {
    if (!cursor || more) return;
    setMore(true);
    try {
      const result = await listPrivateChats(cursor);
      setConversations((current) => {
        const existing = new Set(current.map((item) => item.peer.id));
        return [
          ...current,
          ...result.conversations.filter((item) => !existing.has(item.peer.id)),
        ];
      });
      setCursor(result.nextCursor);
      loadedMore.current = true;
    } catch {
      setNotice("无法加载更多会话");
    } finally {
      setMore(false);
    }
  }

  function toggleSearch() {
    setSearching((current) => !current);
    setQuery("");
  }

  return (
    <section
      className={`${styles.workspace} ${peerId ? styles.withConversation : ""}`}
    >
      <FeedbackNotice notice={notice} tone="error" />
      <aside className={styles.sidebar} aria-label="私聊会话">
        <header className={styles.sidebarHead}>
          <strong>{searching ? "选择成员" : "私聊"}</strong>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className={styles.iconButton}
            onClick={toggleSearch}
            aria-label={searching ? "返回会话" : "新建私聊"}
            title={searching ? "返回会话" : "新建私聊"}
          >
            {searching ? <X /> : <Plus />}
          </Button>
        </header>
        {searching ? (
          <label className={styles.search}>
            <Search aria-hidden="true" />
            <Input
              autoFocus
              aria-label="搜索成员"
              maxLength={120}
              placeholder="搜索姓名或用户名"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        ) : null}
        <div className={styles.conversations}>
          {searching ? (
            contacts === null ? (
              <ChatSkeleton />
            ) : contacts.length ? (
              contacts.map((peer) => (
                <Link
                  key={peer.id}
                  className={styles.contact}
                  href={privateChat(peer.id)}
                >
                  <Avatar peer={peer} />
                  <span className={styles.rowContent}>
                    <IdentityName user={peer} />
                    <small>@{peer.username}</small>
                  </span>
                </Link>
              ))
            ) : (
              <p className={styles.empty}>没有匹配的成员</p>
            )
          ) : loading ? (
            <ChatSkeleton />
          ) : conversations.length ? (
            conversations.map(({ peer, latestMessage, unreadCount }) => (
              <Link
                key={peer.id}
                className={styles.contact}
                href={privateChat(peer.id)}
                aria-current={peerId === peer.id ? "page" : undefined}
              >
                <Avatar peer={peer} />
                <span className={styles.rowContent}>
                  <span className={styles.rowTitle}>
                    <IdentityName user={peer} />
                    <time dateTime={latestMessage.createdAt}>
                      {formatRelativeTime(latestMessage.createdAt)}
                    </time>
                  </span>
                  <span className={styles.preview}>
                    {latestMessage.senderId === me ? "你：" : ""}
                    {latestMessage.content}
                  </span>
                </span>
                {unreadCount > 0 ? (
                  <span
                    aria-label={`${unreadCount} 条未读`}
                    className={styles.unread}
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </Link>
            ))
          ) : (
            <div className={styles.empty}>
              暂无私聊
              <Button
                variant="ghost"
                size="sm"
                className={styles.textButton}
                type="button"
                onClick={toggleSearch}
              >
                选择成员开始私聊
              </Button>
            </div>
          )}
          {!searching && cursor ? (
            <Button
              variant="ghost"
              size="sm"
              className={styles.textButton}
              disabled={more}
              type="button"
              onClick={() => void loadMore()}
            >
              {more ? "加载中…" : "更多会话"}
            </Button>
          ) : null}
        </div>
      </aside>
      {peerId ? (
        <ConversationPane
          key={peerId}
          peerId={peerId}
          me={me}
          onChanged={refreshList}
        />
      ) : (
        <div className={styles.placeholder}>
          <MessageCircle aria-hidden="true" />
          <span>选择会话或发起私聊</span>
        </div>
      )}
    </section>
  );
}

function ChatSkeleton() {
  return (
    <div className={styles.skeleton} aria-label="正在加载">
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} />
      ))}
    </div>
  );
}

function ConversationPane({
  peerId,
  me,
  onChanged,
}: {
  peerId: string;
  me: string | null;
  onChanged: () => Promise<void>;
}) {
  const [peer, setPeer] = useState<PrivateChatPeer | null>(null);
  const [messages, setMessages] = useState<PrivateMessageSummary[]>([]);
  const hasOlder = (messages[0]?.sequence ?? 1) > 1;
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  useDocumentTitle(peer ? peer.displayName + " · 私聊" : null);
  const [draft, setDraft] = useState("");
  const draftKey = me ? "liveboard:chat:" + JSON.stringify([me, peerId]) : null;
  useEffect(() => {
    if (!draftKey) return;
    try {
      setDraft(sessionStorage.getItem(draftKey) ?? "");
    } catch {
      /* session storage may be disabled */
    }
  }, [draftKey]);
  function updateDraft(value: string) {
    setDraft(value);
    if (!draftKey) return;
    try {
      if (value) sessionStorage.setItem(draftKey, value);
      else sessionStorage.removeItem(draftKey);
    } catch {
      /* keep in memory */
    }
  }
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useFeedbackNotice();
  const scroll = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);
  const readThrough = useRef(0);
  const shouldScroll = useRef(true);
  const olderHeight = useRef<number | null>(null);
  const pending = useRef<{ content: string; clientId: string } | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    let active = true;
    let fetching = false;
    async function refresh() {
      if (fetching || document.visibilityState !== "visible") return;
      fetching = true;
      try {
        const page = await getPrivateMessages(peerId);
        if (!active) return;
        setPeer(page.peer);
        const node = scroll.current;
        shouldScroll.current =
          !loaded.current ||
          !node ||
          node.scrollHeight - node.scrollTop - node.clientHeight < 100;
        loaded.current = true;
        setMessages((current) => mergePrivateMessages(current, page.messages));
        const last = page.messages.at(-1);
        if (
          last &&
          last.sequence > readThrough.current &&
          document.visibilityState === "visible"
        ) {
          const result = await readPrivateMessages(peerId, last.sequence);
          readThrough.current = last.sequence;
          if (active && result.updatedCount) {
            broadcastNotificationsUpdated("page");
            void onChanged();
          }
        }
      } catch (error) {
        if (active && !loaded.current)
          setNotice(error instanceof Error ? error.message : "无法加载私聊");
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    }
    void refresh();
    const interval = window.setInterval(() => void refresh(), POLL_INTERVAL);
    const onVisible = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [onChanged, peerId, setNotice]);

  useEffect(() => {
    const node = scroll.current;
    if (!node) return;
    if (olderHeight.current !== null) {
      node.scrollTop += node.scrollHeight - olderHeight.current;
      olderHeight.current = null;
    } else if (shouldScroll.current) node.scrollTop = node.scrollHeight;
  }, [messages]);

  async function loadOlder() {
    const first = messages[0];
    if (!first || more) return;
    setMore(true);
    try {
      const page = await getPrivateMessages(peerId, first.sequence);
      olderHeight.current = scroll.current?.scrollHeight ?? null;
      setMessages((current) => mergePrivateMessages(current, page.messages));
    } catch {
      setNotice("无法加载历史消息");
    } finally {
      setMore(false);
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
        peerId,
        content,
        pending.current.clientId,
      );
      pending.current = null;
      shouldScroll.current = true;
      setMessages((current) => mergePrivateMessages(current, [result.message]));
      updateDraft("");
      void onChanged();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "发送失败，请重试");
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <div className={styles.chat}>
      <FeedbackNotice notice={notice} tone="error" />
      <header className={styles.chatHead}>
        <ButtonLink
          variant="ghost"
          size="icon"
          className={styles.back}
          render={
            <Link href={APP_ROUTES.privateChat} aria-label="返回私聊列表" />
          }
        >
          <ArrowLeft size={18} />
        </ButtonLink>
        {peer ? (
          <Link className={styles.peerName} href={userProfile(peer.id)}>
            <Avatar peer={peer} />
            <IdentityName user={peer} />
          </Link>
        ) : (
          <strong>私聊</strong>
        )}
      </header>
      <div
        className={styles.transcript}
        ref={scroll}
        role="log"
        aria-label="私聊消息"
        aria-live="polite"
      >
        {loading || !me ? (
          <ChatSkeleton />
        ) : peer ? (
          <>
            {hasOlder ? (
              <Button
                variant="ghost"
                size="sm"
                className={styles.textButton}
                type="button"
                disabled={more}
                onClick={() => void loadOlder()}
              >
                {more ? "加载中…" : "查看历史消息"}
              </Button>
            ) : null}
            {messages.length ? (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`${styles.message} ${message.senderId === me ? styles.mine : ""}`}
                >
                  <div className={styles.messageBody}>{message.content}</div>
                  <time dateTime={message.createdAt}>
                    {new Date(message.createdAt).toLocaleString("zh-CN", {
                      month: "numeric",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {message.senderId === me && message.readAt ? " · 已读" : ""}
                  </time>
                </div>
              ))
            ) : (
              <p className={styles.empty}>发送第一条消息</p>
            )}
          </>
        ) : (
          <p className={styles.empty}>会话暂不可用</p>
        )}
      </div>
      {peer ? (
        peer.status === "active" ? (
          <form
            className={styles.composer}
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <Textarea
              aria-label="输入私聊消息"
              placeholder="输入消息"
              rows={2}
              maxLength={PRIVATE_MESSAGE_MAX_LENGTH}
              value={draft}
              disabled={sending}
              onChange={(event) => updateDraft(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <div className={styles.composerActions}>
              <span>
                {draft.length}/{PRIVATE_MESSAGE_MAX_LENGTH}
              </span>
              <Button
                aria-label="发送消息"
                className={styles.send}
                disabled={sending || !draft.trim()}
                type="submit"
              >
                <Send size={15} aria-hidden="true" />
                {sending ? "发送中" : "发送"}
              </Button>
            </div>
          </form>
        ) : (
          <p className={styles.unavailable}>该成员当前不可用</p>
        )
      ) : null}
    </div>
  );
}
