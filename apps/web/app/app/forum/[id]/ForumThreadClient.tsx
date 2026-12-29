"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  Lock,
  MessageSquareReply,
  MoreHorizontal,
  Send,
  Trash2,
  ThumbsDown,
  ThumbsUp,
  Unlock,
  X,
} from "lucide-react";
import type { ForumPostSummary, ForumThreadDetail } from "@liveboard/shared";
import {
  createForumPost,
  deleteForumPost,
  deleteForumThread,
  getForumThread,
  uploadForumPostImageDirect,
  updateForumThread,
  voteForumPost,
} from "@/lib/api";
import {
  prepareUploadJobs,
  useUploadTask,
} from "@/components/upload/useUploadTask";
import { UploadTaskToast } from "@/components/upload/UploadTaskToast";
import { formatRelativeTime } from "@/lib/labels";
import {
  APP_ROUTES,
  contentDetail,
  exerciseDetail,
  teachingPresent,
} from "@/lib/routes";
import { useLocalDraft } from "@/lib/use-local-draft";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useContentOpenMode } from "@/components/app-shell/UserPreferencesProvider";
import { UserProfileLink } from "@/components/UserProfileLink";
import { ForumUserAvatar } from "../ForumUserAvatar";
import { ForumImagePicker } from "../ForumImagePicker";
import { ForumPostImages } from "../ForumPostImages";
import { AutoTextarea } from "@/components/AutoTextarea";
import { Spinner } from "@/components/system/Loading";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";

interface ForumThreadClientProps {
  threadId: string;
}

