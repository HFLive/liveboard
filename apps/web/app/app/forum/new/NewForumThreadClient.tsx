"use client";

import { useLocalDraft } from "@/lib/use-local-draft";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Send } from "lucide-react";
import type { ForumCategorySummary } from "@liveboard/shared";
import {
  createForumThread,
  listForumOverview,
  uploadForumPostImageDirect,
} from "@/lib/api";
import { APP_ROUTES, forumThread } from "@/lib/routes";
import { ForumImagePicker } from "../ForumImagePicker";
import { AutoTextarea } from "@/components/AutoTextarea";
import {
  prepareUploadJobs,
  useUploadTask,
} from "@/components/upload/useUploadTask";
import { UploadTaskToast } from "@/components/upload/UploadTaskToast";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function NewForumThreadClient({
  initialCategory,
}: {
  initialCategory?: string;
}) {
  const router = useRouter();
  const { tasks, uploadFiles, cancelUpload, dismissUpload } = useUploadTask();
  const [categories, setCategories] = useState<ForumCategorySummary[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [processingImages, setProcessingImages] = useState(false);
  const [createdTarget, setCreatedTarget] = useState<{
    threadId: string;
    postId: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 菜单里的「匿名发布」点击时置位，随后触发的 submit 读取并复位。
  const draft = useLocalDraft(
    !loading && !createdTarget ? "post:" + (initialCategory ?? "all") : null,
    title || body ? { title, body, categoryId } : null,
    (saved) => {
      if (typeof saved.title !== "string" || typeof saved.body !== "string")
        return;
      setTitle(saved.title);
      setBody(saved.body);
      if (categories.some((c) => c.id === saved.categoryId))
        setCategoryId(saved.categoryId);
    },
  );
  const pendingAnonymousRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let mounted = true;

    listForumOverview()
      .then((result) => {
        if (!mounted) {
          return;
        }

        setCategories(result.categories);
        setCategoryId(
          result.categories.find((c) => c.id === initialCategory)?.id ??
            result.categories[0]?.id ??
            "",
        );
      })
      .catch((caught) => {
        if (mounted) {
          setError(caught instanceof Error ? caught.message : "加载版块失败");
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
  }, [initialCategory]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!categoryId) {
      setError("请先选择版块");
      return;
    }

    const isAnonymous = pendingAnonymousRef.current;
    pendingAnonymousRef.current = false;

    setSubmitting(true);

    try {
      let target = createdTarget;
      if (!target) {
        const result = await createForumThread({
          categoryId,
          title,
          body,
          isAnonymous,
        });
        const postId = result.thread.posts[0]?.id;
        if (!postId) throw new Error("帖子创建成功，但未找到正文");
        target = { threadId: result.thread.id, postId };
        draft.clear();
        setCreatedTarget(target);
      }

      if (images.length > 0) {
        const jobs = prepareUploadJobs(images, [], "重复图片");
        const outcomes = await uploadFiles(jobs, (job, uploadOptions) =>
          uploadForumPostImageDirect(target.postId, job.file, uploadOptions),
        );
        const failed = outcomes.filter((outcome) => outcome.error);
        if (failed.length > 0) {
          throw new Error(
            failed[0]?.error instanceof Error
              ? failed[0].error.message
              : "图片上传失败",
          );
        }
      }

      router.push(forumThread(target.threadId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "发帖失败");
      setSubmitting(false);
    }
  }

  const canSubmit =
    !loading &&
    !submitting &&
    !processingImages &&
    Boolean(categoryId) &&
    Boolean(title.trim()) &&
    Boolean(body.trim());
  const selectedCategory = categories.find(
    (category) => category.id === categoryId,
  );

  return (
    <div className="workspace forum-compose-workspace">
      <Link className="page-back-link" href={APP_ROUTES.forum}>
        <ArrowLeft aria-hidden="true" />
        返回论坛
      </Link>
      <section className="page-head">
        <div>
          <p className="page-eyebrow">论坛</p>
          <h1>发帖</h1>
          <p className="muted">写清楚内容和背景，让其他成员更容易参与。</p>
        </div>
      </section>

      {error ? <p className="error-text">{error}</p> : null}

      <section className="forum-compose-layout" aria-label="论坛发帖">
        <form
          ref={formRef}
          className="forum-new-shell forum-new-form surface"
          onSubmit={handleSubmit}
        >
          <div className="forum-compose-row">
            <fieldset className="forum-category-picker">
              <legend>选择版块</legend>
              <NativeSelect
                aria-label="选择版块"
                className="select"
                disabled={loading || categories.length === 0}
                onChange={(event) => setCategoryId(event.target.value)}
                value={categoryId}
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </NativeSelect>
              {selectedCategory ? (
                <p>{selectedCategory.description ?? "暂无说明"}</p>
              ) : null}
              {!loading && categories.length === 0 ? (
                <p className="notice-box">暂无可用版块，请联系管理员创建。</p>
              ) : null}
            </fieldset>

            <label className="label">
              <span className="forum-field-label">
                标题
                <small>{title.length}/120</small>
              </span>
              <Input
                autoFocus
                className="input"
                maxLength={120}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
          </div>

          <label className="label">
            <span className="forum-field-label">
              正文
              <small>{body.length}/8000</small>
            </span>
            <AutoTextarea
              className="textarea"
              maxLength={8000}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          </label>

          <ForumImagePicker
            disabled={submitting || Boolean(createdTarget)}
            onChange={setImages}
            onError={setError}
            onProcessingChange={setProcessingImages}
            value={images}
          />

          {draft.available && (title || body) && (
            <small className="muted">
              文字草稿已保存在本机，图片需重新添加。
            </small>
          )}
          <div className="forum-new-actions">
            <ButtonLink
              variant="secondary"
              className="button secondary"
              render={<Link href={APP_ROUTES.forum} />}
            >
              取消
            </ButtonLink>
            {createdTarget ? (
              <Button
                className="button forum-submit-button"
                disabled={!canSubmit}
                type="submit"
              >
                <Send aria-hidden="true" className="button-icon" />
                {submitting ? "发布中" : "重试上传图片"}
              </Button>
            ) : (
              <div className="forum-publish-dropdown">
                <Button
                  className="button forum-submit-button"
                  disabled={!canSubmit}
                  type="submit"
                >
                  <Send aria-hidden="true" className="button-icon" />
                  {submitting ? "发布中" : "发布"}
                </Button>
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        className="forum-publish-caret"
                        aria-label="更多发布方式"
                        disabled={!canSubmit}
                        title="更多发布方式"
                      />
                    }
                  >
                    <ChevronDown aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      disabled={!canSubmit}
                      onClick={() => {
                        pendingAnonymousRef.current = true;
                        // 菜单项在点击时会被卸载，卸载中的 submit 按钮不会触发提交，
                        // 所以这里手动 requestSubmit。
                        formRef.current?.requestSubmit();
                      }}
                    >
                      匿名发布
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
        </form>
      </section>
      <UploadTaskToast
        tasks={tasks}
        onCancel={cancelUpload}
        onDismiss={dismissUpload}
      />
    </div>
  );
}
