"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MessageSquare, Plus, Search } from "lucide-react";
import type {
  ForumCategorySummary,
  ForumThreadSummary,
} from "@liveboard/shared";
import { listForumOverview } from "@/lib/api";
import { formatRelativeTime } from "@/lib/labels";
import { forumCompose, forumThread } from "@/lib/routes";
import { useContentOpenMode } from "@/components/app-shell/UserPreferencesProvider";
import { SortIconSelect } from "@/components/SortIconSelect";
import { UserProfileLink } from "@/components/UserProfileLink";
import { ForumUserAvatar } from "./ForumUserAvatar";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button, ButtonLink } from "@/components/ui/button";

type CategoryFilter = "all" | string;
type SortMode = "activity" | "newest" | "replies";

const SORT_OPTIONS = [
  { value: "activity", label: "最近活跃" },
  { value: "newest", label: "最新发布" },
  { value: "replies", label: "回复最多" },
] as const;

export function ForumClient() {
  const router = useRouter();
  const openContentInCurrentTab = useContentOpenMode();
  const [categories, setCategories] = useState<ForumCategorySummary[]>([]);
  const [threads, setThreads] = useState<ForumThreadSummary[]>([]);
  const [activeCategoryId, setActiveCategoryId] =
    useState<CategoryFilter>("all");
  const [sortMode, setSortMode] = useState<SortMode>("activity");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    listForumOverview()
      .then((result) => {
        if (!mounted) return;
        setCategories(result.categories);
        setThreads(result.threads);
      })
      .catch((caught) => {
        if (mounted) {
          setError(caught instanceof Error ? caught.message : "加载论坛失败");
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const filteredThreads = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return threads
      .filter((thread) => {
        const matchesCategory =
          activeCategoryId === "all" || thread.categoryId === activeCategoryId;
        const matchesQuery = normalizedQuery
          ? thread.title.toLowerCase().includes(normalizedQuery) ||
            thread.excerpt.toLowerCase().includes(normalizedQuery) ||
            thread.author.displayName.toLowerCase().includes(normalizedQuery) ||
            thread.author.username.toLowerCase().includes(normalizedQuery)
          : true;
        return matchesCategory && matchesQuery;
      })
      .sort((left, right) => {
        if (sortMode === "replies") {
          return right.postCount - left.postCount;
        }
        const leftTime = new Date(
          sortMode === "newest" ? left.createdAt : left.lastActivityAt,
        ).getTime();
        const rightTime = new Date(
          sortMode === "newest" ? right.createdAt : right.lastActivityAt,
        ).getTime();
        return rightTime - leftTime;
      });
  }, [activeCategoryId, query, sortMode, threads]);

  const hasFilters = Boolean(query.trim());

  function resetFilters() {
    setActiveCategoryId("all");
    setQuery("");
  }

  return (
    <div className="workspace forum-workspace forum-home">
      {error ? <p className="error-text">{error}</p> : null}

      <section className="forum-shell" aria-label="论坛工作区">
        <aside className="forum-category-sidebar" aria-label="论坛版块">
          <h2>版块</h2>
          <nav className="forum-category-nav">
            <button
              className={activeCategoryId === "all" ? "active" : ""}
              onClick={() => setActiveCategoryId("all")}
              type="button"
            >
              <span>全部版块</span>
              <span className="forum-category-count">{threads.length}</span>
            </button>
            {categories.map((category) => (
              <button
                className={activeCategoryId === category.id ? "active" : ""}
                key={category.id}
                onClick={() => setActiveCategoryId(category.id)}
                type="button"
              >
                <span>{category.name}</span>
                <span className="forum-category-count">
                  {category.threadCount}
                </span>
              </button>
            ))}
          </nav>
        </aside>

        <section className="forum-feed">
          <div className="forum-feed-head forum-feed-toolbar">
            <div className="forum-toolbar-primary">
              <label className="search-field forum-search">
                <Search aria-hidden="true" />
                <Input
                  aria-label="搜索论坛"
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索标题、内容或作者"
                  value={query}
                />
              </label>
            </div>
            <div className="forum-toolbar-secondary">
              <NativeSelect
                aria-label="选择版块"
                className="select compact-select forum-mobile-category-select"
                value={activeCategoryId}
                onChange={(event) => setActiveCategoryId(event.target.value)}
              >
                <option value="all">全部版块（{threads.length}）</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}（{category.threadCount}）
                  </option>
                ))}
              </NativeSelect>
              <SortIconSelect
                className="forum-sort-control"
                onChange={setSortMode}
                options={SORT_OPTIONS}
                value={sortMode}
              />
              <ButtonLink
                className="button forum-create-action mobile-icon-action"
                render={
                  <Link
                    aria-label="发帖"
                    href={forumCompose(activeCategoryId)}
                    title="发帖"
                  />
                }
              >
                <Plus aria-hidden="true" className="button-icon" />
                <span className="forum-create-label">发帖</span>
              </ButtonLink>
            </div>
          </div>

          <div className="forum-thread-list">
            {loading
              ? Array.from({ length: 4 }, (_, index) => (
                  <div className="forum-thread-skeleton" key={index} />
                ))
              : null}
            {filteredThreads.map((thread) => {
              const category = categoryById.get(thread.categoryId);
              const replyCount = Math.max(0, thread.postCount - 1);
              return (
                <article
                  className="forum-topic forum-topic-link"
                  key={thread.id}
                  onClick={(event) => {
                    if (
                      event.target instanceof Element &&
                      event.target.closest("a, button")
                    ) {
                      return;
                    }
                    if (openContentInCurrentTab) {
                      router.push(forumThread(thread.id));
                    } else {
                      window.open(
                        forumThread(thread.id),
                        "_blank",
                        "noopener,noreferrer",
                      );
                    }
                  }}
                >
                  <ForumUserAvatar
                    className="forum-topic-avatar"
                    isAnonymous={thread.isAnonymous}
                    user={thread.author}
                  />
                  <span className="forum-topic-content">
                    <span className="forum-topic-heading">
                      <strong className="forum-topic-title">
                        {thread.status === "locked" ? (
                          <span className="forum-lock-tag">已锁定</span>
                        ) : null}
                        <Link
                          href={forumThread(thread.id)}
                          rel="noopener noreferrer"
                          target={
                            openContentInCurrentTab ? undefined : "_blank"
                          }
                        >
                          {thread.title}
                        </Link>
                      </strong>
                      <span className="forum-category-tag">
                        {category?.name ?? "未分类"}
                      </span>
                    </span>
                    {thread.excerpt ? <p>{thread.excerpt}</p> : null}
                    <span className="forum-topic-meta">
                      {thread.isAnonymous ? (
                        <span>匿名用户</span>
                      ) : (
                        <UserProfileLink
                          className="user-profile-link"
                          compactBadges
                          user={thread.author}
                        />
                      )}
                      {thread.isAnonymous &&
                      thread.author.id !== "anonymous" ? (
                        <span className="forum-anonymous-reveal">
                          真实身份：
                          <UserProfileLink
                            className="user-profile-link"
                            compactBadges
                            user={thread.author}
                          />
                        </span>
                      ) : null}
                      <span className="forum-topic-footer">
                        <MessageSquare aria-hidden="true" />
                        {replyCount} 条回复
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(thread.lastActivityAt)}</span>
                      </span>
                    </span>
                  </span>
                </article>
              );
            })}

            {!loading && filteredThreads.length === 0 ? (
              <div className="empty-panel">
                <strong>
                  {hasFilters
                    ? "没有匹配的帖子"
                    : activeCategoryId === "all"
                      ? "论坛还没有帖子"
                      : "这个版块还没有帖子"}
                </strong>
                <span>
                  {!hasFilters
                    ? "发布第一个帖子，开始交流。"
                    : "调整搜索词或筛选条件。"}
                </span>
                {hasFilters ? (
                  <Button
                    variant="secondary"
                    className="button secondary"
                    onClick={resetFilters}
                    type="button"
                  >
                    清除筛选
                  </Button>
                ) : (
                  <ButtonLink
                    variant="secondary"
                    className="button secondary"
                    render={<Link href={forumCompose(activeCategoryId)} />}
                  >
                    发帖
                  </ButtonLink>
                )}
              </div>
            ) : null}
          </div>
        </section>
      </section>
    </div>
  );
}