export function ForumThreadClient({ threadId }: ForumThreadClientProps) {
  const router = useRouter();
  const openContentInCurrentTab = useContentOpenMode();
  const { tasks, uploadFiles, cancelUpload, dismissUpload } = useUploadTask();
  const [thread, setThread] = useState<ForumThreadDetail | null>(null);
  useDocumentTitle(thread?.title ?? null);
  const [reply, setReply] = useState("");
  const [activeReplyPostId, setActiveReplyPostId] = useState<string | null>(
    null,
  );
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [anonymousReplies, setAnonymousReplies] = useState<
    Record<string, boolean>
  >({});
  const [replyImages, setReplyImages] = useState<Record<string, File[]>>({});
  const [processingReplyImages, setProcessingReplyImages] = useState<
    Record<string, boolean>
  >({});
  const [pendingReplyPosts, setPendingReplyPosts] = useState<
    Record<string, ForumPostSummary>
  >({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [votingPostIds, setVotingPostIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const replySave = useLocalDraft(
    "replies:" + threadId,
    reply || Object.values(replyDrafts).some(Boolean)
      ? { reply, replyDrafts, anonymousReplies, activeReplyPostId }
      : null,
    (d) => {
      if (!d.anonymousReplies || typeof d.reply !== "string" || !d.replyDrafts)
        return;
      setReply(d.reply);
      setReplyDrafts(d.replyDrafts);
      setAnonymousReplies(d.anonymousReplies);
      setActiveReplyPostId(d.activeReplyPostId);
    },
  );

  useEffect(() => {
    let mounted = true;

    getForumThread(threadId)
      .then((threadResult) => {
        if (mounted) {
          setThread(threadResult.thread);
        }
      })
      .catch((caught) => {
        if (mounted) {
          setError(caught instanceof Error ? caught.message : "加载帖子失败");
        }
      })
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [threadId]);

  async function handleReply(
    event: FormEvent<HTMLFormElement>,
    parentId?: string,
  ) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const body = parentId ? (replyDrafts[parentId] ?? "") : reply;
    const anonymousKey = parentId ?? "root";

    try {
      let post = pendingReplyPosts[anonymousKey];
      if (!post) {
        const result = await createForumPost(threadId, {
          body,
          parentId,
          isAnonymous: anonymousReplies[anonymousKey] ?? false,
        });
        post = result.post;
        setPendingReplyPosts((current) => ({
          ...current,
          [anonymousKey]: result.post,
        }));
      }

      const images = replyImages[anonymousKey] ?? [];
      if (images.length > 0 && post.images.length === 0) {
        const targetPostId = post.id;
        const jobs = prepareUploadJobs(images, [], "重复图片");
        const outcomes = await uploadFiles(jobs, (job, uploadOptions) =>
          uploadForumPostImageDirect(targetPostId, job.file, uploadOptions),
        );
        const failed = outcomes.filter((outcome) => outcome.error);
        if (failed.length > 0) {
          throw new Error(
            failed[0]?.error instanceof Error
              ? failed[0].error.message
              : "图片上传失败",
          );
        }
        const uploadedImages = outcomes
          .map((outcome) => outcome.result?.image)
          .filter((image): image is NonNullable<typeof image> =>
            Boolean(image),
          );
        post = { ...post, images: uploadedImages };
      }

      if (parentId) {
        setReplyDrafts((current) => {
          const next = { ...current };
          delete next[parentId];
          return next;
        });
        setActiveReplyPostId(null);
      } else {
        setReply("");
      }
      setAnonymousReplies((current) => ({
        ...current,
        [anonymousKey]: false,
      }));
      setReplyImages((current) => ({ ...current, [anonymousKey]: [] }));
      setPendingReplyPosts((current) => {
        const next = { ...current };
        delete next[anonymousKey];
        return next;
      });

      setThread((current) =>
        current
          ? {
              ...current,
              posts: [...current.posts, post],
              postCount: current.postCount + 1,
              lastActivityAt: post.createdAt,
              updatedAt: post.createdAt,
            }
          : current,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "回复失败");
    } finally {
      setSubmitting(false);
    }
  }

  function renderAnonymousOption(key: string) {
    return (
      <label className="forum-anonymous-option compact">
        <input
          checked={anonymousReplies[key] ?? false}
          onChange={(event) =>
            setAnonymousReplies((current) => ({
              ...current,
              [key]: event.target.checked,
            }))
          }
          type="checkbox"
        />
        <span>
          <strong>匿名</strong>
        </span>
      </label>
    );
  }

  function renderImagePicker(key: string) {
    return (
      <ForumImagePicker
        disabled={submitting || Boolean(pendingReplyPosts[key])}
        onChange={(images) =>
          setReplyImages((current) => ({ ...current, [key]: images }))
        }
        onError={setError}
        onProcessingChange={(processing) =>
          setProcessingReplyImages((current) => ({
            ...current,
            [key]: processing,
          }))
        }
        maxImages={3}
        value={replyImages[key] ?? []}
      />
    );
  }

  function renderCommentMeta(post: ForumPostSummary) {
    return (
      <span className="forum-comment-meta">
        <span className="forum-comment-author-line">
          <strong>
            {post.isAnonymous ? (
              "匿名用户"
            ) : (
              <UserProfileLink
                className="user-profile-link"
                compactBadges
                user={post.author}
              />
            )}
          </strong>
          {post.isAnonymous && post.author.id !== "anonymous" ? (
            <small className="forum-comment-real-identity">
              真实身份：
              <UserProfileLink
                className="user-profile-link"
                compactBadges
                user={post.author}
              />
            </small>
          ) : null}
        </span>
        <small className="forum-comment-time">
          {formatRelativeTime(post.createdAt)}
          {post.updatedAt !== post.createdAt ? " · 已编辑" : ""}
        </small>
      </span>
    );
  }

  async function setThreadStatus(status: "open" | "locked") {
    if (!thread) {
      return;
    }

    setActionLoading(true);
    setPendingAction("thread-status");
    setError(null);

    try {
      const result = await updateForumThread(thread.id, { status });
      setThread(result.thread);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "更新帖子状态失败");
    } finally {
      setActionLoading(false);
      setPendingAction(null);
    }
  }

  async function deleteThread() {
    if (
      !thread ||
      !window.confirm("帖子及其全部回复将被永久删除，确定继续吗？")
    ) {
      return;
    }

    setActionLoading(true);
    setPendingAction("thread-delete");
    setError(null);

    try {
      await deleteForumThread(thread.id);
      router.push(APP_ROUTES.forum);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除帖子失败");
      setActionLoading(false);
      setPendingAction(null);
    }
  }

  async function removePost(postId: string, isFirstPost: boolean) {
    const message = isFirstPost
      ? "删除第一楼会永久删除整个帖子及其全部回复，确定继续吗？"
      : "确定删除这条回复吗？";

    if (!window.confirm(message)) {
      return;
    }

    setActionLoading(true);
    setPendingAction(postId);
    setError(null);

    try {
      const result = await deleteForumPost(postId);

      if (result.deletedThread) {
        router.push(APP_ROUTES.forum);
        return;
      }

      setThread((current) => {
        if (!current) {
          return current;
        }

        const deletedIds = new Set([postId]);
        let changed = true;

        while (changed) {
          changed = false;
          for (const post of current.posts) {
            if (
              post.parentId &&
              deletedIds.has(post.parentId) &&
              !deletedIds.has(post.id)
            ) {
              deletedIds.add(post.id);
              changed = true;
            }
          }
        }

        return {
          ...current,
          postCount: Math.max(
            0,
            current.postCount - (result.deletedCount ?? deletedIds.size),
          ),
          posts: current.posts.filter((post) => !deletedIds.has(post.id)),
        };
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除回复失败");
    } finally {
      setActionLoading(false);
      setPendingAction(null);
    }
  }

  async function votePost(postId: string, vote: "up" | "down") {
    if (votingPostIds.has(postId)) return;
    setVotingPostIds((current) => new Set(current).add(postId));
    setError(null);
    try {
      const result = await voteForumPost(postId, vote);
      setThread((current) =>
        current
          ? {
              ...current,
              posts: current.posts.map((post) =>
                post.id === postId
                  ? {
                      ...post,
                      upvoteCount: result.upvoteCount,
                      downvoteCount: result.downvoteCount,
                      viewerVote: result.viewerVote,
                    }
                  : post,
              ),
            }
          : current,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "更新评价失败");
    } finally {
      setVotingPostIds((current) => {
        const next = new Set(current);
        next.delete(postId);
        return next;
      });
    }
  }

  function renderPostVotes(post: ForumPostSummary) {
    const disabled = votingPostIds.has(post.id);
    return (
      <div className="forum-post-votes" aria-label="评价">
        <button
          aria-label={`点赞，当前 ${post.upvoteCount}`}
          aria-pressed={post.viewerVote === "up"}
          className={post.viewerVote === "up" ? "active" : undefined}
          disabled={disabled}
          onClick={() => void votePost(post.id, "up")}
          title="点赞"
          type="button"
        >
          <ThumbsUp aria-hidden="true" />
          <span>{post.upvoteCount}</span>
        </button>
        <button
          aria-label={`点踩，当前 ${post.downvoteCount}`}
          aria-pressed={post.viewerVote === "down"}
          className={post.viewerVote === "down" ? "active" : undefined}
          disabled={disabled}
          onClick={() => void votePost(post.id, "down")}
          title="点踩"
          type="button"
        >
          <ThumbsDown aria-hidden="true" />
          <span>{post.downvoteCount}</span>
        </button>
      </div>
    );
  }

  const postStructure = useMemo(() => {
    const posts = thread?.posts ?? [];
    const mainPost = posts[0] ?? null;
    const postIds = new Set(posts.map((post) => post.id));
    const comments: ForumPostSummary[] = [];
    const repliesByParent = new Map<string, ForumPostSummary[]>();

    for (const post of posts.slice(1)) {
      if (
        !post.parentId ||
        post.parentId === mainPost?.id ||
        !postIds.has(post.parentId)
      ) {
        comments.push(post);
        continue;
      }

      const replies = repliesByParent.get(post.parentId) ?? [];
      replies.push(post);
      repliesByParent.set(post.parentId, replies);
    }

    return { mainPost, comments, repliesByParent };
  }, [thread?.posts]);

  function renderNestedReplies(parentId: string, depth = 1): ReactNode {
    if (!thread) {
      return null;
    }

    const nestedReplies = postStructure.repliesByParent.get(parentId) ?? [];

    if (nestedReplies.length === 0) {
      return null;
    }

    return (
      <div
        className="forum-comment-replies"
        style={depth > 3 ? { borderLeft: 0, paddingLeft: 0 } : undefined}
      >
        {nestedReplies.map((replyPost) => (
          <article
            className="forum-reply-row"
            id={`forum-post-${replyPost.id}`}
            key={replyPost.id}
          >
            <ForumUserAvatar
              className="forum-comment-avatar small"
              isAnonymous={replyPost.isAnonymous}
              user={replyPost.author}
            />
            <div className="forum-comment-content">
              <div className="forum-post-toolbar">
                {renderCommentMeta(replyPost)}
                <span>
                  {replyPost.canDelete ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="icon-button subtle"
                      disabled={actionLoading}
                      onClick={() => removePost(replyPost.id, false)}
                      title="删除"
                      type="button"
                    >
                      {pendingAction === replyPost.id ? (
                        <Spinner size={14} />
                      ) : (
                        <Trash2 aria-hidden="true" />
                      )}
                    </Button>
                  ) : null}
                </span>
              </div>

              <div className="forum-post-body">
                <p>
                  {replyPost.replyTo &&
                  (depth > 3 || replyPost.replyToId !== parentId) ? (
                    <span className="forum-reply-target">
                      回复{" "}
                      {replyPost.replyTo.isAnonymous ? (
                        "匿名用户"
                      ) : (
                        <UserProfileLink
                          className="user-profile-link"
                          compactBadges
                          user={replyPost.replyTo.author}
                        />
                      )}
                      ：
                    </span>
                  ) : null}
                  {replyPost.body}
                </p>
              </div>
              <ForumPostImages compact images={replyPost.images} />

              <div className="forum-post-actions">
                {renderPostVotes(replyPost)}
                {thread.canReply ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="forum-text-button"
                    onClick={() =>
                      setActiveReplyPostId((current) =>
                        current === replyPost.id ? null : replyPost.id,
                      )
                    }
                    type="button"
                  >
                    <MessageSquareReply aria-hidden="true" />
                    回复
                  </Button>
                ) : null}
              </div>

              {activeReplyPostId === replyPost.id ? (
                <form
                  className="forum-nested-reply-form"
                  onSubmit={(event) => handleReply(event, replyPost.id)}
                >
                  <AutoTextarea
                    autoFocus
                    className="textarea"
                    maxLength={8000}
                    placeholder={`回复 ${replyPost.isAnonymous ? "匿名用户" : replyPost.author.displayName}`}
                    value={replyDrafts[replyPost.id] ?? ""}
                    onChange={(event) =>
                      setReplyDrafts((current) => ({
                        ...current,
                        [replyPost.id]: event.target.value,
                      }))
                    }
                  />
                  {renderImagePicker(replyPost.id)}
                  <div className="button-row forum-reply-actions">
                    <Button
                      variant="secondary"
                      className="button secondary"
                      onClick={() => setActiveReplyPostId(null)}
                      type="button"
                    >
                      取消
                    </Button>
                    {renderAnonymousOption(replyPost.id)}
                    <Button
                      className="button"
                      disabled={
                        submitting ||
                        processingReplyImages[replyPost.id] ||
                        !(replyDrafts[replyPost.id] ?? "").trim()
                      }
                      type="submit"
                    >
                      <Send aria-hidden="true" className="button-icon" />
                      {submitting
                        ? "发送中"
                        : anonymousReplies[replyPost.id]
                          ? "匿名回复"
                          : "实名回复"}
                    </Button>
                  </div>
                </form>
              ) : null}

              {renderNestedReplies(replyPost.id, depth + 1)}
            </div>
          </article>
        ))}
      </div>
    );
  }

  return (
    <div className="workspace forum-workspace">
      {error ? <p className="error-text">{error}</p> : null}

      {thread ? (
        <section className="forum-thread-detail surface">
          <header className="forum-thread-top">
            <div className="forum-thread-context">
              <Link
                className="page-back-link forum-thread-back"
                href={APP_ROUTES.forum}
              >
                <ArrowLeft aria-hidden="true" />
                返回论坛
              </Link>
              {thread.status === "locked" ? (
                <Badge variant="outline" className="forum-status-badge locked">
                  <Lock aria-hidden="true" />
                  已锁定
                </Badge>
              ) : null}
            </div>
            <div className="forum-thread-actions">
              {thread.canModerate || thread.canDelete ? (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="更多帖子操作"
                        title="更多帖子操作"
                      />
                    }
                  >
                    <MoreHorizontal aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {thread.canModerate ? (
                      thread.status === "locked" ? (
                        <DropdownMenuItem
                          disabled={actionLoading}
                          onClick={() => setThreadStatus("open")}
                        >
                          {pendingAction === "thread-status" ? (
                            <Spinner size={14} />
                          ) : (
                            <Unlock aria-hidden="true" />
                          )}
                          解锁帖子
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          disabled={actionLoading}
                          onClick={() => setThreadStatus("locked")}
                        >
                          {pendingAction === "thread-status" ? (
                            <Spinner size={14} />
                          ) : (
                            <Lock aria-hidden="true" />
                          )}
                          锁定帖子
                        </DropdownMenuItem>
                      )
                    ) : null}
                    {thread.canDelete ? (
                      <DropdownMenuItem
                        variant="destructive"
                        disabled={actionLoading}
                        onClick={deleteThread}
                      >
                        {pendingAction === "thread-delete" ? (
                          <Spinner size={14} />
                        ) : (
                          <Trash2 aria-hidden="true" />
                        )}
                        删除帖子
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          </header>

          <div className="forum-post-list">
            {postStructure.mainPost ? (
              <article
                className="forum-post-row forum-main-post"
                id={`forum-post-${postStructure.mainPost.id}`}
              >
                <header className="forum-main-post-header">
                  <ForumUserAvatar
                    className="forum-comment-avatar forum-main-author-avatar"
                    isAnonymous={postStructure.mainPost.isAnonymous}
                    user={postStructure.mainPost.author}
                  />
                  <div className="forum-main-post-byline">
                    <strong>
                      {postStructure.mainPost.isAnonymous ? (
                        "匿名用户"
                      ) : (
                        <UserProfileLink
                          className="user-profile-link"
                          compactBadges
                          user={postStructure.mainPost.author}
                        />
                      )}
                    </strong>
                    <span>
                      {formatRelativeTime(postStructure.mainPost.createdAt)}
                      {postStructure.mainPost.updatedAt !==
                      postStructure.mainPost.createdAt
                        ? " · 已编辑"
                        : ""}
                      {postStructure.mainPost.isAnonymous &&
                      postStructure.mainPost.author.id !== "anonymous" ? (
                        <>
                          {" · 真实身份："}
                          <UserProfileLink
                            className="user-profile-link"
                            compactBadges
                            user={postStructure.mainPost.author}
                          />
                        </>
                      ) : null}
                    </span>
                  </div>
                  {postStructure.mainPost.canDelete ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="icon-button subtle forum-main-post-delete"
                      disabled={actionLoading}
                      onClick={() =>
                        removePost(postStructure.mainPost!.id, true)
                      }
                      title="删除"
                      type="button"
                    >
                      {pendingAction === postStructure.mainPost!.id ? (
                        <Spinner size={14} />
                      ) : (
                        <Trash2 aria-hidden="true" />
                      )}
                    </Button>
                  ) : null}
                </header>
                <div className="forum-post-content">
                  <span className="forum-main-post-category">
                    {thread.category.name}
                  </span>
                  <h1 className="forum-main-post-title">{thread.title}</h1>
                  <div className="forum-post-body">
                    <p>{postStructure.mainPost.body}</p>
                  </div>
                  <ForumPostImages images={postStructure.mainPost.images} />
                  <div className="forum-post-actions">
                    {renderPostVotes(postStructure.mainPost)}
                  </div>
                </div>
              </article>
            ) : null}

            {thread.relatedResources && thread.relatedResources.length > 0 ? (
              <section
                className="forum-related-resources"
                aria-label="相关内容"
              >
                <strong>相关内容</strong>
                <div>
                  {thread.relatedResources.map((resource) => (
                    <Link
                      href={
                        resource.type === "document"
                          ? contentDetail(resource.id)
                          : resource.type === "teaching"
                            ? teachingPresent(resource.id)
                            : exerciseDetail(resource.id)
                      }
                      key={`${resource.type}:${resource.id}`}
                      target={openContentInCurrentTab ? undefined : "_blank"}
                    >
                      <small>
                        {resource.type === "document"
                          ? "文档"
                          : resource.type === "teaching"
                            ? "课件"
                            : "练习"}
                      </small>
                      {resource.title}
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="forum-comment-section" aria-label="回复">
              <div className="forum-comment-head">
                <strong>回复</strong>
                <span>{postStructure.comments.length} 条</span>
              </div>

              {postStructure.comments.map((post) => {
                const draft = replyDrafts[post.id] ?? "";

                return (
                  <article
                    className="forum-comment-row"
                    id={`forum-post-${post.id}`}
                    key={post.id}
                  >
                    <div className="forum-comment-main">
                      <ForumUserAvatar
                        className="forum-comment-avatar"
                        isAnonymous={post.isAnonymous}
                        user={post.author}
                      />
                      <div className="forum-comment-content">
                        <div className="forum-post-toolbar">
                          {renderCommentMeta(post)}
                          <span>
                            {post.canDelete ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="icon-button subtle"
                                disabled={actionLoading}
                                onClick={() => removePost(post.id, false)}
                                title="删除"
                                type="button"
                              >
                                {pendingAction === post.id ? (
                                  <Spinner size={14} />
                                ) : (
                                  <Trash2 aria-hidden="true" />
                                )}
                              </Button>
                            ) : null}
                          </span>
                        </div>

                        <div className="forum-post-body">
                          <p>{post.body}</p>
                        </div>
                        <ForumPostImages compact images={post.images} />

                        <div className="forum-post-actions">
                          {renderPostVotes(post)}
                          {thread.canReply ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="forum-text-button"
                              onClick={() =>
                                setActiveReplyPostId((current) =>
                                  current === post.id ? null : post.id,
                                )
                              }
                              type="button"
                            >
                              <MessageSquareReply aria-hidden="true" />
                              回复
                            </Button>
                          ) : null}
                        </div>

                        {activeReplyPostId === post.id ? (
                          <form
                            className="forum-nested-reply-form"
                            onSubmit={(event) => handleReply(event, post.id)}
                          >
                            <div className="forum-replying-to">
                              正在回复{" "}
                              {post.isAnonymous
                                ? "匿名用户"
                                : post.author.displayName}
                            </div>
                            <AutoTextarea
                              autoFocus
                              className="textarea"
                              maxLength={8000}
                              placeholder={`回复 ${post.isAnonymous ? "匿名用户" : post.author.displayName}`}
                              value={draft}
                              onChange={(event) =>
                                setReplyDrafts((current) => ({
                                  ...current,
                                  [post.id]: event.target.value,
                                }))
                              }
                            />
                            {renderImagePicker(post.id)}
                            <div className="button-row forum-reply-actions">
                              <Button
                                variant="secondary"
                                className="button secondary"
                                onClick={() => setActiveReplyPostId(null)}
                                type="button"
                              >
                                取消
                              </Button>
                              {renderAnonymousOption(post.id)}
                              <Button
                                className="button"
                                disabled={
                                  submitting ||
                                  processingReplyImages[post.id] ||
                                  !draft.trim()
                                }
                                type="submit"
                              >
                                <Send
                                  aria-hidden="true"
                                  className="button-icon"
                                />
                                {submitting
                                  ? "发送中"
                                  : anonymousReplies[post.id]
                                    ? "匿名回复"
                                    : "实名回复"}
                              </Button>
                            </div>
                          </form>
                        ) : null}

                        {renderNestedReplies(post.id)}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          </div>

          {thread.canReply ? (
            <form className="forum-reply-form" onSubmit={handleReply}>
              <label className="label">
                <span>
                  <MessageSquareReply
                    aria-hidden="true"
                    className="heading-icon"
                  />
                  写回复
                </span>
                <AutoTextarea
                  className="textarea"
                  maxLength={8000}
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                />
                <small className="muted">
                  {replySave.available
                    ? "回复文字和匿名选择保存在本机。"
                    : "当前未保存草稿。"}
                </small>
              </label>
              {renderImagePicker("root")}
              <div className="button-row forum-reply-actions">
                {renderAnonymousOption("root")}
                <Button
                  className="button"
                  disabled={
                    submitting || processingReplyImages.root || !reply.trim()
                  }
                  type="submit"
                >
                  <Send aria-hidden="true" className="button-icon" />
                  {submitting
                    ? "发送中"
                    : anonymousReplies["root"]
                      ? "匿名回复"
                      : "实名回复"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="forum-inline-notice">
              <Lock aria-hidden="true" />
              帖子已锁定，暂不能继续回复。
            </div>
          )}
        </section>
      ) : !loading ? (
        <section className="empty-panel surface">
          <strong>没有找到这个帖子</strong>
          <span>帖子可能已被删除，或链接已经失效。</span>
          <ButtonLink
            variant="secondary"
            className="button secondary"
            render={<Link href={APP_ROUTES.forum} />}
          >
            返回论坛
          </ButtonLink>
        </section>
      ) : null}
      <UploadTaskToast
        tasks={tasks}
        onCancel={cancelUpload}
        onDismiss={dismissUpload}
      />
    </div>
  );
}
